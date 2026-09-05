using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;

namespace UserDb.Api.Setup;

/// <summary>
/// Creates the first account at startup.
///
/// Registration is no longer anonymous, which leaves a fresh deployment with no
/// way in: creating an account needs a token, and a token needs an account. This
/// closes that loop from configuration rather than by reopening the endpoint.
///
/// Keyed on the name rather than on "is the directory empty", so it is also the
/// recovery path if the last account is deleted: set the two variables, restart,
/// log in. The cost is that the account reappears while they remain set, which
/// is why they belong in a deployment secret and not in a committed .env.
/// </summary>
public static class AdminSeeder
{
    public const string UserKey = "BOOTSTRAP_USER";
    public const string PasswordKey = "BOOTSTRAP_PASSWORD";

    /// <returns><c>true</c> if an account was created.</returns>
    public static async Task<bool> SeedAsync(
        IUserRepository users,
        IPasswordHasher hasher,
        IConfiguration configuration,
        CancellationToken ct = default)
    {
        var name = configuration[UserKey];
        var password = configuration[PasswordKey];

        // Unset is the normal case, not an error: an established deployment
        // should not be carrying a bootstrap password in its environment.
        if (string.IsNullOrWhiteSpace(name) || string.IsNullOrWhiteSpace(password)) return false;

        if (await users.FindByNameAsync(name, ct) is not null) return false;

        await users.AddAsync(
            new User
            {
                Name = name,
                PasswordHash = hasher.Hash(password),
                Status = false,
            },
            ct);

        return true;
    }
}
