using UserDb.Domain.Entities;

namespace UserDb.Domain.Abstractions;

/// <summary>Persistence port. Implemented in the infrastructure layer.</summary>
public interface IUserRepository
{
    Task<PagedUsers> GetPageAsync(UserQuery query, CancellationToken ct = default);

    Task<User?> FindByIdAsync(string id, CancellationToken ct = default);

    Task<User?> FindByNameAsync(string name, CancellationToken ct = default);

    /// <summary>Throws <see cref="Exceptions.DuplicateUserNameException"/> if the name is taken.</summary>
    Task<User> AddAsync(User user, CancellationToken ct = default);

    /// <summary>Returns null when no document matched.</summary>
    Task<User?> UpdateNameAsync(string id, string name, CancellationToken ct = default);

    Task<bool> DeleteAsync(string id, CancellationToken ct = default);

    Task<long> DeleteAllAsync(CancellationToken ct = default);

    /// <summary>Best-effort presence flag; a missing user is not an error.</summary>
    Task SetStatusAsync(string id, bool status, CancellationToken ct = default);

    /// <summary>
    /// Round-trips a command to the database. Exists so the container health
    /// check can tell a live process from a live process talking to nothing —
    /// a check that only proves the web host is listening reports healthy right
    /// through a database outage.
    /// </summary>
    Task<bool> PingAsync(CancellationToken ct = default);
}
