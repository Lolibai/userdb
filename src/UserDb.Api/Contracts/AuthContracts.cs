using System.ComponentModel.DataAnnotations;

namespace UserDb.Api.Contracts;

public sealed record LoginRequest
{
    /// <example>ada</example>
    [Required(AllowEmptyStrings = false, ErrorMessage = "Provide user's name")]
    public required string Name { get; init; }

    /// <example>s3cret</example>
    [Required(AllowEmptyStrings = false, ErrorMessage = "Provide user's password")]
    public required string Password { get; init; }
}

/// <param name="Token">Send back as <c>Authorization: Bearer &lt;token&gt;</c>.</param>
public sealed record LoginResponse(string Token, UserResponse User);
