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
        PageSize = Math.Clamp(pageSize, 1, MaxPageSize);

        // The row offset is an int (EF's Skip), so an unbounded page silently
        // wraps it: page 67,108,865 at size 64 lands on offset 0 and serves
        // page one while the envelope still claims the page that was asked
        // for. Capping the page keeps the offset representable instead.
        Page = (int)Math.Clamp((long)page, 1, int.MaxValue / PageSize);
    }

    public int Page { get; }

    public int PageSize { get; }

    public int Skip => (Page - 1) * PageSize;
}
