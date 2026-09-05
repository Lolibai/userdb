using MongoDB.Driver;
using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;
using UserDb.Infrastructure.Mongo;
using SortDirection = UserDb.Domain.Entities.SortDirection;

namespace UserDb.Tests.Infrastructure;

/// <summary>
/// Runs against a throwaway collection in the configured database. Mocking
/// IMongoCollection would not exercise what actually matters here: the
/// duplicate-key error code, ObjectId parsing, and the sort/skip/limit the
/// driver builds. Skipped when MONGO_URI is not configured.
/// </summary>
[Collection("Mongo")]
public sealed class MongoUserRepositoryTests : IAsyncLifetime
{
    private IMongoCollection<UserDocument> _collection = null!;
    private MongoUserRepository _sut = null!;
    private IMongoDatabase? _database;
    private string _collectionName = null!;

    public static string? Uri => MongoTestEnvironment.Uri;

    public async Task InitializeAsync()
    {
        if (Uri is null)
        {
            return;
        }

        var url = new MongoUrl(Uri);
        _database = new MongoClient(Uri).GetDatabase(
            MongoTestEnvironment.Database ?? url.DatabaseName);

        _collectionName = $"users_test_{Guid.NewGuid():N}";
        _collection = _database.GetCollection<UserDocument>(_collectionName);

        // The production collection has this index; the behaviour under test
        // (duplicate name -> 409) depends on it.
        await _collection.Indexes.CreateOneAsync(new CreateIndexModel<UserDocument>(
            Builders<UserDocument>.IndexKeys.Ascending(d => d.Name),
            new CreateIndexOptions { Unique = true }));

        _sut = new MongoUserRepository(_collection);
    }

    public async Task DisposeAsync()
    {
        if (_database is not null)
        {
            await _database.DropCollectionAsync(_collectionName);
        }
    }

    private static User NewUser(string name) => new()
    {
        Name = name,
        PasswordHash = "$2b$10$hash",
        Status = false,
    };

    [SkippableFact]
    public async Task AddAsync_assigns_an_id_and_round_trips()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        var created = await _sut.AddAsync(NewUser("ada"));

        Assert.NotEmpty(created.Id);
        Assert.Equal("ada", created.Name);

