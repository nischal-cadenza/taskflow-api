using TaskFlow.Application.Common;

namespace TaskFlow.Application.Tasks;

/// <summary>
/// PATCH body with merge semantics (spec per-field last-write-wins): omitted
/// properties stay untouched; explicit null clears Description, DueDate, and
/// AssigneeId. Title, Status, and Priority cannot be cleared.
/// </summary>
public sealed record PatchTaskRequest
{
    public Optional<string> Title { get; init; }

    public Optional<string?> Description { get; init; }

    public Optional<string> Status { get; init; }

    public Optional<string> Priority { get; init; }

    public Optional<DateOnly?> DueDate { get; init; }

    public Optional<Guid?> AssigneeId { get; init; }
}
