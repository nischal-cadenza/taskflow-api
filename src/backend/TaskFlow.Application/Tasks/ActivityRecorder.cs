using TaskFlow.Application.Abstractions;
using TaskFlow.Domain;

namespace TaskFlow.Application.Tasks;

/// <summary>
/// Adds task history rows to the current unit of work. Entries are persisted
/// by the caller's SaveChangesAsync, i.e. in the same transaction as the
/// change they describe (FR-024).
/// </summary>
public sealed class ActivityRecorder(ITaskFlowDbContext db, TimeProvider timeProvider)
{
    public void RecordCreated(Guid taskId, Guid actorId)
        => Add(taskId, actorId, ActivityType.Created, field: null, oldValue: null, newValue: null);

    public void RecordFieldChanged(Guid taskId, Guid actorId, ActivityField field, string? oldValue, string? newValue)
        => Add(taskId, actorId, ActivityType.FieldChanged, field, oldValue, newValue);

    public void RecordLabelAdded(Guid taskId, Guid actorId, string labelName)
        => Add(taskId, actorId, ActivityType.LabelAdded, field: null, oldValue: null, newValue: labelName);

    public void RecordLabelRemoved(Guid taskId, Guid actorId, string labelName)
        => Add(taskId, actorId, ActivityType.LabelRemoved, field: null, oldValue: labelName, newValue: null);

    private void Add(Guid taskId, Guid actorId, ActivityType type, ActivityField? field, string? oldValue, string? newValue)
        => db.TaskActivities.Add(new TaskActivity
        {
            Id = Guid.CreateVersion7(),
            TaskId = taskId,
            ActorId = actorId,
            Type = type,
            Field = field,
            OldValue = oldValue,
            NewValue = newValue,
            OccurredAtUtc = timeProvider.GetUtcNow().UtcDateTime,
        });
}