        var found = await _sut.FindByIdAsync(created.Id);
        Assert.NotNull(found);
        Assert.Equal("ada", found.Name);
        Assert.Equal("$2b$10$hash", found.PasswordHash);
    }

    [SkippableFact]
    public async Task AddAsync_translates_a_duplicate_name()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        await _sut.AddAsync(NewUser("ada"));

        await Assert.ThrowsAsync<DuplicateUserNameException>(
            () => _sut.AddAsync(NewUser("ada")));
    }

    [SkippableFact]
    public async Task FindByIdAsync_treats_a_non_ObjectId_as_a_miss()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        // The driver would otherwise throw on an unparseable id.
        Assert.Null(await _sut.FindByIdAsync("not-an-object-id"));
        Assert.Null(await _sut.FindByIdAsync("000000000000000000000000"));
    }

    [SkippableFact]
    public async Task FindByNameAsync_finds_and_misses()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        await _sut.AddAsync(NewUser("ada"));

        Assert.NotNull(await _sut.FindByNameAsync("ada"));
        Assert.Null(await _sut.FindByNameAsync("ghost"));
    }

    [SkippableFact]
    public async Task GetPageAsync_sorts_skips_and_limits()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        foreach (var name in new[] { "carol", "alice", "bob" })
        {
            await _sut.AddAsync(NewUser(name));
        }

        var ascending = await _sut.GetPageAsync(new UserQuery("name", SortDirection.Ascending, 1, 2));
        Assert.Equal(3, ascending.Total);
        Assert.Equal(["alice", "bob"], ascending.Users.Select(u => u.Name));

        var secondPage = await _sut.GetPageAsync(new UserQuery("name", SortDirection.Ascending, 2, 2));
        Assert.Equal(["carol"], secondPage.Users.Select(u => u.Name));

        var descending = await _sut.GetPageAsync(new UserQuery("name", SortDirection.Descending, 1, 3));
        Assert.Equal(["carol", "bob", "alice"], descending.Users.Select(u => u.Name));
    }

    [SkippableFact]
    public async Task GetPageAsync_falls_back_to_name_for_an_unmapped_column()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        await _sut.AddAsync(NewUser("bob"));
        await _sut.AddAsync(NewUser("alice"));

        var page = await _sut.GetPageAsync(new UserQuery("password", SortDirection.Ascending, 1, 10));

        Assert.Equal(["alice", "bob"], page.Users.Select(u => u.Name));
    }

    [SkippableFact]
    public async Task UpdateNameAsync_returns_the_updated_document()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        var created = await _sut.AddAsync(NewUser("ada"));

        var updated = await _sut.UpdateNameAsync(created.Id, "renamed");

        Assert.NotNull(updated);
        Assert.Equal("renamed", updated.Name);
        Assert.True(updated.UpdatedAt >= created.UpdatedAt);
    }

    [SkippableFact]
    public async Task UpdateNameAsync_misses_on_an_unknown_or_malformed_id()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        Assert.Null(await _sut.UpdateNameAsync("not-an-object-id", "x"));
        Assert.Null(await _sut.UpdateNameAsync("000000000000000000000000", "x"));
    }

    [SkippableFact]
    public async Task UpdateNameAsync_translates_a_duplicate_name()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        await _sut.AddAsync(NewUser("taken"));
        var other = await _sut.AddAsync(NewUser("ada"));

        await Assert.ThrowsAsync<DuplicateUserNameException>(
            () => _sut.UpdateNameAsync(other.Id, "taken"));
    }

    [SkippableFact]
    public async Task DeleteAsync_reports_whether_anything_matched()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        var created = await _sut.AddAsync(NewUser("ada"));

        Assert.True(await _sut.DeleteAsync(created.Id));
        Assert.False(await _sut.DeleteAsync(created.Id));
        Assert.False(await _sut.DeleteAsync("not-an-object-id"));
    }

    [SkippableFact]
    public async Task DeleteAllAsync_empties_the_collection()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        await _sut.AddAsync(NewUser("ada"));
        await _sut.AddAsync(NewUser("bob"));

        Assert.Equal(2, await _sut.DeleteAllAsync());
        Assert.Equal(0, (await _sut.GetPageAsync(new UserQuery("name", SortDirection.Ascending, 1, 10))).Total);
    }

    [SkippableFact]
    public async Task SetStatusAsync_flips_the_flag_and_tolerates_a_missing_user()
    {
        Skip.If(Uri is null, MongoTestEnvironment.SkipReason);

        var created = await _sut.AddAsync(NewUser("ada"));

        await _sut.SetStatusAsync(created.Id, true);
        Assert.True((await _sut.FindByIdAsync(created.Id))!.Status);

        await _sut.SetStatusAsync(created.Id, false);
        Assert.False((await _sut.FindByIdAsync(created.Id))!.Status);

        // A socket can close after the account was deleted; neither of these
        // may throw.
        await _sut.SetStatusAsync("000000000000000000000000", true);
        await _sut.SetStatusAsync("not-an-object-id", true);
    }

    [Fact]
    public async Task Ping_is_false_when_the_server_cannot_be_reached()
    {
        // The failure path is the one that matters: it is what turns the
        // container unhealthy. Port 1 with a short selection timeout so the
        // test costs a fraction of a second rather than the 30s default.
        var collection = new MongoClient("mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=250")
            .GetDatabase("unreachable")
            .GetCollection<UserDocument>("users");

        Assert.False(await new MongoUserRepository(collection).PingAsync());
    }

    [SkippableFact]
    public async Task Ping_round_trips_a_command_to_the_database()
    {
        Skip.If(_sut is null, "MONGO_URI is not set");

        Assert.True(await _sut!.PingAsync());
    }
}

public static class MongoTestEnvironment
{
    public const string SkipReason = "MONGO_URI is not configured; skipping database tests.";

    static MongoTestEnvironment()
    {
        foreach (var file in new[] { ".env.dev", ".env" })
        {
            var path = UserDb.Api.Setup.EnvironmentFile.Locate(file, AppContext.BaseDirectory);
            if (path is not null)
            {
                DotNetEnv.Env.Load(path);
                break;
            }
        }
    }

    public static string? Uri => Environment.GetEnvironmentVariable("MONGO_URI");

    public static string? Database => Environment.GetEnvironmentVariable("MONGO_DB");
}
