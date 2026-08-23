using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;

namespace UserDb.Domain.Services;

/// <param name="Token">Bearer token for the <c>Authorization</c> header.</param>
public sealed record AuthResult(string Token, User User);

public sealed class AuthService(
    IUserRepository users,
    IPasswordHasher hasher,
    ITokenService tokens)
{
    public async Task<AuthResult> LoginAsync(string name, string password, CancellationToken ct = default)
    {
        var user = await users.FindByNameAsync(name, ct);

        // One failure for both cases: telling them apart would leak which
        // names exist.
        if (user is null || !hasher.Verify(password, user.PasswordHash))
        {
            throw new InvalidCredentialsException();
        }

        return new AuthResult(tokens.Issue(user), user);
    }

    /// <summary>
    /// Resolves a token to its user. Re-reads the record so a token for a
    /// deleted account stops working immediately.
    /// </summary>
    public async Task<User?> ResolveAsync(string token, CancellationToken ct = default)
    {
        var principal = tokens.Validate(token);
        return principal is null ? null : await users.FindByIdAsync(principal.Subject, ct);
    }
}
