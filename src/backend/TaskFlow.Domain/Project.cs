namespace TaskFlow.Domain;

public class Project : ITimestamped
{
    public Guid Id { get; set; }

    public required string Name { get; set; }

    public string? Description { get; set; }

    /// <summary>The creator; permanent for the project's lifetime.</summary>
    public Guid OwnerId { get; set; }

    public User? Owner { get; set; }

    public List<ProjectMember> Members { get; set; } = [];

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }
}
