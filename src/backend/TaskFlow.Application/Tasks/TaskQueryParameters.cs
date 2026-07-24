namespace TaskFlow.Application.Tasks;

/// <summary>
/// Query-string filters for task lists (FR-020/021/022/023). Status, priority,
/// sortBy, and sortDir arrive as strings and are validated in the service so
/// unknown values answer 400 listing the allowed set (Edge Cases).
/// </summary>
public sealed record TaskQueryParameters(
    string? Search,
    string? Status,
    string? Priority,
    Guid? AssigneeId,
    Guid? LabelId,
    DateOnly? DueFrom,
    DateOnly? DueTo,
    bool? Overdue,
    string? SortBy,
    string? SortDir,
    int Page = 1,
    int PageSize = Common.PagingParameters.DefaultPageSize);
