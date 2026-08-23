using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MongoDB.Driver;
using UserDb.Api.Setup;
using UserDb.Domain.Abstractions;
using UserDb.Infrastructure.Mongo;
using UserDb.Infrastructure.Security;

namespace UserDb.Tests.Api;

/// <summary>
/// Exercises the DI wiring itself: the factories and the JwtBearer event
/// callbacks only run when something resolves or invokes them.
/// </summary>
public sealed class CompositionTests
{
    private static IConfiguration Config(Dictionary<string, string?> values) =>
        new ConfigurationBuilder().AddInMemoryCollection(values).Build();

    private static readonly Dictionary<string, string?> Valid = new()
    {
        ["MONGO_URI"] = "mongodb://localhost:27017/userdb_composition",
        ["JWT_SECRET"] = "a-test-secret-long-enough-for-hmac-sha256-signing",
    };

    [Fact]
    public void AddMongo_resolves_a_collection_from_the_uri()
    {
        var services = new ServiceCollection().AddMongo(Config(Valid));
        using var provider = services.BuildServiceProvider();

        // Resolving is what runs the factories; MongoClient does not connect
        // until a command is issued, so no database is needed here.
        Assert.NotNull(provider.GetRequiredService<IMongoClient>());
        Assert.NotNull(provider.GetRequiredService<IMongoCollection<UserDocument>>());
        Assert.IsType<MongoUserRepository>(provider.GetRequiredService<IUserRepository>());

        var options = provider.GetRequiredService<IOptions<MongoOptions>>().Value;
        Assert.Equal(Valid["MONGO_URI"], options.Uri);
        Assert.Equal("users", options.Collection);
        Assert.Null(options.Database);
    }

    [Fact]
    public void AddMongo_prefers_MONGO_DB_over_the_database_in_the_uri()
    {
        var values = new Dictionary<string, string?>(Valid)
        {
            ["MONGO_DB"] = "explicit_db",
            ["MONGO_COLLECTION"] = "people",
        };

        using var provider = new ServiceCollection().AddMongo(Config(values)).BuildServiceProvider();
        var collection = provider.GetRequiredService<IMongoCollection<UserDocument>>();

        Assert.Equal("explicit_db", collection.Database.DatabaseNamespace.DatabaseName);
        Assert.Equal("people", collection.CollectionNamespace.CollectionName);
    }

    [Fact]
    public void AddMongo_fails_when_the_uri_names_no_database_and_MONGO_DB_is_unset()
    {
        var values = new Dictionary<string, string?>(Valid)
        {
            ["MONGO_URI"] = "mongodb://localhost:27017",
        };

        using var provider = new ServiceCollection().AddMongo(Config(values)).BuildServiceProvider();

        var error = Assert.Throws<InvalidOperationException>(
            provider.GetRequiredService<IMongoCollection<UserDocument>>);
        Assert.Contains("No database in MONGO_URI", error.Message);
    }

    [Fact]
    public void AddMongo_refuses_to_register_without_MONGO_URI() =>
        Assert.Throws<InvalidOperationException>(
            () => new ServiceCollection().AddMongo(Config([])));

    [Fact]
    public void AddSecurity_registers_the_hasher_token_service_and_options()
    {
        var values = new Dictionary<string, string?>(Valid) { ["JWT_LIFETIME"] = "02:00:00" };
        var services = new ServiceCollection().AddSecurity(Config(values));
        services.AddLogging();
        using var provider = services.BuildServiceProvider();

        Assert.IsType<BcryptPasswordHasher>(provider.GetRequiredService<IPasswordHasher>());
        Assert.IsType<JwtTokenService>(provider.GetRequiredService<ITokenService>());
        Assert.Equal(
            TimeSpan.FromHours(2),
            provider.GetRequiredService<IOptions<JwtOptions>>().Value.Lifetime);
    }

