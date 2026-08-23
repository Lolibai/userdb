using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;
using Microsoft.Extensions.Options;
using UserDb.Domain.Entities;
using UserDb.Infrastructure.Security;

namespace UserDb.Tests.Infrastructure;

public sealed class BcryptPasswordHasherTests
{
    private readonly BcryptPasswordHasher _sut = new();

    [Fact]
    public void Hash_then_Verify_round_trips()
    {
        var hash = _sut.Hash("s3cret");

        Assert.StartsWith("$2", hash);
        Assert.True(_sut.Verify("s3cret", hash));
        Assert.False(_sut.Verify("wrong", hash));
    }

    [Fact]
    public void Verify_accepts_a_hash_written_by_the_Node_implementations()
    {
        // bcrypt cost 10, produced by the Express/Nest versions for "pw123".
        const string FromNode = "$2b$10$roX7t33BrITJ5CtOaPgMG.42e90Tb9bCpKS7onx7YWcn5tcb4B2Be";

        Assert.True(_sut.Verify("pw123", FromNode));
    }

    [Fact]
    public void Verify_treats_a_malformed_stored_hash_as_a_failed_login()
    {
        // Not a 500: a corrupt row must not take the endpoint down.
        Assert.False(_sut.Verify("s3cret", "not-a-bcrypt-hash"));
    }
}

public sealed class JwtTokenServiceTests
{
    private static readonly JwtOptions Options = new()
    {
        Secret = "a-test-secret-long-enough-for-hmac-sha256-signing",
        Issuer = "userdb",
        Audience = "userdb",
        Lifetime = TimeSpan.FromHours(10),
    };

    private static JwtTokenService Create(TimeProvider? clock = null) =>
        new(Microsoft.Extensions.Options.Options.Create(Options), clock ?? TimeProvider.System);

    private static User AUser() => new()
    {
        Id = "6a8a50348d27e4df080773b8",
        Name = "ada",
        PasswordHash = "$2b$10$hash",
    };

    [Fact]
    public void Issue_then_Validate_round_trips_the_identity()
    {
        var sut = Create();

        var principal = sut.Validate(sut.Issue(AUser()));

        Assert.NotNull(principal);
        Assert.Equal(AUser().Id, principal.Subject);
        Assert.Equal("ada", principal.Name);
    }

    [Fact]
    public void Issue_does_not_put_the_password_hash_in_the_token()
    {
        // The Express version signed the entire user document.
        var token = Create().Issue(AUser());

        var payload = System.Text.Encoding.UTF8.GetString(
            Convert.FromBase64String(PadBase64(token.Split('.')[1])));

        Assert.DoesNotContain("$2b$", payload);
        Assert.DoesNotContain("PasswordHash", payload);
    }

    [Fact]
    public void Validate_rejects_an_expired_token()
    {
        var issuedAt = new DateTimeOffset(2026, 1, 1, 0, 0, 0, TimeSpan.Zero);
        var token = Create(new FakeClock(issuedAt)).Issue(AUser());

        // Eleven hours later, past the ten-hour lifetime.
        var later = Create(new FakeClock(issuedAt.AddHours(11)));

        Assert.Null(later.Validate(token));
    }

    [Theory]
    [InlineData("not-a-jwt")]
    [InlineData("")]
    public void Validate_rejects_a_malformed_token(string token) =>
        Assert.Null(Create().Validate(token));

    [Fact]
    public void Validate_rejects_a_token_signed_with_another_key()
    {
        var other = new JwtTokenService(
            Microsoft.Extensions.Options.Options.Create(new JwtOptions
            {
                Secret = "a-completely-different-secret-of-sufficient-length",
            }),
            TimeProvider.System);

        Assert.Null(Create().Validate(other.Issue(AUser())));
    }

    [Fact]
    public void ValidationParameters_allow_no_clock_skew()
    {
        // The default is five minutes, which silently extends every token.
        Assert.Equal(TimeSpan.Zero, JwtTokenService.ValidationParameters(Options).ClockSkew);
    }

    private static string PadBase64(string value) =>
        value.Replace('-', '+').Replace('_', '/').PadRight((value.Length + 3) / 4 * 4, '=');

    private sealed class FakeClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }
}

public sealed class JwtTokenServiceClaimShapeTests
{
    private static readonly JwtOptions Options = new()
    {
        Secret = "a-test-secret-long-enough-for-hmac-sha256-signing",
        Issuer = "userdb",
        Audience = "userdb",
    };

    private static JwtTokenService Service() =>
        new(Microsoft.Extensions.Options.Options.Create(Options), TimeProvider.System);

    /// <summary>Signs a token carrying exactly the claims given.</summary>
    private static string TokenWith(params Claim[] claims)
    {
        var token = new JwtSecurityToken(
            issuer: Options.Issuer,
            audience: Options.Audience,
            claims: claims,
            expires: DateTime.UtcNow.AddHours(1),
            signingCredentials: new SigningCredentials(
                JwtTokenService.SigningKey(Options),
                SecurityAlgorithms.HmacSha256));

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    [Fact]
    public void Validate_falls_back_to_the_ClaimTypes_spellings()
    {
        // A token minted by a different issuer may use the long claim URIs.
        var principal = Service().Validate(TokenWith(
            new Claim(ClaimTypes.NameIdentifier, "abc"),
            new Claim(ClaimTypes.Name, "ada")));

        Assert.NotNull(principal);
        Assert.Equal("abc", principal.Subject);
        Assert.Equal("ada", principal.Name);
    }

    [Theory]
    [InlineData(JwtRegisteredClaimNames.Sub, "abc")]
    [InlineData(JwtRegisteredClaimNames.UniqueName, "ada")]
    public void Validate_rejects_a_token_missing_half_its_identity(string type, string value) =>
        Assert.Null(Service().Validate(TokenWith(new Claim(type, value))));

    [Fact]
    public void Validate_rejects_a_token_with_no_identity_at_all() =>
        Assert.Null(Service().Validate(TokenWith(new Claim("irrelevant", "x"))));
}
