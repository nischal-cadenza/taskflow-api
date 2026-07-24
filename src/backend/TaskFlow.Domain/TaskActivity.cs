namespace TaskFlow.Domain;

/// <summary>
/// One immutable audit entry for a task (FR-024). Old/new values hold
/// human-readable representations (display strings, assignee names).
/// </summary>
public class TaskActivity
{
    public Guid Id { get; set; }

    public Guid TaskId { get; set; }

    public TaskItem? Task { get; set; }

    public Guid ActorId { get; set; }

    public User? Actor { get; set; }

    public ActivityType Type { get; set; }

    public ActivityField? Field { get; set; }

    public string? OldValue { get; set; }

    public string? NewValue { get; set; }

    public DateTime OccurredAtUtc { get; set; }
}
