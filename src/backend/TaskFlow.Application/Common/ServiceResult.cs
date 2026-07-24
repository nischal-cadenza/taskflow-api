namespace TaskFlow.Application.Common;

/// <summary>
/// HTTP-free outcome of a use case: success, or a categorized error.
/// Deliberately hand-rolled (~50 lines) instead of a library (research R7).
/// </summary>
public class ServiceResult
{
    protected ServiceResult(ServiceError? error) => Error = error;

    public bool IsSuccess => Error is null;

    public ServiceError? Error { get; }

    public static ServiceResult Success() => new(null);

    public static ServiceResult Failure(ServiceError error) => new(error);
}
