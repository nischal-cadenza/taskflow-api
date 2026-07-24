using TaskFlow.Application.Users;
using TaskFlow.Domain;

namespace TaskFlow.Application.Activity;

public sealed record ActivityDto(
    Guid Id,
    Guid TaskId,
    UserSummaryDto Actor,
    ActivityType Type,
    ActivityField? Field,
    string? OldValue,
    string? NewValue,
    DateTime OccurredAtUtc)
{
    /// <summary>Requires <see cref="TaskActivity.Actor"/> to be loaded.</summary>
    public static ActivityDto From(TaskActivity activity)
        => new(activity.Id, activity.TaskId, UserSummaryDto.From(activity.Actor!),
            activity.Type, activity.Field, activity.OldValue, activity.NewValue, activity.OccurredAtUtc);
}
