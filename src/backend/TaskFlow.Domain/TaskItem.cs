namespace TaskFlow.Domain;

// Named TaskItem (not Task) to avoid colliding with System.Threading.Tasks.Task.
public class TaskItem : ITimestamped
{
    public Guid Id { get; set; }

    public Guid ProjectId { get; set; }

    public Project? Project { get; set; }

    public required string Title { get; set; }

    public string? Description { get; set; }

    public TaskItemStatus Status { get; set; } = TaskItemStatus.ToDo;

    public TaskPriority Priority { get; set; } = TaskPriority.Medium;

    public DateOnly? DueDate { get; set; }

    /// <summary>Must reference a member of this task's project (FR-014).</summary>
    public Guid? AssigneeId { get; set; }

    public User? Assignee { get; set; }

    public List<TaskLabel> Labels { get; set; } = [];

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }
}
