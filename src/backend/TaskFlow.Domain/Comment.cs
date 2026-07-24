namespace TaskFlow.Domain;

public class Comment : ITimestamped
{
    public Guid Id { get; set; }

    public Guid TaskId { get; set; }

    public TaskItem? Task { get; set; }

    public Guid AuthorId { get; set; }

    public User? Author { get; set; }

    public required string Body { get; set; }

    public bool IsEdited { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }
}
