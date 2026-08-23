using Microsoft.AspNetCore.SignalR;
using UserDb.Api.Contracts;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;

namespace UserDb.Api.Realtime;

/// <summary>Adapts the domain's outbound presence port onto SignalR.</summary>
public sealed class SignalRPresenceNotifier(IHubContext<PresenceHub, IPresenceClient> hub)
    : IPresenceNotifier
{
    public Task UserRegisteredAsync(User user, CancellationToken ct = default) =>
        hub.Clients.All.NewUser(UserResponse.From(user));

    public Task StatusChangedAsync(PresenceUpdate update, CancellationToken ct = default) =>
        hub.Clients.All.StatusChanged(update);
}
