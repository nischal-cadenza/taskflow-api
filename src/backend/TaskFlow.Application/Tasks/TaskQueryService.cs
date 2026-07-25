using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Common;
using TaskFlow.Domain;

namespace TaskFlow.Application.Tasks;

public sealed class TaskQueryService(
    ITaskFlowDbContext db,
    ProjectAccessGuard guard,
    TimeProvider timeProvider)
{
    private static readonly string[] AllowedSortFields = ["createdAt", "dueDate", "priority", "title"];
    private static readonly string[] AllowedSortDirections = ["asc", "desc"];

    public async Task<ServiceResult<PagedResult<TaskDto>>> ListForProjectAsync(
        Guid callerId, Guid projectId, TaskQueryParameters parameters, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult<PagedResult<TaskDto>>.Failure(ServiceError.NotFound("Project not found."));
        }

        var parsed = Parse(parameters);
        if (parsed.Error is not null)
        {
            return ServiceResult<PagedResult<TaskDto>>.Failure(parsed.Error);
        }

        var today = TodayUtc();
        var query = ApplyFilters(db.Tasks.Where(t => t.ProjectId == projectId), parsed, today);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await ApplySort(query, parsed)
            .Include(t => t.Assignee)
            .Include(t => t.Labels)
            .ThenInclude(tl => tl.Label)
            .Skip(parsed.Paging.Skip)
            .Take(parsed.Paging.PageSize)
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<TaskDto>>.Success(new PagedResult<TaskDto>(
            [.. items.Select(t => TaskDto.From(t, today))],
            parsed.Paging.Page, parsed.Paging.PageSize, totalCount));
    }

    public async Task<ServiceResult<PagedResult<AssignedTaskDto>>> ListAssignedToMeAsync(
        Guid callerId, TaskQueryParameters parameters, CancellationToken cancellationToken)
    {
        var parsed = Parse(parameters);
        if (parsed.Error is not null)
        {
            return ServiceResult<PagedResult<AssignedTaskDto>>.Failure(parsed.Error);
        }

        var today = TodayUtc();

        // Assignees are always members of the task's project (FR-014, upheld by
        // FR-010 on removal), so this is inherently scoped to accessible projects.
        var query = ApplyFilters(db.Tasks.Where(t => t.AssigneeId == callerId), parsed, today);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await ApplySort(query, parsed)
            .Include(t => t.Assignee)
            .Include(t => t.Labels)
            .ThenInclude(tl => tl.Label)
            .Include(t => t.Project)
            .Skip(parsed.Paging.Skip)
            .Take(parsed.Paging.PageSize)
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<AssignedTaskDto>>.Success(new PagedResult<AssignedTaskDto>(
            [.. items.Select(t => AssignedTaskDto.From(t, today))],
            parsed.Paging.Page, parsed.Paging.PageSize, totalCount));
    }

    private sealed record ParsedQuery(
        ServiceError? Error,
        string? Search,
        TaskItemStatus? Status,
        TaskPriority? Priority,
        Guid? AssigneeId,
        Guid? LabelId,
        DateOnly? DueFrom,
        DateOnly? DueTo,
        bool? Overdue,
        string SortBy,
        bool Descending,
        PagingParameters Paging);

    private static ParsedQuery Parse(TaskQueryParameters parameters)
    {
        var errors = new Dictionary<string, string[]>();

        TaskItemStatus? status = null;
        if (parameters.Status is not null)
        {
            if (EnumDisplay.TryParseStatus(parameters.Status, out var parsedStatus))
            {
                status = parsedStatus;
            }
            else
            {
                errors["status"] = [$"Status must be one of: {string.Join(", ", EnumDisplay.AllowedStatuses)}."];
            }
        }

        TaskPriority? priority = null;
        if (parameters.Priority is not null)
        {
            if (EnumDisplay.TryParsePriority(parameters.Priority, out var parsedPriority))
            {
                priority = parsedPriority;
            }
            else
            {
                errors["priority"] = [$"Priority must be one of: {string.Join(", ", EnumDisplay.AllowedPriorities)}."];
            }
        }

        var sortBy = parameters.SortBy ?? "createdAt";
        if (!AllowedSortFields.Contains(sortBy))
        {
            errors["sortBy"] = [$"SortBy must be one of: {string.Join(", ", AllowedSortFields)}."];
        }

        var sortDir = parameters.SortDir ?? (parameters.SortBy is null ? "desc" : "asc");
        if (!AllowedSortDirections.Contains(sortDir))
        {
            errors["sortDir"] = [$"SortDir must be one of: {string.Join(", ", AllowedSortDirections)}."];
        }

        return new ParsedQuery(
            errors.Count > 0 ? ServiceError.Validation(errors) : null,
            string.IsNullOrWhiteSpace(parameters.Search) ? null : parameters.Search.Trim(),
            status,
            priority,
            parameters.AssigneeId,
            parameters.LabelId,
            parameters.DueFrom,
            parameters.DueTo,
            parameters.Overdue,
            sortBy,
            sortDir == "desc",
            new PagingParameters(parameters.Page, parameters.PageSize));
    }

    private static IQueryable<TaskItem> ApplyFilters(IQueryable<TaskItem> query, ParsedQuery parsed, DateOnly today)
    {
        if (parsed.Search is { } search)
        {
            // ToLower().Contains translates to LOWER(...) LIKE with escaping
            // handled by EF — case-insensitive without provider-specific APIs.
            var needle = search.ToLowerInvariant();
            query = query.Where(t =>
                t.Title.ToLower().Contains(needle)
                || (t.Description != null && t.Description.ToLower().Contains(needle)));
        }

        if (parsed.Status is { } status)
        {
            query = query.Where(t => t.Status == status);
        }

        if (parsed.Priority is { } priority)
        {
            query = query.Where(t => t.Priority == priority);
        }

        if (parsed.AssigneeId is { } assigneeId)
        {
            query = query.Where(t => t.AssigneeId == assigneeId);
        }

        if (parsed.LabelId is { } labelId)
        {
            query = query.Where(t => t.Labels.Any(tl => tl.LabelId == labelId));
        }

        if (parsed.DueFrom is { } dueFrom)
        {
            query = query.Where(t => t.DueDate != null && t.DueDate >= dueFrom);
        }

        if (parsed.DueTo is { } dueTo)
        {
            query = query.Where(t => t.DueDate != null && t.DueDate <= dueTo);
        }

        if (parsed.Overdue is { } overdue)
        {
            query = overdue
                ? query.Where(t => t.DueDate != null && t.DueDate < today && t.Status != TaskItemStatus.Done)
                : query.Where(t => t.DueDate == null || t.DueDate >= today || t.Status == TaskItemStatus.Done);
        }

        return query;
    }

    /// <summary>
    /// Every branch ends on Id. Without a unique final key the tied rows have
    /// no defined order, so PostgreSQL may order them differently per query
    /// and a paged read then repeats some tasks and never reaches others
    /// (FR-023). Guid v7 ids are monotonic, so this also keeps ties in
    /// creation order.
    /// </summary>
    private static IQueryable<TaskItem> ApplySort(IQueryable<TaskItem> query, ParsedQuery parsed)
        => parsed.SortBy switch
        {
            "dueDate" => parsed.Descending
                ? query.OrderBy(t => t.DueDate == null).ThenByDescending(t => t.DueDate)
                    .ThenByDescending(t => t.Id)
                : query.OrderBy(t => t.DueDate == null).ThenBy(t => t.DueDate)
                    .ThenBy(t => t.Id),
            // The rank conditional is inlined so EF can translate it to a SQL
            // CASE; PostgreSQL must sort Low < Medium < High < Critical, not
            // the alphabetical order of the stored text (FR-022).
            "priority" => parsed.Descending
                ? query.OrderByDescending(t =>
                        t.Priority == TaskPriority.Critical ? 3
                        : t.Priority == TaskPriority.High ? 2
                        : t.Priority == TaskPriority.Medium ? 1 : 0)
                    .ThenByDescending(t => t.CreatedAtUtc)
                    .ThenByDescending(t => t.Id)
                : query.OrderBy(t =>
                        t.Priority == TaskPriority.Critical ? 3
                        : t.Priority == TaskPriority.High ? 2
                        : t.Priority == TaskPriority.Medium ? 1 : 0)
                    .ThenBy(t => t.CreatedAtUtc)
                    .ThenBy(t => t.Id),
            "title" => parsed.Descending
                ? query.OrderByDescending(t => t.Title).ThenByDescending(t => t.Id)
                : query.OrderBy(t => t.Title).ThenBy(t => t.Id),
            _ => parsed.Descending
                ? query.OrderByDescending(t => t.CreatedAtUtc).ThenByDescending(t => t.Id)
                : query.OrderBy(t => t.CreatedAtUtc).ThenBy(t => t.Id),
        };

    private DateOnly TodayUtc() => DateOnly.FromDateTime(timeProvider.GetUtcNow().UtcDateTime);
}
