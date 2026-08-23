namespace UserDb.Infrastructure.Mongo;

public sealed class MongoOptions
{
    public const string SectionName = "Mongo";

    /// <summary>Connection string, from MONGO_URI.</summary>
    public string Uri { get; set; } = string.Empty;

    /// <summary>Database name, from MONGO_DB. Overrides the one in the URI.</summary>
    public string? Database { get; set; }

    public string Collection { get; set; } = "users";
}