    [Fact]
    public void AddSecurity_defaults_the_lifetime_when_JWT_LIFETIME_is_unparseable()
    {
        var values = new Dictionary<string, string?>(Valid) { ["JWT_LIFETIME"] = "not-a-timespan" };
        var services = new ServiceCollection().AddSecurity(Config(values));
        services.AddLogging();
        using var provider = services.BuildServiceProvider();

        Assert.Equal(
            TimeSpan.FromHours(10),
            provider.GetRequiredService<IOptions<JwtOptions>>().Value.Lifetime);
    }

    [Fact]
    public void AddSecurity_refuses_to_register_without_JWT_SECRET() =>
        Assert.Throws<InvalidOperationException>(() =>
            new ServiceCollection().AddSecurity(
                Config(new Dictionary<string, string?> { ["MONGO_URI"] = "mongodb://x/y" })));

    [Fact]
    public async Task JwtBearer_reads_the_token_from_the_query_string_for_hub_requests()
    {
        var services = new ServiceCollection().AddSecurity(Config(Valid));
        services.AddLogging();
        using var provider = services.BuildServiceProvider();

        var options = provider
            .GetRequiredService<IOptionsMonitor<JwtBearerOptions>>()
            .Get(JwtBearerDefaults.AuthenticationScheme);

        // A browser WebSocket cannot set an Authorization header.
        var hub = MessageReceived("/hubs/presence", "from-query");
        await options.Events!.MessageReceived(hub);
        Assert.Equal("from-query", hub.Token);

        // Ordinary requests must keep using the header.
        var api = MessageReceived("/api/users", "from-query");
        await options.Events.MessageReceived(api);
        Assert.Null(api.Token);

        var hubWithoutToken = MessageReceived("/hubs/presence", null);
        await options.Events.MessageReceived(hubWithoutToken);
        Assert.Null(hubWithoutToken.Token);
    }

    private static MessageReceivedContext MessageReceived(string path, string? token)
    {
        var http = new DefaultHttpContext();
        http.Request.Path = path;
        if (token is not null)
        {
            http.Request.QueryString = new QueryString($"?access_token={token}");
        }

        return new MessageReceivedContext(
            http,
            new Microsoft.AspNetCore.Authentication.AuthenticationScheme(
                JwtBearerDefaults.AuthenticationScheme,
                null,
                typeof(JwtBearerHandler)),
            new JwtBearerOptions());
    }

    [Fact]
    public void AddFrontendCors_uses_the_configured_origin()
    {
        var values = new Dictionary<string, string?> { ["CORS_ORIGIN"] = "http://example.test" };
        using var provider = new ServiceCollection()
            .AddFrontendCors(Config(values))
            .BuildServiceProvider();

        var policy = provider
            .GetRequiredService<IOptions<Microsoft.AspNetCore.Cors.Infrastructure.CorsOptions>>()
            .Value.GetPolicy("__DefaultCorsPolicy");

        Assert.NotNull(policy);
        Assert.Equal(["http://example.test"], policy.Origins);
        // SignalR's handshake needs credentials allowed.
        Assert.True(policy.SupportsCredentials);
    }

    [Fact]
    public void AddFrontendCors_falls_back_to_the_local_frontend()
    {
        using var provider = new ServiceCollection()
            .AddFrontendCors(Config([]))
            .BuildServiceProvider();

        var policy = provider
            .GetRequiredService<IOptions<Microsoft.AspNetCore.Cors.Infrastructure.CorsOptions>>()
            .Value.GetPolicy("__DefaultCorsPolicy");

        Assert.Equal([ServiceRegistration.DefaultCorsOrigin], policy!.Origins);
    }

    [Fact]
    public void MongoOptions_round_trips_its_settings()
    {
        var options = new MongoOptions
        {
            Uri = "mongodb://localhost/db",
            Database = "db",
            Collection = "people",
        };

        Assert.Equal("mongodb://localhost/db", options.Uri);
        Assert.Equal("db", options.Database);
        Assert.Equal("people", options.Collection);
        Assert.Equal("Mongo", MongoOptions.SectionName);
        Assert.Equal("Jwt", JwtOptions.SectionName);
    }
}
