using TaskFlow.Application.Users;
using TaskFlow.Domain;

namespace TaskFlow.Application.Projects;

public sealed record ProjectDto(
    Guid Id,
    string Name,
    string? Description,
    UserSummaryDto Owner,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc)
{
    /// <summary>Requires <see cref="Project.Owner"/> to be loaded.</summary>
    public static ProjectDto From(Project project)
        => new(project.Id, project.Name, project.Description,
            UserSummaryDto.From(project.Owner!), project.CreatedAtUtc, project.UpdatedAtUtc);
}
