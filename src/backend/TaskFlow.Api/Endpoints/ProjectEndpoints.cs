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
                    .ToOk())
            .Produces<PagedResult<ProjectDto>>();

        projects.MapPost("",
            async (CreateProjectRequest request, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.CreateAsync(principal.GetUserId(), request, cancellationToken))
                    .ToCreated(p => $"/api/v1/projects/{p.Id}"))
            .Produces<ProjectDto>(StatusCodes.Status201Created);

        projects.MapGet("/{projectId:guid}",
            async (Guid projectId, ClaimsPrincipal principal, ProjectService service, CancellationToken cancellationToken)
                => (await service.GetAsync(principal.GetUserId(), projectId, cancellationToken)).ToOk())
            .Produces<ProjectDto>();

        projects.MapPatch("/{projectId:guid}",
            async (Guid projectId, UpdateProjectRequest request, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.UpdateAsync(principal.GetUserId(), projectId, request, cancellationToken)).ToOk())
            // PATCH bodies use Optional<T> merge semantics; their field rules are
            // validated in the service (research R5), not by the built-in filter.
            .DisableValidation()
            .Produces<ProjectDto>();

        projects.MapDelete("/{projectId:guid}",
            async (Guid projectId, ClaimsPrincipal principal, ProjectService service, CancellationToken cancellationToken)
                => (await service.DeleteAsync(principal.GetUserId(), projectId, cancellationToken)).ToNoContent())
            .Produces(StatusCodes.Status204NoContent);

        projects.MapGet("/{projectId:guid}/members",
            async (Guid projectId, ClaimsPrincipal principal, ProjectService service, CancellationToken cancellationToken,
                    int page = 1, int pageSize = PagingParameters.DefaultPageSize)
                => (await service.ListMembersAsync(
                        principal.GetUserId(), projectId, new PagingParameters(page, pageSize), cancellationToken))
                    .ToOk())
            .Produces<PagedResult<MemberDto>>();

        projects.MapPost("/{projectId:guid}/members",
            async (Guid projectId, AddMemberRequest request, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.AddMemberAsync(principal.GetUserId(), projectId, request, cancellationToken))
                    .ToCreated(_ => $"/api/v1/projects/{projectId}/members"))
            .Produces<MemberDto>(StatusCodes.Status201Created);

        projects.MapDelete("/{projectId:guid}/members/{userId:guid}",
            async (Guid projectId, Guid userId, ClaimsPrincipal principal, ProjectService service,
                    CancellationToken cancellationToken)
                => (await service.RemoveMemberAsync(principal.GetUserId(), projectId, userId, cancellationToken))
                    .ToNoContent())
            .Produces(StatusCodes.Status204NoContent);
    }
}
