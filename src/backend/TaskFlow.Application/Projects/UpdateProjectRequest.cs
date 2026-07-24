using TaskFlow.Application.Common;

namespace TaskFlow.Application.Projects;

/// <summary>
/// PATCH body with merge semantics: omitted properties stay untouched;
/// an explicit null clears Description. Validated in the service because
/// Optional fields carry their own presence flag.
/// </summary>
public sealed record UpdateProjectRequest
{
    public Optional<string> Name { get; init; }

    public Optional<string?> Description { get; init; }
}
