using UserDb.Domain.Entities;
using UserDb.Domain.Exceptions;

namespace UserDb.Tests.Domain;

public sealed class EntityTests
{
    [Theory]
    [InlineData(1, 10, 0)]
    [InlineData(2, 10, 10)]
    [InlineData(3, 25, 50)]
    public void UserQuery_Skip_treats_page_as_one_based(int page, int perPage, int expected)
    {
        var query = new UserQuery("name", SortDirection.Ascending, page, perPage);

        Assert.Equal(expected, query.Skip);
    }

    [Fact]
    public void Domain_exceptions_carry_a_readable_message()
    {
        Assert.Equal("User abc does not exist", new UserNotFoundException("abc").Message);
        Assert.Equal("User \"ada\" already exists", new DuplicateUserNameException("ada").Message);
        Assert.Equal("Invalid name or password", new InvalidCredentialsException().Message);
    }

    [Fact]
    public void PagedUsers_carries_the_total_alongside_the_page()
    {
        var page = new PagedUsers(42, [new User { Name = "ada", PasswordHash = "h" }]);

        Assert.Equal(42, page.Total);
        Assert.Single(page.Users);
    }
}
