using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using UserDb.Domain.Services;

namespace UserDb.Api.Realtime;

/// <summary>
/// Tracks who is online. <see cref="AuthorizeAttribute"/> rejects the
/// connection during the handshake, so a connected client is always
/// authenticated - there is no window where an unauthenticated socket counts
/// as connected.
/// </summary>
[Authorize]
public sealed class PresenceHub(UserService users, ILogger<PresenceHub> logger)
    : Hub<IPresenceClient>
{
    public override async Task OnConnectedAsync()
    {
        var user = await ResolveAsync();
        if (user is not null)
        {
            await users.SetStatusAsync(user, true, Context.ConnectionAborted);
        }

        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        try
        {
            var user = await ResolveAsync();
            if (user is not null)
            {
                await users.SetStatusAsync(user, false, CancellationToken.None);
            }
        }
        catch (Exception e)
        {
            // A disconnect must never bring the process down.
            logger.LogError(e, "Failed to clear presence for connection {ConnectionId}", Context.ConnectionId);
        }

        await base.OnDisconnectedAsync(exception);
    }

    /// <summary>The authenticated user behind this connection, if it still exists.</summary>
    private async Task<Domain.Entities.User?> ResolveAsync()
    {
        var id = Context.UserIdentifier;
        return id is null ? null : await users.FindAsync(id);
    }
}
