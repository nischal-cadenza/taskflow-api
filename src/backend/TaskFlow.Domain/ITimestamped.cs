namespace TaskFlow.Domain;

/// <summary>
/// Implemented by entities whose creation/modification timestamps are
/// stamped automatically at save time (FR-026).
/// </summary>
public interface ITimestamped
{
    DateTime CreatedAtUtc { get; set; }

    DateTime UpdatedAtUtc { get; set; }
}
