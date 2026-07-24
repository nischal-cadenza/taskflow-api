namespace TaskFlow.Domain;

public class Label : ITimestamped
{
    public Guid Id { get; set; }

    public Guid ProjectId { get; set; }

    public Project? Project { get; set; }

    public required string Name { get; set; }

    /// <summary>Lowercase form of Name; unique per project (case-insensitive rule).</summary>
    public required string NormalizedName { get; set; }

    /// <summary>Optional #RRGGBB color.</summary>
    public string? Color { get; set; }

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }
}
