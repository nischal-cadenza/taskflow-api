using TaskFlow.Domain;

namespace TaskFlow.Application.Labels;

public sealed record LabelDto(
    Guid Id,
    Guid ProjectId,
    string Name,
    string? Color,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc)
{
    public static LabelDto From(Label label)
        => new(label.Id, label.ProjectId, label.Name, label.Color, label.CreatedAtUtc, label.UpdatedAtUtc);
}
