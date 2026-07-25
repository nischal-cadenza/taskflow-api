using System.Data.Common;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;

namespace TaskFlow.Api.Infrastructure;

/// <summary>
/// Converts unhandled exceptions into RFC 9457 responses without leaking any
/// internal detail (constitution VI, research R6). The full exception goes to
/// the structured log only.
/// </summary>
public sealed class GlobalExceptionHandler(
    ILogger<GlobalExceptionHandler> logger,
    IProblemDetailsService problemDetailsService) : IExceptionHandler
{
    /// <summary>SQLSTATE unique_violation.</summary>
    private const string UniqueViolation = "23505";


    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        // A body or bound parameter the platform cannot read is the caller's
        // mistake. ASP.NET surfaces it as BadHttpRequestException carrying the
        // status it deserves (400, 413, …); answering 500 would both mislead
        // the client and log routine client garbage as a server fault.
        if (exception is BadHttpRequestException badRequest)
        {
            logger.LogInformation("Unreadable request for {Method} {Path}",
                httpContext.Request.Method, httpContext.Request.Path);

            return await WriteAsync(httpContext, badRequest.StatusCode, "The request could not be read.");
        }

        // Every "already exists" rule is read-then-write, so two concurrent
        // callers can both pass the check and the unique index decides the
        // loser. That is the same conflict the sequential path answers 409 for,
        // not a server fault.
        if (exception is DbUpdateException { InnerException: DbException { SqlState: UniqueViolation } })
        {
            logger.LogInformation("Conflicting concurrent write for {Method} {Path}",
                httpContext.Request.Method, httpContext.Request.Path);

            return await WriteAsync(
                httpContext, StatusCodes.Status409Conflict, "That change conflicts with an existing record.");
        }

        logger.LogError(exception, "Unhandled exception handling {Method} {Path}",
            httpContext.Request.Method, httpContext.Request.Path);

        return await WriteAsync(
            httpContext, StatusCodes.Status500InternalServerError, "An unexpected error occurred.");
    }

    private ValueTask<bool> WriteAsync(HttpContext httpContext, int statusCode, string title)
    {
        httpContext.Response.StatusCode = statusCode;
        return problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = new() { Status = statusCode, Title = title },
        });
    }
}
