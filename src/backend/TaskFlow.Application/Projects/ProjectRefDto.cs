using TaskFlow.Domain;

namespace TaskFlow.Application.Projects;

/// <summary>Minimal project reference carried by cross-project task views.</summary>
public sealed record ProjectRefDto(Guid Id, string Name)
{
    public static ProjectRefDto From(Project project) => new(project.Id, project.Name);
}
