using TaskFlow.Application.Labels;
using TaskFlow.Application.Users;
using TaskFlow.Domain;

namespace TaskFlow.Application.Tasks;

public sealed record TaskDto(
    Guid Id,
    Guid ProjectId,
    string Title,
    string? Description,
    TaskItemStatus Status,
    TaskPriority Priority,
    DateOnly? DueDate,
    bool IsOverdue,
    UserSummaryDto? Assignee,
    IReadOnlyList<LabelDto> Labels,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc)
{
    /// <summary>Requires Assignee and Labels (with Label) to be loaded.</summary>
    public static TaskDto From(TaskItem task, DateOnly todayUtc)
        => new(
            task.Id,
            task.ProjectId,
            task.Title,
            task.Description,
            task.Status,
            task.Priority,
            task.DueDate,
            IsOverdue: task.DueDate is { } due && due < todayUtc && task.Status != TaskItemStatus.Done,
            task.Assignee is null ? null : UserSummaryDto.From(task.Assignee),
            [.. task.Labels.Select(tl => LabelDto.From(tl.Label!)).OrderBy(l => l.Name)],
            task.CreatedAtUtc,
            task.UpdatedAtUtc);
}
