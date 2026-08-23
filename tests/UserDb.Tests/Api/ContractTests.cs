using UserDb.Api.Contracts;
using UserDb.Domain.Entities;

namespace UserDb.Tests.Api;

public sealed class ContractTests
{
    [Fact]
    public void UserResponse_has_no_member_for_the_password_hash()
    {
        var user = new User
        {
            Id = "abc",
            Name = "ada",
            PasswordHash = "$2b$10$hash",
            Status = true,
            CreatedAt = new DateTime(2026, 1, 1),
            UpdatedAt = new DateTime(2026, 1, 2),
        };

        var response = UserResponse.From(user);

        Assert.Equal("abc", response.Id);
        Assert.Equal("ada", response.Name);
        Assert.True(response.Status);
        Assert.DoesNotContain(
            typeof(UserResponse).GetProperties(),
            p => p.Name.Contains("password", StringComparison.OrdinalIgnoreCase));
    }

    [Theory]
    [InlineData("asc", SortDirection.Ascending)]
    [InlineData("desc", SortDirection.Descending)]
    [InlineData("DESC", SortDirection.Descending)]
    [InlineData("anything-else", SortDirection.Ascending)]
    public void UserQueryRequest_maps_the_sort_direction(string order, SortDirection expected)
    {
        var query = new UserQueryRequest { Order = order }.ToQuery();

        Assert.Equal(expected, query.Order);
    }

    [Fact]
    public void UserQueryRequest_defaults_to_the_first_page_sorted_by_name()
    {
        var query = new UserQueryRequest().ToQuery();

        Assert.Equal("name", query.OrderBy);
        Assert.Equal(SortDirection.Ascending, query.Order);
        Assert.Equal(1, query.Page);
        Assert.Equal(10, query.PerPage);
        Assert.Equal(0, query.Skip);
    }

    [Fact]
    public void Sortable_lists_exactly_the_columns_the_regex_allows()
    {
        // The value reaches a Mongo sort document, so the two must not drift.
        Assert.Equal(["name", "status", "createdAt"], UserQueryRequest.Sortable);
    }
}
