using Microsoft.AspNetCore.Mvc;
using NSubstitute;
using UserDb.Api.Contracts;
using UserDb.Api.Controllers;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Services;

namespace UserDb.Tests.Api;

public sealed class UsersControllerTests
{
    private readonly IUserRepository _repository = Substitute.For<IUserRepository>();
    private readonly IPasswordHasher _hasher = Substitute.For<IPasswordHasher>();
    private readonly IPresenceNotifier _presence = Substitute.For<IPresenceNotifier>();
    private readonly UsersController _sut;

    public UsersControllerTests() =>
        _sut = new UsersController(new UserService(_repository, _hasher, _presence));

    private static User AUser(string id = "6a8a50348d27e4df080773b8") => new()
    {
        Id = id,
        Name = "ada",
        PasswordHash = "$2b$10$hash",
    };

    [Fact]
    public async Task GetAll_returns_the_total_and_maps_to_responses()
    {
        _repository.GetPageAsync(Arg.Any<UserQuery>(), Arg.Any<CancellationToken>())
            .Returns(new PagedUsers(42, [AUser()]));

        var result = await _sut.GetAll(new UserQueryRequest(), CancellationToken.None);

        Assert.Equal(42, result.Value!.Total);
        Assert.Equal("ada", result.Value.Users[0].Name);
    }

    [Fact]
    public async Task GetById_maps_the_user()
    {
        _repository.FindByIdAsync("abc", Arg.Any<CancellationToken>()).Returns(AUser("abc"));

        var result = await _sut.GetById("abc", CancellationToken.None);

        Assert.Equal("abc", result.Value!.Id);
    }

    [Fact]
    public async Task Create_answers_201_pointing_at_the_new_user()
    {
        _hasher.Hash(Arg.Any<string>()).Returns("hashed");
        _repository.AddAsync(Arg.Any<User>(), Arg.Any<CancellationToken>()).Returns(AUser());

        var result = await _sut.Create(
            new CreateUserRequest { Name = "ada", Password = "s3cret" },
            CancellationToken.None);

        var created = Assert.IsType<CreatedAtActionResult>(result.Result);
        Assert.Equal(nameof(UsersController.GetById), created.ActionName);
        Assert.Equal(AUser().Id, created.RouteValues!["id"]);
        await _presence.Received(1).UserRegisteredAsync(Arg.Any<User>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Update_maps_the_renamed_user()
    {
        _repository.UpdateNameAsync("abc", "renamed", Arg.Any<CancellationToken>())
            .Returns(new User { Id = "abc", Name = "renamed", PasswordHash = "h" });

        var result = await _sut.Update(
            new UpdateUserRequest { Id = "abc", Name = "renamed" },
            CancellationToken.None);

        Assert.Equal("renamed", result.Value!.Name);
    }

    [Fact]
    public async Task Delete_answers_204()
    {
        _repository.DeleteAsync("abc", Arg.Any<CancellationToken>()).Returns(true);

        Assert.IsType<NoContentResult>(await _sut.Delete("abc", CancellationToken.None));
    }

    [Fact]
    public async Task DeleteAll_reports_how_many_went()
    {
        _repository.DeleteAllAsync(Arg.Any<CancellationToken>()).Returns(7L);

        var result = await _sut.DeleteAll(CancellationToken.None);

        Assert.Equal(7L, result.Value!.Deleted);
    }
}

public sealed class AuthControllerTests
{
    [Fact]
    public async Task Login_returns_the_token_and_the_user_without_its_hash()
    {
        var users = Substitute.For<IUserRepository>();
        var hasher = Substitute.For<IPasswordHasher>();
        var tokens = Substitute.For<ITokenService>();
        var user = new User { Id = "abc", Name = "ada", PasswordHash = "$2b$10$hash" };

        users.FindByNameAsync("ada", Arg.Any<CancellationToken>()).Returns(user);
        hasher.Verify("s3cret", user.PasswordHash).Returns(true);
        tokens.Issue(user).Returns("a.jwt.token");

        var sut = new AuthController(new AuthService(users, hasher, tokens));

        var result = await sut.Login(
            new LoginRequest { Name = "ada", Password = "s3cret" },
            CancellationToken.None);

        Assert.Equal("a.jwt.token", result.Value!.Token);
        Assert.Equal("ada", result.Value.User.Name);
    }
}
