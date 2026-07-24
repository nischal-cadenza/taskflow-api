using System.ComponentModel.DataAnnotations;

namespace TaskFlow.Application.Tasks;

/// <summary>
/// Status is not settable at creation: every task starts at "To Do" (FR-012).
/// Priority arrives as its display string and is validated in the service so
/// unknown values list the allowed set (Edge Cases).
/// </summary>
public sealed record CreateTaskRequest(
    [Required][StringLength(200, MinimumLength = 1)] string Title,
    [StringLength(4000)] string? Description,
    string? Priority,
    DateOnly? DueDate,
    Guid? AssigneeId,
    IReadOnlyList<Guid>? LabelIds);
