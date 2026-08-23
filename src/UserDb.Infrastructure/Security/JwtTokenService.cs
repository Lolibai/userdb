using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;

namespace UserDb.Infrastructure.Security;

public sealed class JwtTokenService(IOptions<JwtOptions> options, TimeProvider clock) : ITokenService
{
    private readonly JwtOptions _options = options.Value;
    // MapInboundClaims rewrites "sub" to ClaimTypes.NameIdentifier behind our
    // back. Off, so claims read back exactly as they were signed.
    private readonly JwtSecurityTokenHandler _handler = new() { MapInboundClaims = false };

    public static SymmetricSecurityKey SigningKey(JwtOptions options) =>
        new(Encoding.UTF8.GetBytes(options.Secret));

    public static TokenValidationParameters ValidationParameters(JwtOptions options) => new()
    {
        ValidateIssuer = true,
        ValidIssuer = options.Issuer,
        ValidateAudience = true,
        ValidAudience = options.Audience,
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = SigningKey(options),
        ValidateLifetime = true,
        // Default is five minutes of leeway, which silently extends every token.
        ClockSkew = TimeSpan.Zero,
    };

    public string Issue(User user)
    {
        var now = clock.GetUtcNow().UtcDateTime;

        // Deliberately minimal: the Express version signed the whole user
        // document, bcrypt hash included.
        var token = new JwtSecurityToken(
            issuer: _options.Issuer,
            audience: _options.Audience,
            claims:
            [
                new Claim(JwtRegisteredClaimNames.Sub, user.Id),
                new Claim(JwtRegisteredClaimNames.UniqueName, user.Name),
            ],
            notBefore: now,
            expires: now.Add(_options.Lifetime),
            signingCredentials: new SigningCredentials(
                SigningKey(_options),
                SecurityAlgorithms.HmacSha256));

        return _handler.WriteToken(token);
    }

    public TokenPrincipal? Validate(string token)
    {
        try
        {
            var principal = _handler.ValidateToken(
                token,
                ValidationParameters(_options),
                out _);

            var subject = principal.FindFirst(JwtRegisteredClaimNames.Sub)?.Value
                ?? principal.FindFirst(ClaimTypes.NameIdentifier)?.Value;
            var name = principal.FindFirst(JwtRegisteredClaimNames.UniqueName)?.Value
                ?? principal.FindFirst(ClaimTypes.Name)?.Value;

            return subject is null || name is null ? null : new TokenPrincipal(subject, name);
        }
        catch (Exception e) when (e is SecurityTokenException or ArgumentException)
        {
            return null;
        }
    }
}
