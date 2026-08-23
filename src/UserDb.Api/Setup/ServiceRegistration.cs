using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.Extensions.Options;
using Microsoft.OpenApi;
using MongoDB.Driver;
using UserDb.Api.Realtime;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Services;
using UserDb.Infrastructure.Mongo;
using UserDb.Infrastructure.Security;

namespace UserDb.Api.Setup;

public static class ServiceRegistration
{
    /// <summary>Reads a required setting, failing at startup rather than at first use.</summary>
    public static string Require(IConfiguration configuration, string key)
    {
        var value = configuration[key];
        return string.IsNullOrWhiteSpace(value)
            ? throw new InvalidOperationException(
                $"{key} is not set. Add it to your .env file (see .env.example).")
            : value;
    }

    public static IServiceCollection AddMongo(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        // Read eagerly: inside Configure<> this would not run until the first
        // request, turning a misconfiguration into a 500 instead of a failed start.
        var uri = Require(configuration, "MONGO_URI");
        var database = configuration["MONGO_DB"];
        var collection = configuration["MONGO_COLLECTION"] ?? "users";

        services.Configure<MongoOptions>(options =>
        {
            options.Uri = uri;
            options.Database = database;
            options.Collection = collection;
        });

        services.AddSingleton<IMongoClient>(sp =>
            new MongoClient(sp.GetRequiredService<IOptions<MongoOptions>>().Value.Uri));

        services.AddSingleton(sp =>
        {
            var options = sp.GetRequiredService<IOptions<MongoOptions>>().Value;
            var url = new MongoUrl(options.Uri);
            var databaseName = options.Database ?? url.DatabaseName
                ?? throw new InvalidOperationException(
                    "No database in MONGO_URI and MONGO_DB is not set.");

            return sp.GetRequiredService<IMongoClient>()
                .GetDatabase(databaseName)
                .GetCollection<UserDocument>(options.Collection);
        });

        services.AddScoped<IUserRepository, MongoUserRepository>();
        return services;
    }

    public static IServiceCollection AddSecurity(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var secret = Require(configuration, "JWT_SECRET");
        var lifetime = TimeSpan.TryParse(configuration["JWT_LIFETIME"], out var parsed)
            ? parsed
            : TimeSpan.FromHours(10);

        services.Configure<JwtOptions>(options =>
        {
            options.Secret = secret;
            options.Lifetime = lifetime;
        });

        services.AddSingleton(TimeProvider.System);
        services.AddSingleton<IPasswordHasher, BcryptPasswordHasher>();
        services.AddSingleton<ITokenService, JwtTokenService>();

        services
            .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(options =>
            {
                options.TokenValidationParameters = JwtTokenService.ValidationParameters(
                    new JwtOptions { Secret = secret });

                options.Events = new JwtBearerEvents
                {
                    // A browser WebSocket cannot set headers, so SignalR passes
                    // the token on the query string instead.
                    OnMessageReceived = context =>
                    {
                        var token = context.Request.Query["access_token"];
                        if (!string.IsNullOrEmpty(token) &&
                            context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                        {
                            context.Token = token;
                        }

                        return Task.CompletedTask;
                    },

                    // Signature and expiry alone would keep honouring a token
                    // whose account has since been deleted. Re-read the user.
                    OnTokenValidated = async context =>
                    {
                        // JwtBearer remaps "sub" to NameIdentifier on the way
                        // in (which is also what SignalR reads for
                        // Context.UserIdentifier), so accept either spelling.
                        var subject =
                            context.Principal?.FindFirst(ClaimTypes.NameIdentifier)?.Value
                            ?? context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;

                        var users = context.HttpContext.RequestServices
                            .GetRequiredService<UserService>();

                        if (subject is null ||
                            await users.FindAsync(subject, context.HttpContext.RequestAborted) is null)
                        {
                            context.Fail("Invalid token");
                        }
                    },
                };
            });

        services.AddAuthorization();
        return services;
    }

    public const string DefaultCorsOrigin = "http://localhost:3000";

    public static IServiceCollection AddFrontendCors(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var origin = configuration["CORS_ORIGIN"] ?? DefaultCorsOrigin;

        return services.AddCors(options => options.AddDefaultPolicy(policy => policy
            .WithOrigins(origin)
            .AllowAnyHeader()
            .AllowAnyMethod()
            // Required for the SignalR handshake.
            .AllowCredentials()));
    }

    public static IServiceCollection AddDomain(this IServiceCollection services)
    {
        services.AddScoped<UserService>();
        services.AddScoped<AuthService>();
        services.AddScoped<IPresenceNotifier, SignalRPresenceNotifier>();
        return services;
    }

    public static IServiceCollection AddApiDocs(this IServiceCollection services)
    {
        services.AddEndpointsApiExplorer();
        services.AddSwaggerGen(options =>
        {
            options.SwaggerDoc("v1", new OpenApiInfo
            {
                Title = "userdb API",
                Version = "3.0.0",
                Description = string.Join(
                    '\n',
                    "User directory with JWT auth and a SignalR presence layer.",
                    "",
                    "**Authentication.** `POST /api/auth/login` returns a token; send it",
                    "as `Authorization: Bearer <token>`. Every endpoint except that one",
                    "and `POST /api/users` (registration) requires it.",
                    "",
                    "**Presence.** Connect a SignalR client to `/hubs/presence` with",
                    "`?access_token=<jwt>`. The server invokes `StatusChanged` when a",
                    "user goes on- or offline and `NewUser` when someone registers."),
            });

            options.AddSecurityDefinition(
                JwtBearerDefaults.AuthenticationScheme,
                new OpenApiSecurityScheme
                {
                    Name = "Authorization",
                    Type = SecuritySchemeType.Http,
                    Scheme = "bearer",
                    BearerFormat = "JWT",
                    In = ParameterLocation.Header,
                });

            // OpenAPI.NET v2 requires a reference here, not the scheme itself.
            options.AddSecurityRequirement(document => new OpenApiSecurityRequirement
            {
                [new OpenApiSecuritySchemeReference(
                    JwtBearerDefaults.AuthenticationScheme,
                    document)] = [],
            });

            var xml = Path.Combine(AppContext.BaseDirectory, "UserDb.Api.xml");
            if (File.Exists(xml))
            {
                options.IncludeXmlComments(xml);
            }
        });

        return services;
    }
}
