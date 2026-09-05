using MongoDB.Bson;
using MongoDB.Driver;
using UserDb.Domain.Abstractions;
using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;
using SortDirection = UserDb.Domain.Entities.SortDirection;

namespace UserDb.Infrastructure.Mongo;

public sealed class MongoUserRepository(IMongoCollection<UserDocument> collection) : IUserRepository
{
    /// <summary>Mongo's error code for a unique-index violation.</summary>
    private const int DuplicateKey = 11000;

    /// <summary>Domain property names to their stored field names.</summary>
    private static readonly IReadOnlyDictionary<string, string> SortFields =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["name"] = "name",
            ["status"] = "status",
            ["createdAt"] = "createdAt",
        };

    public async Task<PagedUsers> GetPageAsync(UserQuery query, CancellationToken ct = default)
    {
        var field = SortFields.TryGetValue(query.OrderBy, out var mapped) ? mapped : "name";
        var sort = query.Order == SortDirection.Ascending
            ? Builders<UserDocument>.Sort.Ascending(field)
            : Builders<UserDocument>.Sort.Descending(field);

        var total = await collection.CountDocumentsAsync(FilterDefinition<UserDocument>.Empty, cancellationToken: ct);

        var documents = await collection
            .Find(FilterDefinition<UserDocument>.Empty)
            .Sort(sort)
            .Skip(query.Skip)
            .Limit(query.PerPage)
            .ToListAsync(ct);

        return new PagedUsers(total, [.. documents.Select(d => d.ToDomain())]);
    }

    public async Task<User?> FindByIdAsync(string id, CancellationToken ct = default)
    {
        // A non-ObjectId string is a miss, not a driver-level crash.
        if (!ObjectId.TryParse(id, out _))
        {
            return null;
        }

        var document = await collection.Find(d => d.Id == id).FirstOrDefaultAsync(ct);
        return document?.ToDomain();
    }

    public async Task<bool> PingAsync(CancellationToken ct = default)
    {
        try
        {
            // A command against the collection's own database, so it also
            // proves the credential still authenticates there — not just that
            // a mongod is reachable on the port.
            await collection.Database.RunCommandAsync<BsonDocument>(
                new BsonDocument("ping", 1), cancellationToken: ct);
            return true;
        }
        // MongoException covers auth and command failures. Server *selection*
        // failure — the unreachable case this check exists for — surfaces as
        // System.TimeoutException instead, so catching only MongoException let
        // the probe throw a 500 rather than report the database down.
        catch (Exception e) when (e is MongoException or TimeoutException)
        {
            return false;
        }
    }

    public async Task<User?> FindByNameAsync(string name, CancellationToken ct = default)
    {
        var document = await collection.Find(d => d.Name == name).FirstOrDefaultAsync(ct);
        return document?.ToDomain();
    }

    public async Task<User> AddAsync(User user, CancellationToken ct = default)
    {
        var document = UserDocument.FromDomain(user);

        try
        {
            await collection.InsertOneAsync(document, cancellationToken: ct);
        }
        catch (MongoWriteException e) when (e.WriteError?.Code == DuplicateKey)
        {
            throw new DuplicateUserNameException(user.Name);
        }

        return document.ToDomain();
    }

    public async Task<User?> UpdateNameAsync(string id, string name, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
        {
            return null;
        }

        var update = Builders<UserDocument>.Update
            .Set(d => d.Name, name)
            .Set(d => d.UpdatedAt, DateTime.UtcNow);

        try
        {
            var document = await collection.FindOneAndUpdateAsync<UserDocument>(
                d => d.Id == id,
                update,
                new FindOneAndUpdateOptions<UserDocument> { ReturnDocument = ReturnDocument.After },
                ct);

            return document?.ToDomain();
        }
        catch (MongoCommandException e) when (e.Code == DuplicateKey)
        {
            throw new DuplicateUserNameException(name);
        }
    }

    public async Task<bool> DeleteAsync(string id, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
        {
            return false;
        }

        var result = await collection.DeleteOneAsync(d => d.Id == id, ct);
        return result.DeletedCount > 0;
    }

    public async Task<long> DeleteAllAsync(CancellationToken ct = default)
    {
        var result = await collection.DeleteManyAsync(FilterDefinition<UserDocument>.Empty, ct);
        return result.DeletedCount;
    }

    public async Task SetStatusAsync(string id, bool status, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
        {
            return;
        }

        // UpdateOne, not FindOneAndUpdate: a socket can close after the account
        // was deleted, and that must not fault the disconnect handler.
        await collection.UpdateOneAsync(
            d => d.Id == id,
            Builders<UserDocument>.Update.Set(d => d.Status, status),
            cancellationToken: ct);
    }
}
