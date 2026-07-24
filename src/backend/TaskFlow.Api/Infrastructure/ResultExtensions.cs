using TaskFlow.Application.Common;

namespace TaskFlow.Api.Infrastructure;

/// <summary>
/// The single place where ServiceResult failures become RFC 9457 responses
/// (contract status taxonomy). Endpoints stay one-liners.
/// </summary>
public static class ResultExtensions
{
    public static IResult ToOk<T>(this ServiceResult<T> result)
        => result.IsSuccess ? TypedResults.Ok(result.Value) : ToProblem(result.Error!);

    public static IResult ToCreated<T>(this ServiceResult<T> result, Func<T, string> location)
        => result.IsSuccess
            ? TypedResults.Created(location(result.Value), result.Value)
            : ToProblem(result.Error!);

    public static IResult ToNoContent(this ServiceResult result)
        => result.IsSuccess ? TypedResults.NoContent() : ToProblem(result.Error!);

    public static IResult ToProblem(this ServiceError error) => error.Kind switch
    {
        ServiceErrorKind.Validation => TypedResults.ValidationProblem(
            error.FieldErrors ?? new Dictionary<string, string[]>(),
            title: "Validation failed"),
        ServiceErrorKind.Unauthorized => TypedResults.Problem(
            title: "Unauthorized", detail: error.Message, statusCode: StatusCodes.Status401Unauthorized),
        ServiceErrorKind.Forbidden => TypedResults.Problem(
            title: "Forbidden", detail: error.Message, statusCode: StatusCodes.Status403Forbidden),
        ServiceErrorKind.NotFound => TypedResults.Problem(
            title: "Not found", detail: error.Message, statusCode: StatusCodes.Status404NotFound),
        ServiceErrorKind.Conflict => TypedResults.Problem(
            title: "Conflict", detail: error.Message, statusCode: StatusCodes.Status409Conflict),
        _ => TypedResults.Problem(statusCode: StatusCodes.Status500InternalServerError),
    };
}
