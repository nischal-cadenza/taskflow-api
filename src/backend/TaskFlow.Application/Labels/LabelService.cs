using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Common;
using TaskFlow.Application.Tasks;
using TaskFlow.Domain;

namespace TaskFlow.Application.Labels;

public sealed class LabelService(
    ITaskFlowDbContext db,
    ProjectAccessGuard guard,
    ActivityRecorder activityRecorder)
{
    private const string ConcealedProject = "Project not found.";
    private const string ConcealedTask = "Task not found.";

    public async Task<ServiceResult<LabelDto>> CreateAsync(
        Guid callerId, Guid projectId, CreateLabelRequest request, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult<LabelDto>.Failure(ServiceError.NotFound(ConcealedProject));
        }

        var name = request.Name.Trim();
        var normalized = name.ToLowerInvariant();
        var duplicate = await db.Labels
            .AnyAsync(l => l.ProjectId == projectId && l.NormalizedName == normalized, cancellationToken);
        if (duplicate)
        {
            return ServiceResult<LabelDto>.Failure(
                ServiceError.Conflict("A label with this name already exists in this project."));
        }

        var label = new Label
        {
            Id = Guid.CreateVersion7(),
            ProjectId = projectId,
            Name = name,
            NormalizedName = normalized,
            Color = request.Color,
        };
        db.Labels.Add(label);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<LabelDto>.Success(LabelDto.From(label));
    }

    public async Task<ServiceResult<PagedResult<LabelDto>>> ListAsync(
        Guid callerId, Guid projectId, PagingParameters paging, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult<PagedResult<LabelDto>>.Failure(ServiceError.NotFound(ConcealedProject));
        }

        var query = db.Labels.Where(l => l.ProjectId == projectId);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderBy(l => l.NormalizedName)
            .Skip(paging.Skip)
            .Take(paging.PageSize)
            .Select(l => LabelDto.From(l))
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<LabelDto>>.Success(
            new PagedResult<LabelDto>(items, paging.Page, paging.PageSize, totalCount));
    }

    public async Task<ServiceResult> DeleteAsync(
        Guid callerId, Guid labelId, CancellationToken cancellationToken)
    {
        var label = await db.Labels.FirstOrDefaultAsync(l => l.Id == labelId, cancellationToken);
        if (label is null)
        {
            return ServiceResult.Failure(ServiceError.NotFound("Label not found."));
        }

        var access = await guard.ForProjectAsync(callerId, label.ProjectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult.Failure(ServiceError.NotFound("Label not found."));
        }

        db.Labels.Remove(label);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Success();
    }

    public async Task<ServiceResult> AttachAsync(
        Guid callerId, Guid taskId, Guid labelId, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        if (found is null || !found.Access.CanView)
        {
            return ServiceResult.Failure(ServiceError.NotFound(ConcealedTask));
        }

        var label = await db.Labels.FirstOrDefaultAsync(l => l.Id == labelId, cancellationToken);
        if (label is null)
        {
            return ServiceResult.Failure(ServiceError.NotFound("Label not found."));
        }

        if (label.ProjectId != found.Task.ProjectId)
        {
            // Explaining the mismatch would confirm the label exists, so only
            // a caller who can already see its project gets that explanation;
            // to anyone else the label is simply not found (FR-009).
            var labelAccess = await guard.ForProjectAsync(callerId, label.ProjectId, cancellationToken);
            return labelAccess is not null && labelAccess.CanView
                ? ServiceResult.Failure(ServiceError.Validation(
                    "labelId", "The label belongs to a different project."))
                : ServiceResult.Failure(ServiceError.NotFound("Label not found."));
        }

        var alreadyAttached = await db.TaskLabels
            .AnyAsync(tl => tl.TaskId == taskId && tl.LabelId == labelId, cancellationToken);
        if (alreadyAttached)
        {
            return ServiceResult.Success();
        }

        db.TaskLabels.Add(new TaskLabel { TaskId = taskId, LabelId = labelId });
        activityRecorder.RecordLabelAdded(taskId, callerId, label.Name);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Success();
    }

    public async Task<ServiceResult> DetachAsync(
        Guid callerId, Guid taskId, Guid labelId, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        if (found is null || !found.Access.CanView)
        {
            return ServiceResult.Failure(ServiceError.NotFound(ConcealedTask));
        }

        var link = await db.TaskLabels
            .Include(tl => tl.Label)
            .FirstOrDefaultAsync(tl => tl.TaskId == taskId && tl.LabelId == labelId, cancellationToken);
        if (link is null)
        {
            return ServiceResult.Success();
        }

        db.TaskLabels.Remove(link);
        activityRecorder.RecordLabelRemoved(taskId, callerId, link.Label!.Name);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Success();
    }
}
