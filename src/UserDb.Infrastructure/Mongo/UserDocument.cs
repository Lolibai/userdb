using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using UserDb.Domain.Entities;

namespace UserDb.Infrastructure.Mongo;

/// <summary>
/// The stored shape. Field names match the collection the Express/Mongoose
/// version wrote, so an existing database keeps working.
/// </summary>
public sealed class UserDocument
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string? Id { get; set; }

    [BsonElement("name")]
    public string Name { get; set; } = string.Empty;

    [BsonElement("password")]
    public string Password { get; set; } = string.Empty;

    [BsonElement("status")]
    [BsonDefaultValue(false)]
    public bool Status { get; set; }

    [BsonElement("createdAt")]
    [BsonIgnoreIfNull]
    public DateTime? CreatedAt { get; set; }

    [BsonElement("updatedAt")]
    [BsonIgnoreIfNull]
    public DateTime? UpdatedAt { get; set; }

    /// <summary>Mongoose wrote a version key; tolerated so old documents round-trip.</summary>
    [BsonElement("__v")]
    [BsonIgnoreIfNull]
    public int? Version { get; set; }

    public User ToDomain() => new()
    {
        Id = Id ?? string.Empty,
        Name = Name,
        PasswordHash = Password,
        Status = Status,
        CreatedAt = CreatedAt ?? default,
        UpdatedAt = UpdatedAt ?? default,
    };

    public static UserDocument FromDomain(User user) => new()
    {
        Id = string.IsNullOrEmpty(user.Id) ? null : user.Id,
        Name = user.Name,
        Password = user.PasswordHash,
        Status = user.Status,
        CreatedAt = user.CreatedAt == default ? DateTime.UtcNow : user.CreatedAt,
        UpdatedAt = DateTime.UtcNow,
    };
}
