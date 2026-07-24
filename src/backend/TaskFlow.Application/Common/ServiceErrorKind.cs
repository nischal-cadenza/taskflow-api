namespace TaskFlow.Application.Common;

/// <summary>
/// The failure taxonomy services can express; the API layer maps each kind to
/// exactly one RFC 9457 response shape (contracts/rest-api.md).
/// </summary>
public enum ServiceErrorKind
{
    Validation,
    Unauthorized,
    Forbidden,
    NotFound,
    Conflict,
}
