using UserDb.Domain.Abstractions;

namespace UserDb.Infrastructure.Security;

public sealed class BcryptPasswordHasher : IPasswordHasher
{
    /// <summary>Matches the cost the Node implementations used, so existing hashes verify.</summary>
    public const int WorkFactor = 10;

    public string Hash(string password) => BCrypt.Net.BCrypt.HashPassword(password, WorkFactor);

    public bool Verify(string password, string hash)
    {
        try
        {
            return BCrypt.Net.BCrypt.Verify(password, hash);
        }
        catch (BCrypt.Net.SaltParseException)
        {
            // A malformed stored hash is a failed login, not a 500.
            return false;
        }
    }
}
