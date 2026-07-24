using TaskFlow.Application.Labels;
using TaskFlow.Application.Projects;
using TaskFlow.Application.Users;
using TaskFlow.Domain;

namespace TaskFlow.Application.Tasks;

/// <summary>
/// An "assigned to me" item: the task shape plus its project reference
/// (contract — the cross-project view must say where each task lives).
/// </summary>
public sealed record AssignedTaskDto(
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
    ProjectRefDto Project,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc)
{
    /// <summary>Requires Assignee, Labels (with Label), and Project loaded.</summary>
    public static AssignedTaskDto From(TaskItem task, DateOnly todayUtc)
    {
        var dto = TaskDto.From(task, todayUtc);
        return new(dto.Id, dto.ProjectId, dto.Title, dto.Description, dto.Status, dto.Priority,
            dto.DueDate, dto.IsOverdue, dto.Assignee, dto.Labels,
            ProjectRefDto.From(task.Project!), dto.CreatedAtUtc, dto.UpdatedAtUtc);
    }
}
