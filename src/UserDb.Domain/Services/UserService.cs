using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;

namespace UserDb.Domain.Services;

/// <summary>Everything the API does to users, independent of transport and storage.</summary>
public sealed class UserService(
    IUserRepository users,
    IPasswordHasher hasher,
    IPresenceNotifier presence)
{
    public Task<PagedUsers> GetPageAsync(UserQuery query, CancellationToken ct = default) =>
        users.GetPageAsync(query, ct);

    public async Task<User> GetByIdAsync(string id, CancellationToken ct = default) =>
        await users.FindByIdAsync(id, ct) ?? throw new UserNotFoundException(id);

    /// <summary>Like <see cref="GetByIdAsync"/> but returns null instead of throwing.</summary>
    public Task<User?> FindAsync(string id, CancellationToken ct = default) =>
        users.FindByIdAsync(id, ct);

    public async Task<User> RegisterAsync(string name, string password, CancellationToken ct = default)
    {
        var created = await users.AddAsync(
            new User
            {
                Name = name,
                PasswordHash = hasher.Hash(password),
                Status = false,
            },
            ct);

        await presence.UserRegisteredAsync(created, ct);
        return created;
    }

    public async Task<User> RenameAsync(string id, string name, CancellationToken ct = default) =>
        await users.UpdateNameAsync(id, name, ct) ?? throw new UserNotFoundException(id);

    public async Task RemoveAsync(string id, CancellationToken ct = default)
    {
        if (!await users.DeleteAsync(id, ct))
        {
            throw new UserNotFoundException(id);
        }
    }

    public Task<long> RemoveAllAsync(CancellationToken ct = default) => users.DeleteAllAsync(ct);

    /// <summary>Flips the presence flag and tells every connected client.</summary>
    public async Task SetStatusAsync(User user, bool status, CancellationToken ct = default)
    {
        await users.SetStatusAsync(user.Id, status, ct);
        await presence.StatusChangedAsync(new PresenceUpdate(user.Id, user.Name, status), ct);
    }
}
