using System.Security.Claims;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging.Abstractions;
using NSubstitute;
using UserDb.Api.Contracts;
using UserDb.Api.Realtime;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Services;

namespace UserDb.Tests.Api;

public sealed class SignalRPresenceNotifierTests
{
    private readonly IPresenceClient _client = Substitute.For<IPresenceClient>();
    private readonly SignalRPresenceNotifier _sut;

    public SignalRPresenceNotifierTests()
    {
        var hub = Substitute.For<IHubContext<PresenceHub, IPresenceClient>>();
        var clients = Substitute.For<IHubClients<IPresenceClient>>();
        clients.All.Returns(_client);
        hub.Clients.Returns(clients);
        _sut = new SignalRPresenceNotifier(hub);
    }

    [Fact]
    public async Task UserRegisteredAsync_broadcasts_the_response_shape_not_the_entity()
    {
        var user = new User { Id = "abc", Name = "ada", PasswordHash = "$2b$10$hash" };

        await _sut.UserRegisteredAsync(user);

        await _client.Received(1).NewUser(Arg.Is<UserResponse>(u => u.Id == "abc" && u.Name == "ada"));
    }

    [Fact]
    public async Task StatusChangedAsync_broadcasts_the_update()
    {
        var update = new PresenceUpdate("abc", "ada", true);

        await _sut.StatusChangedAsync(update);

        await _client.Received(1).StatusChanged(update);
    }
}

public sealed class PresenceHubTests
{
    private readonly IUserRepository _repository = Substitute.For<IUserRepository>();
    private readonly IPresenceNotifier _presence = Substitute.For<IPresenceNotifier>();
    private readonly UserService _users;

    public PresenceHubTests() =>
        _users = new UserService(_repository, Substitute.For<IPasswordHasher>(), _presence);

    private PresenceHub CreateHub(string? userId)
    {
        var hub = new PresenceHub(_users, NullLogger<PresenceHub>.Instance)
        {
            Clients = Substitute.For<IHubCallerClients<IPresenceClient>>(),
            Context = new FakeContext(userId),
            Groups = Substitute.For<IGroupManager>(),
        };

        return hub;
    }

    private static User AUser() => new()
    {
        Id = "6a8a50348d27e4df080773b8",
        Name = "ada",
        PasswordHash = "$2b$10$hash",
    };

    [Fact]
    public async Task OnConnectedAsync_marks_the_user_online()
    {
        var user = AUser();
        _repository.FindByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);

        await CreateHub(user.Id).OnConnectedAsync();

        await _repository.Received(1).SetStatusAsync(user.Id, true, Arg.Any<CancellationToken>());
        await _presence.Received(1).StatusChangedAsync(
            Arg.Is<PresenceUpdate>(u => u.Status), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task OnConnectedAsync_ignores_a_connection_with_no_identity()
    {
        await CreateHub(null).OnConnectedAsync();

        await _repository.DidNotReceive().SetStatusAsync(
            Arg.Any<string>(), Arg.Any<bool>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task OnDisconnectedAsync_marks_the_user_offline()
    {
        var user = AUser();
        _repository.FindByIdAsync(user.Id, Arg.Any<CancellationToken>()).Returns(user);

        await CreateHub(user.Id).OnDisconnectedAsync(null);

        await _repository.Received(1).SetStatusAsync(user.Id, false, Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task OnDisconnectedAsync_ignores_a_user_that_no_longer_exists()
    {
        _repository.FindByIdAsync("gone", Arg.Any<CancellationToken>()).Returns((User?)null);

        await CreateHub("gone").OnDisconnectedAsync(null);

        await _repository.DidNotReceive().SetStatusAsync(
            Arg.Any<string>(), Arg.Any<bool>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task OnDisconnectedAsync_swallows_a_failure_rather_than_faulting()
    {
        // A disconnect must never take the process down.
        _repository.FindByIdAsync(Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns<Task<User?>>(_ => throw new InvalidOperationException("db down"));

        await CreateHub("abc").OnDisconnectedAsync(null);
    }

    private sealed class FakeContext(string? userId) : HubCallerContext
    {
        public override string ConnectionId => "connection-1";

        public override string? UserIdentifier => userId;

        public override ClaimsPrincipal? User => null;

        public override IDictionary<object, object?> Items { get; } =
            new Dictionary<object, object?>();

        public override IFeatureCollection Features { get; } = new FeatureCollection();

        public override CancellationToken ConnectionAborted => CancellationToken.None;

        public override void Abort()
        {
        }
    }
}
