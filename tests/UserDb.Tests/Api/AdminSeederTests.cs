using Microsoft.Extensions.Configuration;
using NSubstitute;
using UserDb.Api.Setup;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Infrastructure.Security;

namespace UserDb.Tests.Api;

public sealed class AdminSeederTests
{
    private readonly IUserRepository _users = Substitute.For<IUserRepository>();
    private readonly IPasswordHasher _hasher = new BcryptPasswordHasher();

    private static IConfiguration Config(params (string Key, string? Value)[] pairs) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(pairs.Select(p => new KeyValuePair<string, string?>(p.Key, p.Value)))
            .Build();

    [Fact]
    public async Task Nothing_is_created_when_the_variables_are_unset()
    {
        Assert.False(await AdminSeeder.SeedAsync(_users, _hasher, Config()));
        await _users.DidNotReceive().AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Nothing_is_created_when_only_the_name_is_set()
    {
        var config = Config((AdminSeeder.UserKey, "admin"));

        Assert.False(await AdminSeeder.SeedAsync(_users, _hasher, config));
        await _users.DidNotReceive().AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Nothing_is_created_when_the_password_is_blank()
    {
        var config = Config((AdminSeeder.UserKey, "admin"), (AdminSeeder.PasswordKey, "   "));

        Assert.False(await AdminSeeder.SeedAsync(_users, _hasher, config));
        await _users.DidNotReceive().AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task An_existing_account_is_left_alone()
    {
        _users.FindByNameAsync("admin", Arg.Any<CancellationToken>())
            .Returns(new User { Name = "admin", PasswordHash = "already-here" });
        var config = Config((AdminSeeder.UserKey, "admin"), (AdminSeeder.PasswordKey, "s3cret-enough"));

        Assert.False(await AdminSeeder.SeedAsync(_users, _hasher, config));
        await _users.DidNotReceive().AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task The_first_account_is_created_with_a_hashed_password()
    {
        _users.FindByNameAsync("admin", Arg.Any<CancellationToken>()).Returns((User?)null);
        _users.AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>())
            .Returns(call => call.Arg<User>());
        var config = Config((AdminSeeder.UserKey, "admin"), (AdminSeeder.PasswordKey, "s3cret-enough"));

        Assert.True(await AdminSeeder.SeedAsync(_users, _hasher, config));

        await _users.Received(1).AddAsync(
            Arg.Is<User>(u =>
                u.Name == "admin"
                && u.PasswordHash != "s3cret-enough"
                && u.PasswordHash.StartsWith("$2")
                && !u.Status),
            Arg.Any<CancellationToken>());
    }
}
