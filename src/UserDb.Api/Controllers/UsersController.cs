using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using UserDb.Api.Contracts;
using UserDb.Domain.Services;

namespace UserDb.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/users")]
[Produces("application/json")]
[ProducesResponseType(StatusCodes.Status401Unauthorized)]
public sealed class UsersController(UserService users) : ControllerBase
{
    /// <summary>Lists users, paginated. <c>page</c> is 1-based.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(UserListResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<UserListResponse>> GetAll(
        [FromQuery] UserQueryRequest request,
        CancellationToken ct)
    {
        var page = await users.GetPageAsync(request.ToQuery(), ct);
        return new UserListResponse(page.Total, [.. page.Users.Select(UserResponse.From)]);
    }

    /// <summary>Fetches one user by id.</summary>
    [HttpGet("{id}")]
    [ProducesResponseType(typeof(UserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<UserResponse>> GetById(string id, CancellationToken ct) =>
        UserResponse.From(await users.GetByIdAsync(id, ct));

    /// <summary>
    /// Creates a user. Requires a token like every other write: self-signup let
    /// anyone on the network mint an account, and any account can call the
    /// unfiltered <c>DELETE /api/users</c>. The first account comes from
    /// <see cref="Setup.AdminSeeder"/> instead.
    /// </summary>
    [HttpPost]
    [ProducesResponseType(typeof(UserResponse), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<UserResponse>> Create(
        [FromBody] CreateUserRequest request,
        CancellationToken ct)
    {
        var created = await users.RegisterAsync(request.Name, request.Password, ct);
        var response = UserResponse.From(created);

        return CreatedAtAction(nameof(GetById), new { id = response.Id }, response);
    }

    /// <summary>Renames a user, keyed by id in the body.</summary>
    [HttpPut]
    [ProducesResponseType(typeof(UserResponse), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<ActionResult<UserResponse>> Update(
        [FromBody] UpdateUserRequest request,
        CancellationToken ct) =>
        UserResponse.From(await users.RenameAsync(request.Id, request.Name, ct));

    /// <summary>Deletes one user.</summary>
    [HttpDelete("{id}")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IActionResult> Delete(string id, CancellationToken ct)
    {
        await users.RemoveAsync(id, ct);
        return NoContent();
    }

    /// <summary>Deletes every user. Destructive and unfiltered; any valid token may call it.</summary>
    [HttpDelete]
    [ProducesResponseType(typeof(DeletedCountResponse), StatusCodes.Status200OK)]
    public async Task<ActionResult<DeletedCountResponse>> DeleteAll(CancellationToken ct) =>
        new DeletedCountResponse(await users.RemoveAllAsync(ct));
}
