using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using NSubstitute;
using NSubstitute.ClearExtensions;
using UserDb.Api.Contracts;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;

namespace UserDb.Tests.Api;

/// <summary>
/// Boots the real Program pipeline - routing, validation, the authentication
/// handler, the exception handler and Swagger - with the repository replaced,
/// so no database is involved.
/// </summary>
public sealed class PipelineTests : IClassFixture<ApiFactory>
{
    private readonly ApiFactory _factory;

    public PipelineTests(ApiFactory factory)
    {
        _factory = factory;
        _factory.Repository.ClearSubstitute();
    }

    private static User AUser(string id = "6a8a50348d27e4df080773b8") => new()
    {
        Id = id,
        Name = "ada",
        PasswordHash = BCrypt.Net.BCrypt.HashPassword("s3cret", 10),
        Status = false,
    };

    private async Task<HttpClient> AuthenticatedClientAsync(User user)
    {
        _factory.Repository.FindByNameAsync(user.Name, Arg.Any<CancellationToken>()).Returns(user);
        _factory.Repository.FindByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);

        var client = _factory.CreateClient();
        var login = await client.PostAsJsonAsync(
            "/api/auth/login",
            new { name = user.Name, password = "s3cret" });

        var body = await login.Content.ReadFromJsonAsync<LoginResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", body!.Token);
        return client;
    }

    [Fact]
    public async Task Login_is_the_only_anonymous_endpoint()
    {
        var client = _factory.CreateClient();
        _factory.Repository.AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>()).Returns(AUser());

        // Self-signup is the whole exploit: register anonymously, log in, then
        // call the unfiltered DELETE /api/users. Creating an account is a write
        // like any other now.
        var register = await client.PostAsJsonAsync(
            "/api/users",
            new { name = "ada", password = "s3cret" });
        Assert.Equal(HttpStatusCode.Unauthorized, register.StatusCode);
        await _factory.Repository.DidNotReceive().AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());

        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/users")).StatusCode);
        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.DeleteAsync("/api/users")).StatusCode);
    }

    [Fact]
    public async Task A_created_user_is_returned_without_its_password_hash()
    {
        var client = await AuthenticatedClientAsync(AUser());
        _factory.Repository.AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>()).Returns(AUser());

        var response = await client.PostAsJsonAsync(
            "/api/users",
            new { name = "ada", password = "s3cret" });

        Assert.DoesNotContain("$2", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Validation_rejects_a_short_password_with_400()
    {
        var client = await AuthenticatedClientAsync(AUser());

        var response = await client.PostAsJsonAsync(
            "/api/users",
            new { name = "ada", password = "ab" });

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task A_duplicate_name_becomes_409()
    {
        var client = await AuthenticatedClientAsync(AUser());
        _factory.Repository.AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>())
            .Returns<Task<User>>(_ => throw new DuplicateUserNameException("ada"));

        var response = await client.PostAsJsonAsync(
            "/api/users",
            new { name = "ada", password = "s3cret" });

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
    }

    [Fact]
    public async Task Bad_credentials_become_401()
    {
        _factory.Repository.FindByNameAsync("ada", Arg.Any<CancellationToken>()).Returns(AUser());

        var response = await _factory.CreateClient().PostAsJsonAsync(
            "/api/auth/login",
            new { name = "ada", password = "wrong" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task A_valid_token_reaches_the_guarded_endpoints()
    {
        var user = AUser();
        _factory.Repository.GetPageAsync(Arg.Any<UserQuery>(), Arg.Any<CancellationToken>())
            .Returns(new PagedUsers(1, [user]));

        var client = await AuthenticatedClientAsync(user);
        var response = await client.GetFromJsonAsync<UserListResponse>("/api/users");

        Assert.Equal(1, response!.Total);
        Assert.Equal("ada", response.Users[0].Name);
    }

    [Fact]
    public async Task A_token_whose_user_was_deleted_stops_working()
    {
        var user = AUser();
        var client = await AuthenticatedClientAsync(user);

        // Signature and expiry still check out; the account does not.
        _factory.Repository.FindByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns((User?)null);

        Assert.Equal(
            HttpStatusCode.Unauthorized,
            (await client.GetAsync("/api/users")).StatusCode);
    }

    [Fact]
    public async Task An_unknown_id_becomes_404()
    {
        var user = AUser();
        var client = await AuthenticatedClientAsync(user);
        _factory.Repository.FindByIdAsync("000000000000000000000000", Arg.Any<CancellationToken>())
            .Returns((User?)null);

        var response = await client.GetAsync("/api/users/000000000000000000000000");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task An_unsortable_column_is_rejected_before_it_reaches_Mongo()
    {
        var client = await AuthenticatedClientAsync(AUser());

        var response = await client.GetAsync("/api/users?orderBy=password");

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Delete_answers_204_and_DeleteAll_reports_a_count()
    {
        var user = AUser();
        var client = await AuthenticatedClientAsync(user);
        _factory.Repository.DeleteAsync(user.Id, Arg.Any<CancellationToken>()).Returns(true);
        _factory.Repository.DeleteAllAsync(Arg.Any<CancellationToken>()).Returns(7L);

        Assert.Equal(
            HttpStatusCode.NoContent,
            (await client.DeleteAsync($"/api/users/{user.Id}")).StatusCode);

        var all = await client.DeleteAsync("/api/users");
        var body = await all.Content.ReadFromJsonAsync<DeletedCountResponse>();
        Assert.Equal(7L, body!.Deleted);
    }

    [Fact]
    public async Task Update_renames_through_the_pipeline()
    {
        var user = AUser();
        var client = await AuthenticatedClientAsync(user);
        _factory.Repository.UpdateNameAsync(user.Id, "renamed", Arg.Any<CancellationToken>())
            .Returns(new User { Id = user.Id, Name = "renamed", PasswordHash = "h" });

        var response = await client.PutAsJsonAsync(
            "/api/users",
            new { id = user.Id, name = "renamed" });

        var body = await response.Content.ReadFromJsonAsync<UserResponse>();
        Assert.Equal("renamed", body!.Name);
    }

    [Fact]
    public async Task The_CORS_origin_falls_back_when_the_setting_is_absent()
    {
        using var defaulted = new ApiFactory { CorsOrigin = null };
        var client = defaulted.CreateClient();

        // Booting at all proves the default was applied; the configured case is
        // covered by every other test in this class.
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api-docs/v1.json")).StatusCode);
    }

    [Fact]
    public async Task Swagger_serves_the_document_and_the_UI()
    {
        var client = _factory.CreateClient();

        var document = await client.GetAsync("/api-docs/v1.json");
        Assert.Equal(HttpStatusCode.OK, document.StatusCode);

        var json = await document.Content.ReadAsStringAsync();
        Assert.Contains("/api/users", json);
        Assert.Contains("\"bearer\"", json);

        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api-docs/index.html")).StatusCode);
    }
}

/// <summary>Boots the app with the Mongo repository swapped for a substitute.</summary>
public sealed class ApiFactory : WebApplicationFactory<Program>
{
    public IUserRepository Repository { get; } = Substitute.For<IUserRepository>();

    /// <summary>Set to null to exercise the built-in default.</summary>
    public string? CorsOrigin { get; init; } = "http://example.test";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("MONGO_URI", "mongodb://localhost:27017/userdb_unused");
        builder.UseSetting("CORS_ORIGIN", CorsOrigin);
        builder.UseSetting("JWT_SECRET", "a-test-secret-long-enough-for-hmac-sha256-signing");
        builder.UseEnvironment("Production");

        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IUserRepository>();
            services.AddScoped(_ => Repository);
        });
    }
}
