namespace UserDb.Domain.Entities;

/// <summary>A user of the directory.</summary>
public sealed class User
{
    /// <summary>Mongo ObjectId, rendered as a 24-character hex string.</summary>
    public string Id { get; init; } = string.Empty;

    public required string Name { get; set; }

    /// <summary>bcrypt hash. Never mapped into an API response.</summary>
    public required string PasswordHash { get; set; }

    /// <summary>True while the user has a live SignalR connection.</summary>
    public bool Status { get; set; }

    public DateTime CreatedAt { get; init; }

    public DateTime UpdatedAt { get; set; }
}
