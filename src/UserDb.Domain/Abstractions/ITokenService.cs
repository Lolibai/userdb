using UserDb.Domain.Entities;

namespace UserDb.Domain.Abstractions;

/// <param name="Subject">The user id the token was issued for.</param>
public sealed record TokenPrincipal(string Subject, string Name);

public interface ITokenService
{
    string Issue(User user);

    /// <summary>Returns null when the token is missing, expired or malformed.</summary>
    TokenPrincipal? Validate(string token);
}
