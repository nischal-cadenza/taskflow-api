namespace TaskFlow.Application.Common;

public sealed class ServiceResult<T> : ServiceResult
{
    private readonly T? _value;

    private ServiceResult(T value)
        : base(null) => _value = value;

    private ServiceResult(ServiceError error)
        : base(error)
    {
    }

    /// <summary>The successful value; throws if accessed on a failure.</summary>
    public T Value => IsSuccess
        ? _value!
        : throw new InvalidOperationException("Cannot read Value of a failed ServiceResult.");

    public static ServiceResult<T> Success(T value) => new(value);

    public static new ServiceResult<T> Failure(ServiceError error) => new(error);
}
