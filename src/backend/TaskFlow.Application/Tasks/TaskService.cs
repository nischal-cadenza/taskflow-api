using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Common;
using TaskFlow.Domain;

namespace TaskFlow.Application.Tasks;

public sealed class TaskService(
    ITaskFlowDbContext db,
    ProjectAccessGuard guard,
    ActivityRecorder activityRecorder,
    TimeProvider timeProvider)
{
    private const string ConcealedTask = "Task not found.";
    private const string ConcealedProject = "Project not found.";

    public async Task<ServiceResult<TaskDto>> CreateAsync(
        Guid callerId, Guid projectId, CreateTaskRequest request, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult<TaskDto>.Failure(ServiceError.NotFound(ConcealedProject));
        }

        var priority = TaskPriority.Medium;
        if (request.Priority is not null && !EnumDisplay.TryParsePriority(request.Priority, out priority))
        {
            return ServiceResult<TaskDto>.Failure(ServiceError.Validation(
                "priority", $"Priority must be one of: {string.Join(", ", EnumDisplay.AllowedPriorities)}."));
        }

        User? assignee = null;
        if (request.AssigneeId is { } assigneeId)
        {
            assignee = await ResolveMemberAsync(projectId, assigneeId, cancellationToken);
            if (assignee is null)
            {
                return ServiceResult<TaskDto>.Failure(ServiceError.Validation(
                    "assigneeId", "The assignee must be a member of this project."));
            }
        }

        List<Label> labels = [];
        if (request.LabelIds is { Count: > 0 })
        {
            var distinctIds = request.LabelIds.Distinct().ToList();
            labels = await db.Labels
                .Where(l => distinctIds.Contains(l.Id) && l.ProjectId == projectId)
                .ToListAsync(cancellationToken);
            if (labels.Count != distinctIds.Count)
            {
                return ServiceResult<TaskDto>.Failure(ServiceError.Validation(
                    "labelIds", "Every label must exist and belong to this project."));
            }
        }

        var task = new TaskItem
        {
            Id = Guid.CreateVersion7(),
            ProjectId = projectId,
            Title = request.Title.Trim(),
            Description = request.Description,
            Priority = priority,
            DueDate = request.DueDate,
            AssigneeId = assignee?.Id,
            Assignee = assignee,
        };
        db.Tasks.Add(task);

        // Creation is recorded before the labels it was born with, so the
        // history reads chronologically (FR-025).
        activityRecorder.RecordCreated(task.Id, callerId);
        foreach (var label in labels)
        {
            task.Labels.Add(new TaskLabel { TaskId = task.Id, LabelId = label.Id, Label = label });
            activityRecorder.RecordLabelAdded(task.Id, callerId, label.Name);
        }

        await db.SaveChangesAsync(cancellationToken);

        return ServiceResult<TaskDto>.Success(TaskDto.From(task, TodayUtc()));
    }

    public async Task<ServiceResult<TaskDto>> GetAsync(
        Guid callerId, Guid taskId, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        return found is null || !found.Access.CanView
            ? ServiceResult<TaskDto>.Failure(ServiceError.NotFound(ConcealedTask))
            : ServiceResult<TaskDto>.Success(TaskDto.From(found.Task, TodayUtc()));
    }

    public async Task<ServiceResult<TaskDto>> UpdateAsync(
        Guid callerId, Guid taskId, PatchTaskRequest request, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        if (found is null || !found.Access.CanView)
        {
            return ServiceResult<TaskDto>.Failure(ServiceError.NotFound(ConcealedTask));
        }

        var task = found.Task;
        var errors = new Dictionary<string, string[]>();

        var newStatus = task.Status;
        if (request.Status.IsSet
            && (request.Status.Value is null || !EnumDisplay.TryParseStatus(request.Status.Value, out newStatus)))
        {
            errors["status"] = [$"Status must be one of: {string.Join(", ", EnumDisplay.AllowedStatuses)}."];
        }

        var newPriority = task.Priority;
        if (request.Priority.IsSet
            && (request.Priority.Value is null || !EnumDisplay.TryParsePriority(request.Priority.Value, out newPriority)))
        {
            errors["priority"] = [$"Priority must be one of: {string.Join(", ", EnumDisplay.AllowedPriorities)}."];
        }

        if (request.Title.IsSet && string.IsNullOrWhiteSpace(request.Title.Value))
        {
            errors["title"] = ["Title cannot be empty."];
        }
        else if (request.Title.IsSet && request.Title.Value!.Trim().Length > 200)
        {
            errors["title"] = ["Title must be at most 200 characters."];
        }

        if (request.Description.IsSet && request.Description.Value?.Length > 4000)
        {
            errors["description"] = ["Description must be at most 4000 characters."];
        }

        User? newAssignee = null;
        if (request.AssigneeId.IsSet && request.AssigneeId.Value is { } newAssigneeId)
        {
            newAssignee = await ResolveMemberAsync(task.ProjectId, newAssigneeId, cancellationToken);
            if (newAssignee is null)
            {
                errors["assigneeId"] = ["The assignee must be a member of this project."];
            }
        }

        if (errors.Count > 0)
        {
            return ServiceResult<TaskDto>.Failure(ServiceError.Validation(errors));
        }

        ApplyTitle(task, request, callerId);
        ApplyDescription(task, request, callerId);
        ApplyStatus(task, newStatus, request, callerId);
        ApplyPriority(task, newPriority, request, callerId);
        ApplyDueDate(task, request, callerId);
        ApplyAssignee(task, newAssignee, request, callerId);

        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<TaskDto>.Success(TaskDto.From(task, TodayUtc()));
    }

    public async Task<ServiceResult> DeleteAsync(
        Guid callerId, Guid taskId, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        if (found is null || !found.Access.CanView)
        {
            return ServiceResult.Failure(ServiceError.NotFound(ConcealedTask));
        }

        db.Tasks.Remove(found.Task);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Success();
    }

    private void ApplyTitle(TaskItem task, PatchTaskRequest request, Guid callerId)
    {
        if (!request.Title.IsSet || request.Title.Value!.Trim() == task.Title)
        {
            return;
        }

        var newTitle = request.Title.Value!.Trim();
        activityRecorder.RecordFieldChanged(task.Id, callerId, ActivityField.Title, task.Title, newTitle);
        task.Title = newTitle;
    }

    private void ApplyDescription(TaskItem task, PatchTaskRequest request, Guid callerId)
    {
        if (!request.Description.IsSet || request.Description.Value == task.Description)
        {
            return;
        }

        activityRecorder.RecordFieldChanged(
            task.Id, callerId, ActivityField.Description, task.Description, request.Description.Value);
        task.Description = request.Description.Value;
    }

    private void ApplyStatus(TaskItem task, TaskItemStatus newStatus, PatchTaskRequest request, Guid callerId)
    {
        if (!request.Status.IsSet || newStatus == task.Status)
        {
            return;
        }

        activityRecorder.RecordFieldChanged(
            task.Id, callerId, ActivityField.Status, task.Status.ToDisplay(), newStatus.ToDisplay());
        task.Status = newStatus;
    }

    private void ApplyPriority(TaskItem task, TaskPriority newPriority, PatchTaskRequest request, Guid callerId)
    {
        if (!request.Priority.IsSet || newPriority == task.Priority)
        {
            return;
        }

        activityRecorder.RecordFieldChanged(
            task.Id, callerId, ActivityField.Priority, task.Priority.ToDisplay(), newPriority.ToDisplay());
        task.Priority = newPriority;
    }

    private void ApplyDueDate(TaskItem task, PatchTaskRequest request, Guid callerId)
    {
        if (!request.DueDate.IsSet || request.DueDate.Value == task.DueDate)
        {
            return;
        }

        activityRecorder.RecordFieldChanged(
            task.Id, callerId, ActivityField.DueDate,
            task.DueDate?.ToString("yyyy-MM-dd"), request.DueDate.Value?.ToString("yyyy-MM-dd"));
        task.DueDate = request.DueDate.Value;
    }

    private void ApplyAssignee(TaskItem task, User? newAssignee, PatchTaskRequest request, Guid callerId)
    {
        if (!request.AssigneeId.IsSet || request.AssigneeId.Value == task.AssigneeId)
        {
            return;
        }

        activityRecorder.RecordFieldChanged(
            task.Id, callerId, ActivityField.Assignee,
            task.Assignee?.DisplayName, newAssignee?.DisplayName);
        task.AssigneeId = newAssignee?.Id;
        task.Assignee = newAssignee;
    }

    private async Task<User?> ResolveMemberAsync(Guid projectId, Guid userId, CancellationToken cancellationToken)
    {
        var isMember = await db.ProjectMembers
            .AnyAsync(m => m.ProjectId == projectId && m.UserId == userId, cancellationToken);
        return isMember
            ? await db.Users.FirstOrDefaultAsync(u => u.Id == userId, cancellationToken)
            : null;
    }

    private DateOnly TodayUtc() => DateOnly.FromDateTime(timeProvider.GetUtcNow().UtcDateTime);
}
