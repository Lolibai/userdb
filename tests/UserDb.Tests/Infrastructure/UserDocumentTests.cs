using UserDb.Domain.Entities;
using UserDb.Infrastructure.Mongo;

namespace UserDb.Tests.Infrastructure;

public sealed class UserDocumentTests
{
    [Fact]
    public void ToDomain_maps_the_stored_field_names()
    {
        var document = new UserDocument
        {
            Id = "6a8a50348d27e4df080773b8",
            Name = "ada",
            Password = "$2b$10$hash",
            Status = true,
            CreatedAt = new DateTime(2026, 1, 1),
            UpdatedAt = new DateTime(2026, 1, 2),
            Version = 0,
        };

        var user = document.ToDomain();

        Assert.Equal(document.Id, user.Id);
        Assert.Equal("ada", user.Name);
        Assert.Equal("$2b$10$hash", user.PasswordHash);
        Assert.True(user.Status);
    }

    [Fact]
    public void ToDomain_tolerates_a_document_written_by_Mongoose()
    {
        // The Express version wrote no timestamps, and the id is unset before
        // an insert.
        var user = new UserDocument { Name = "ada", Password = "h" }.ToDomain();

        Assert.Equal(string.Empty, user.Id);
        Assert.Equal(default, user.CreatedAt);
        Assert.Equal(default, user.UpdatedAt);
    }

    [Fact]
    public void FromDomain_stamps_timestamps_on_a_new_user()
    {
        var before = DateTime.UtcNow;

        var document = UserDocument.FromDomain(new User { Name = "ada", PasswordHash = "h" });

        Assert.Null(document.Id);
        Assert.True(document.CreatedAt >= before);
        Assert.True(document.UpdatedAt >= before);
    }

    [Fact]
    public void FromDomain_keeps_an_existing_id_and_creation_time()
    {
        var created = new DateTime(2026, 1, 1, 0, 0, 0, DateTimeKind.Utc);

        var document = UserDocument.FromDomain(new User
        {
            Id = "6a8a50348d27e4df080773b8",
            Name = "ada",
            PasswordHash = "h",
            CreatedAt = created,
        });

        Assert.Equal("6a8a50348d27e4df080773b8", document.Id);
        Assert.Equal(created, document.CreatedAt);
    }
}
