using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using NSubstitute;
using UserDb.Api.Controllers;
using UserDb.Domain.Abstractions;

namespace UserDb.Tests.Api;

public sealed class HealthControllerTests
{
    private readonly IUserRepository _users = Substitute.For<IUserRepository>();

    [Fact]
    public async Task A_reachable_database_is_200_ok()
    {
        _users.PingAsync(Arg.Any<CancellationToken>()).Returns(true);

        var result = Assert.IsType<ObjectResult>(await new HealthController(_users).Get(default));

        Assert.Equal(StatusCodes.Status200OK, result.StatusCode);
        Assert.Contains("\"up\"", System.Text.Json.JsonSerializer.Serialize(result.Value));
    }

    [Fact]
    public async Task An_unreachable_database_is_503_not_200()
    {
        // The whole point: a process that is up but cannot reach its database
        // must not report healthy, or an orchestrator keeps routing to it.
        _users.PingAsync(Arg.Any<CancellationToken>()).Returns(false);

        var result = Assert.IsType<ObjectResult>(await new HealthController(_users).Get(default));

        Assert.Equal(StatusCodes.Status503ServiceUnavailable, result.StatusCode);
        Assert.Contains("\"down\"", System.Text.Json.JsonSerializer.Serialize(result.Value));
    }
}
