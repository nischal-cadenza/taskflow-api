namespace TaskFlow.Application.Common;

/// <summary>
/// Normalized paging inputs: page floors at 1; pageSize floors at 1 and is
/// capped at 100 (FR-023, contract conventions).
/// </summary>
public readonly record struct PagingParameters
{
    public const int DefaultPageSize = 20;
    public const int MaxPageSize = 100;

    public PagingParameters(int page, int pageSize)
    {
        Page = Math.Max(1, page);
        PageSize = Math.Clamp(pageSize, 1, MaxPageSize);
    }

    public int Page { get; }

    public int PageSize { get; }

    public int Skip => (Page - 1) * PageSize;
}
