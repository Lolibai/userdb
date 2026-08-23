using System.ComponentModel.DataAnnotations;
using UserDb.Domain.Entities;

namespace UserDb.Api.Contracts;

public sealed record UserQueryRequest
{
    /// <summary>Allow-list: the value reaches a Mongo sort document.</summary>
    public static readonly string[] Sortable = ["name", "status", "createdAt"];

    [RegularExpression("^(name|status|createdAt)$", ErrorMessage = "orderBy must be one of: name, status, createdAt")]
    public string OrderBy { get; init; } = "name";

    [RegularExpression("^(asc|desc)$", ErrorMessage = "order must be asc or desc")]
    public string Order { get; init; } = "asc";

    [Range(1, int.MaxValue)]
    public int Page { get; init; } = 1;

    [Range(1, 200)]
    public int PerPage { get; init; } = 10;

    public UserQuery ToQuery() => new(
        OrderBy,
        Order.Equals("desc", StringComparison.OrdinalIgnoreCase)
            ? SortDirection.Descending
            : SortDirection.Ascending,
        Page,
        PerPage);
}
