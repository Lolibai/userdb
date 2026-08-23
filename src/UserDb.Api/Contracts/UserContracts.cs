using System.ComponentModel.DataAnnotations;
using UserDb.Domain.Entities;

namespace UserDb.Api.Contracts;

/// <summary>A user as the API returns it. The password hash has no member here.</summary>
public sealed record UserResponse(
    string Id,
    string Name,
    bool Status,
    DateTime CreatedAt,
    DateTime UpdatedAt)
{
    public static UserResponse From(User user) =>
        new(user.Id, user.Name, user.Status, user.CreatedAt, user.UpdatedAt);
}

/// <param name="Total">Total users, ignoring pagination.</param>
public sealed record UserListResponse(long Total, IReadOnlyList<UserResponse> Users);

public sealed record CreateUserRequest
{
    /// <example>ada</example>
    [Required(AllowEmptyStrings = false, ErrorMessage = "Provide user's name")]
    [StringLength(255, MinimumLength = 1)]
    public required string Name { get; init; }

    /// <example>s3cret</example>
    [Required(AllowEmptyStrings = false, ErrorMessage = "Provide user's password")]
    [StringLength(72, MinimumLength = 6)]
    public required string Password { get; init; }
}

public sealed record UpdateUserRequest
{
    [Required]
    public required string Id { get; init; }

    [Required(AllowEmptyStrings = false)]
    [StringLength(255, MinimumLength = 1)]
    public required string Name { get; init; }
}

public sealed record DeletedCountResponse(long Deleted);
