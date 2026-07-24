using System.Security.Claims;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Common;
using TaskFlow.Application.Projects;

namespace TaskFlow.Api.Endpoints;

public static class ProjectEndpoints
{
    public static void MapProjectEndpoints(this IEndpointRouteBuilder api)
    {
        var projects = api.MapGroup("/projects").RequireAuthorization().WithTags("Projects");

        projects.MapGet("",
            async (ClaimsPrincipal principal, ProjectService service, CancellationToken cancellationToken,
                    int page = 1, int pageSize = PagingParameters.DefaultPageSize)
                => (await service.ListAsync(principal.GetUserId(), new PagingParameters(page, pageSize), cancellationToken))
                    .ToOk());

        projects.MapPost("",
            async (CreateProjectRequest request, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.CreateAsync(principal.GetUserId(), request, cancellationToken))
                    .ToCreated(p => $"/api/v1/projects/{p.Id}"));

        projects.MapGet("/{projectId:guid}",
            async (Guid projectId, ClaimsPrincipal principal, ProjectService service, CancellationToken cancellationToken)
                => (await service.GetAsync(principal.GetUserId(), projectId, cancellationToken)).ToOk());

        projects.MapPatch("/{projectId:guid}",
            async (Guid projectId, UpdateProjectRequest request, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.UpdateAsync(principal.GetUserId(), projectId, request, cancellationToken)).ToOk())
            // PATCH bodies use Optional<T> merge semantics; their field rules are
            // validated in the service (research R5), not by the built-in filter.
            .DisableValidation();

        projects.MapDelete("/{projectId:guid}",
            async (Guid projectId, ClaimsPrincipal principal, ProjectService service, CancellationToken cancellationToken)
                => (await service.DeleteAsync(principal.GetUserId(), projectId, cancellationToken)).ToNoContent());

        projects.MapGet("/{projectId:guid}/members",
            async (Guid projectId, ClaimsPrincipal principal, ProjectService service, CancellationToken cancellationToken,
                    int page = 1, int pageSize = PagingParameters.DefaultPageSize)
                => (await service.ListMembersAsync(
                        principal.GetUserId(), projectId, new PagingParameters(page, pageSize), cancellationToken))
                    .ToOk());

        projects.MapPost("/{projectId:guid}/members",
            async (Guid projectId, AddMemberRequest request, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.AddMemberAsync(principal.GetUserId(), projectId, request, cancellationToken))
                    .ToCreated(_ => $"/api/v1/projects/{projectId}/members"));

        projects.MapDelete("/{projectId:guid}/members/{userId:guid}",
            async (Guid projectId, Guid userId, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.RemoveMemberAsync(principal.GetUserId(), projectId, userId, cancellationToken))
                    .ToNoContent());
    }
}
