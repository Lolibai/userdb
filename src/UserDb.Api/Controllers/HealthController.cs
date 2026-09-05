using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UserDb.Domain.Abstractions;

namespace UserDb.Api.Controllers;

/// <summary>
/// Container health. Anonymous on purpose: a probe that needs a credential is a
/// probe that fails for the wrong reason the day the credential rotates.
/// </summary>
[ApiController]
[AllowAnonymous]
[Route("api/health")]
[Produces("application/json")]
public sealed class HealthController(IUserRepository users) : ControllerBase
{
    /// <summary>200 while the database answers, 503 when it does not.</summary>
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status503ServiceUnavailable)]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        var up = await users.PingAsync(ct);
        return StatusCode(
            up ? StatusCodes.Status200OK : StatusCodes.Status503ServiceUnavailable,
            new { status = up ? "ok" : "degraded", database = up ? "up" : "down" });
    }
}
