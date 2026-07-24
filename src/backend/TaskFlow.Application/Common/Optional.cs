namespace TaskFlow.Application.Common;

/// <summary>
/// Distinguishes "property omitted" from "property explicitly null" in PATCH
/// bodies, enabling merge semantics: omitted → untouched, null → cleared
/// (contract conventions; spec per-field last-write-wins).
/// </summary>
public readonly struct Optional<T>
{
    private Optional(T? value)
    {
        IsSet = true;
        Value = value;
    }

    /// <summary>True when the property was present in the request body.</summary>
    public bool IsSet { get; }

    public T? Value { get; }

    public static Optional<T> Unset => default;

    public static Optional<T> From(T? value) => new(value);
}
