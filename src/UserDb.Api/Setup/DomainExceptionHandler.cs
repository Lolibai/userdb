using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using UserDb.Domain.Exceptions;

namespace UserDb.Api.Setup;

/// <summary>
/// Maps domain failures onto status codes in one place, so controllers stay
/// free of try/catch and every error body is a ProblemDetails.
/// </summary>
public sealed class DomainExceptionHandler(IProblemDetailsService problemDetails)
    : IExceptionHandler
{
    public static (int Status, string Title)? Map(Exception exception) => exception switch
    {
        UserNotFoundException => (StatusCodes.Status404NotFound, "Not Found"),
        DuplicateUserNameException => (StatusCodes.Status409Conflict, "Conflict"),
        InvalidCredentialsException => (StatusCodes.Status401Unauthorized, "Unauthorized"),
        _ => null,
    };

    public async ValueTask<bool> TryHandleAsync(
        HttpContext context,
        Exception exception,
        CancellationToken ct)
    {
        if (Map(exception) is not var (status, title))
        {
            // Not ours: let the default handler turn it into a 500.
            return false;
        }

        context.Response.StatusCode = status;

        return await problemDetails.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = context,
            Exception = exception,
            ProblemDetails = new ProblemDetails
            {
                Status = status,
                Title = title,
                Detail = exception.Message,
            },
        });
    }
}
