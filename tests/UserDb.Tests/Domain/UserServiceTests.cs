using NSubstitute;
using NSubstitute.ExceptionExtensions;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;
using UserDb.Domain.Services;

namespace UserDb.Tests.Domain;

public sealed class UserServiceTests
{
    private readonly IUserRepository _users = Substitute.For<IUserRepository>();
    private readonly IPasswordHasher _hasher = Substitute.For<IPasswordHasher>();
    private readonly IPresenceNotifier _presence = Substitute.For<IPresenceNotifier>();
    private readonly UserService _sut;

    public UserServiceTests() => _sut = new UserService(_users, _hasher, _presence);

    private static User AUser(string id = "6a8a50348d27e4df080773b8") => new()
    {
        Id = id,
        Name = "ada",
        PasswordHash = "$2b$10$hash",
        Status = false,
    };

    [Fact]
    public async Task GetPageAsync_passes_the_query_through()
    {
        var query = new UserQuery("name", SortDirection.Ascending, 2, 10);
        var page = new PagedUsers(42, [AUser()]);
        _users.GetPageAsync(query, Arg.Any<CancellationToken>()).Returns(page);

        Assert.Same(page, await _sut.GetPageAsync(query));
    }

    [Fact]
    public async Task GetByIdAsync_returns_the_user()
    {
        var user = AUser();
        _users.FindByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);

        Assert.Same(user, await _sut.GetByIdAsync(user.Id));
    }

    [Fact]
    public async Task GetByIdAsync_throws_when_absent()
    {
        _users.FindByIdAsync("missing", Arg.Any<CancellationToken>()).Returns((User?)null);

        await Assert.ThrowsAsync<UserNotFoundException>(() => _sut.GetByIdAsync("missing"));
    }

    [Fact]
    public async Task FindAsync_returns_null_rather_than_throwing()
    {
        _users.FindByIdAsync("missing", Arg.Any<CancellationToken>()).Returns((User?)null);

        Assert.Null(await _sut.FindAsync("missing"));
    }

    [Fact]
    public async Task RegisterAsync_hashes_the_password_and_announces_the_user()
    {
        _hasher.Hash("plain").Returns("hashed");
        var created = AUser();
        _users.AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>()).Returns(created);

        var result = await _sut.RegisterAsync("ada", "plain");

        Assert.Same(created, result);
        await _users.Received(1).AddAsync(
            Arg.Is<User>(u => u.Name == "ada" && u.PasswordHash == "hashed" && !u.Status),
            Arg.Any<CancellationToken>());
        await _presence.Received(1).UserRegisteredAsync(created, Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task RenameAsync_returns_the_updated_user()
    {
        var renamed = AUser();
        _users.UpdateNameAsync("id", "new", Arg.Any<CancellationToken>()).Returns(renamed);

        Assert.Same(renamed, await _sut.RenameAsync("id", "new"));
    }

    [Fact]
    public async Task RenameAsync_throws_when_nothing_matched()
    {
        _users.UpdateNameAsync("id", "new", Arg.Any<CancellationToken>()).Returns((User?)null);

        await Assert.ThrowsAsync<UserNotFoundException>(() => _sut.RenameAsync("id", "new"));
    }

    [Fact]
    public async Task RemoveAsync_succeeds_when_a_document_was_deleted()
    {
        _users.DeleteAsync("id", Arg.Any<CancellationToken>()).Returns(true);

        await _sut.RemoveAsync("id");

        await _users.Received(1).DeleteAsync("id", Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task RemoveAsync_throws_when_nothing_matched()
    {
        _users.DeleteAsync("id", Arg.Any<CancellationToken>()).Returns(false);

        await Assert.ThrowsAsync<UserNotFoundException>(() => _sut.RemoveAsync("id"));
    }

    [Fact]
    public async Task RemoveAllAsync_reports_the_count()
    {
        _users.DeleteAllAsync(Arg.Any<CancellationToken>()).Returns(7L);

        Assert.Equal(7L, await _sut.RemoveAllAsync());
    }

    [Fact]
    public async Task SetStatusAsync_writes_the_flag_then_broadcasts()
    {
        var user = AUser();

        await _sut.SetStatusAsync(user, true);

        await _users.Received(1).SetStatusAsync(user.Id, true, Arg.Any<CancellationToken>());
        await _presence.Received(1).StatusChangedAsync(
            Arg.Is<PresenceUpdate>(u => u.Id == user.Id && u.Name == "ada" && u.Status),
            Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task RegisterAsync_lets_a_duplicate_name_surface()
    {
        _hasher.Hash(Arg.Any<string>()).Returns("hashed");
        _users.AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>())
            .ThrowsAsync(new DuplicateUserNameException("ada"));

        await Assert.ThrowsAsync<DuplicateUserNameException>(
            () => _sut.RegisterAsync("ada", "plain"));
        await _presence.DidNotReceive().UserRegisteredAsync(
            Arg.Any<User>(), Arg.Any<CancellationToken>());
    }
}
