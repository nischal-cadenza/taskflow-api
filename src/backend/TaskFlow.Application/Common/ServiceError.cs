namespace TaskFlow.Application.Common;

public sealed class ServiceError
{
    private ServiceError(ServiceErrorKind kind, string message, IReadOnlyDictionary<string, string[]>? fieldErrors = null)
    {
        Kind = kind;
        Message = message;
        FieldErrors = fieldErrors;
    }

    public ServiceErrorKind Kind { get; }

    public string Message { get; }

    /// <summary>Field-level messages; populated for Validation errors (FR-027).</summary>
    public IReadOnlyDictionary<string, string[]>? FieldErrors { get; }

    public static ServiceError Validation(string field, string message)
        => new(ServiceErrorKind.Validation, "One or more validation errors occurred.",
            new Dictionary<string, string[]> { [field] = [message] });

    public static ServiceError Validation(IReadOnlyDictionary<string, string[]> fieldErrors)
        => new(ServiceErrorKind.Validation, "One or more validation errors occurred.", fieldErrors);

    public static ServiceError Unauthorized(string message) => new(ServiceErrorKind.Unauthorized, message);

    public static ServiceError Forbidden(string message) => new(ServiceErrorKind.Forbidden, message);

    public static ServiceError NotFound(string message) => new(ServiceErrorKind.NotFound, message);

    public static ServiceError Conflict(string message) => new(ServiceErrorKind.Conflict, message);
}
