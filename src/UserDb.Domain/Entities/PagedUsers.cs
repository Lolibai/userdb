namespace UserDb.Domain.Entities;

/// <param name="Total">Total users, ignoring pagination.</param>
public sealed record PagedUsers(long Total, IReadOnlyList<User> Users);
