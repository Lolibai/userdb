using UserDb.Api.Contracts;
using UserDb.Domain.Abstractions;

namespace UserDb.Api.Realtime;

/// <summary>
/// The methods a connected client exposes. A typed hub means a renamed event
/// is a compile error rather than a silently dead subscription.
/// </summary>
public interface IPresenceClient
{
    Task StatusChanged(PresenceUpdate update);

    Task NewUser(UserResponse user);
}
