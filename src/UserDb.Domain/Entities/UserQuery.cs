namespace UserDb.Domain.Entities;

public enum SortDirection
{
    Ascending,
    Descending,
}

/// <summary>
/// A validated page request. <paramref name="OrderBy"/> reaches a Mongo sort
/// document, so the API layer restricts it to an allow-list before we see it.
/// </summary>
public sealed record UserQuery(
    string OrderBy,
    SortDirection Order,
    int Page,
    int PerPage)
{
    /// <summary>Documents to skip. <c>Page</c> is 1-based.</summary>
    public int Skip => (Page - 1) * PerPage;
}
