using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Common;

namespace TaskFlow.Application.Activity;

public sealed class ActivityService(ITaskFlowDbContext db, ProjectAccessGuard guard)
{
    public async Task<ServiceResult<PagedResult<ActivityDto>>> ListForTaskAsync(
        Guid callerId, Guid taskId, PagingParameters paging, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        if (found is null || !found.Access.CanView)
        {
            return ServiceResult<PagedResult<ActivityDto>>.Failure(ServiceError.NotFound("Task not found."));
        }

        var query = db.TaskActivities.Where(a => a.TaskId == taskId);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .Include(a => a.Actor)
            .OrderBy(a => a.OccurredAtUtc)
            .ThenBy(a => a.Id)
            .Skip(paging.Skip)
            .Take(paging.PageSize)
            .Select(a => ActivityDto.From(a))
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<ActivityDto>>.Success(
            new PagedResult<ActivityDto>(items, paging.Page, paging.PageSize, totalCount));
    }
}
