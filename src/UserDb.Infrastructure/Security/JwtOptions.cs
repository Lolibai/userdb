namespace UserDb.Infrastructure.Security;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    /// <summary>From JWT_SECRET. Required; startup fails without it.</summary>
    public string Secret { get; set; } = string.Empty;

    public string Issuer { get; set; } = "userdb";

    public string Audience { get; set; } = "userdb";

    public TimeSpan Lifetime { get; set; } = TimeSpan.FromHours(10);
}
