using System.Security.Claims;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Tasks;

namespace TaskFlow.Api.Endpoints;

public static class TaskEndpoints
{
    public static void MapTaskEndpoints(this IEndpointRouteBuilder api)
    {
        var projectTasks = api.MapGroup("/projects/{projectId:guid}/tasks")
            .RequireAuthorization()
            .WithTags("Tasks");

        projectTasks.MapGet("",
            async (Guid projectId, [AsParameters] TaskQueryParameters query, ClaimsPrincipal principal,
                    TaskQueryService service, CancellationToken cancellationToken)
                => (await service.ListForProjectAsync(principal.GetUserId(), projectId, query, cancellationToken))
                    .ToOk());

        projectTasks.MapPost("",
            async (Guid projectId, CreateTaskRequest request, ClaimsPrincipal principal, TaskService service,
                    CancellationToken cancellationToken)
                => (await service.CreateAsync(principal.GetUserId(), projectId, request, cancellationToken))
                    .ToCreated(t => $"/api/v1/tasks/{t.Id}"));

        var tasks = api.MapGroup("/tasks").RequireAuthorization().WithTags("Tasks");

        tasks.MapGet("/assigned-to-me",
            async ([AsParameters] TaskQueryParameters query, ClaimsPrincipal principal,
                    TaskQueryService service, CancellationToken cancellationToken)
                => (await service.ListAssignedToMeAsync(principal.GetUserId(), query, cancellationToken)).ToOk());

        tasks.MapGet("/{taskId:guid}",
            async (Guid taskId, ClaimsPrincipal principal, TaskService service, CancellationToken cancellationToken)
                => (await service.GetAsync(principal.GetUserId(), taskId, cancellationToken)).ToOk());

        tasks.MapPatch("/{taskId:guid}",
            async (Guid taskId, PatchTaskRequest request, ClaimsPrincipal principal, TaskService service,
                    CancellationToken cancellationToken)
                => (await service.UpdateAsync(principal.GetUserId(), taskId, request, cancellationToken)).ToOk())
            // PATCH bodies use Optional<T> merge semantics; their field rules are
            // validated in the service (research R5), not by the built-in filter.
            .DisableValidation();

        tasks.MapDelete("/{taskId:guid}",
            async (Guid taskId, ClaimsPrincipal principal, TaskService service, CancellationToken cancellationToken)
                => (await service.DeleteAsync(principal.GetUserId(), taskId, cancellationToken)).ToNoContent());
    }
}
