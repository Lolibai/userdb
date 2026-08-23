using NSubstitute;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;
using UserDb.Domain.Services;

namespace UserDb.Tests.Domain;

public sealed class AuthServiceTests
{
    private readonly IUserRepository _users = Substitute.For<IUserRepository>();
    private readonly IPasswordHasher _hasher = Substitute.For<IPasswordHasher>();
    private readonly ITokenService _tokens = Substitute.For<ITokenService>();
    private readonly AuthService _sut;

    public AuthServiceTests() => _sut = new AuthService(_users, _hasher, _tokens);

    private static User AUser() => new()
    {
        Id = "6a8a50348d27e4df080773b8",
        Name = "ada",
        PasswordHash = "$2b$10$hash",
    };

    [Fact]
    public async Task LoginAsync_issues_a_token_for_good_credentials()
    {
        var user = AUser();
        _users.FindByNameAsync("ada", Arg.Any<CancellationToken>()).Returns(user);
        _hasher.Verify("plain", user.PasswordHash).Returns(true);
        _tokens.Issue(user).Returns("a.jwt.token");

        var result = await _sut.LoginAsync("ada", "plain");

        Assert.Equal("a.jwt.token", result.Token);
        Assert.Same(user, result.User);
    }

    [Fact]
    public async Task LoginAsync_rejects_a_wrong_password_without_issuing_a_token()
    {
        var user = AUser();
        _users.FindByNameAsync("ada", Arg.Any<CancellationToken>()).Returns(user);
        _hasher.Verify("wrong", user.PasswordHash).Returns(false);

        await Assert.ThrowsAsync<InvalidCredentialsException>(
            () => _sut.LoginAsync("ada", "wrong"));
        _tokens.DidNotReceive().Issue(Arg.Any<User>());
    }

    [Fact]
    public async Task LoginAsync_answers_an_unknown_name_the_same_way()
    {
        _users.FindByNameAsync("ghost", Arg.Any<CancellationToken>()).Returns((User?)null);

        // Distinguishing the two would leak which names exist.
        var wrongName = await Assert.ThrowsAsync<InvalidCredentialsException>(
            () => _sut.LoginAsync("ghost", "plain"));

        _users.FindByNameAsync("ada", Arg.Any<CancellationToken>()).Returns(AUser());
        _hasher.Verify(Arg.Any<string>(), Arg.Any<string>()).Returns(false);
        var wrongPassword = await Assert.ThrowsAsync<InvalidCredentialsException>(
            () => _sut.LoginAsync("ada", "wrong"));

        Assert.Equal(wrongName.Message, wrongPassword.Message);
        _hasher.DidNotReceive().Verify("plain", Arg.Any<string>());
    }

    [Fact]
    public async Task ResolveAsync_re_reads_the_user_so_a_deleted_account_stops_working()
    {
        _tokens.Validate("a.jwt.token").Returns(new TokenPrincipal("gone", "ghost"));
        _users.FindByIdAsync("gone", Arg.Any<CancellationToken>()).Returns((User?)null);

        Assert.Null(await _sut.ResolveAsync("a.jwt.token"));
    }

    [Fact]
    public async Task ResolveAsync_returns_the_user_behind_a_valid_token()
    {
        var user = AUser();
        _tokens.Validate("a.jwt.token").Returns(new TokenPrincipal(user.Id, user.Name));
        _users.FindByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);

        Assert.Same(user, await _sut.ResolveAsync("a.jwt.token"));
    }

    [Fact]
    public async Task ResolveAsync_returns_null_for_an_invalid_token()
    {
        _tokens.Validate("bad").Returns((TokenPrincipal?)null);

        Assert.Null(await _sut.ResolveAsync("bad"));
        await _users.DidNotReceive().FindByIdAsync(Arg.Any<string>(), Arg.Any<CancellationToken>());
    }
}
