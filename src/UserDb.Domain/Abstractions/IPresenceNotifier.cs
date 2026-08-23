using UserDb.Domain.Entities;

namespace UserDb.Domain.Abstractions;

/// <param name="Status">True when the user came online.</param>
public sealed record PresenceUpdate(string Id, string Name, bool Status);

/// <summary>
/// Outbound port for realtime broadcasts. Keeps the domain free of SignalR.
/// </summary>
public interface IPresenceNotifier
{
    Task UserRegisteredAsync(User user, CancellationToken ct = default);

    Task StatusChangedAsync(PresenceUpdate update, CancellationToken ct = default);
}
