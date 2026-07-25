using System.Security.Claims;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Common;
using TaskFlow.Application.Labels;

namespace TaskFlow.Api.Endpoints;

public static class LabelEndpoints
{
    public static void MapLabelEndpoints(this IEndpointRouteBuilder api)
    {
        var projectLabels = api.MapGroup("/projects/{projectId:guid}/labels")
            .RequireAuthorization()
            .WithTags("Labels");

        projectLabels.MapGet("",
            async (Guid projectId, ClaimsPrincipal principal, LabelService service, CancellationToken cancellationToken,
                    int page = 1, int pageSize = PagingParameters.DefaultPageSize)
                => (await service.ListAsync(
                        principal.GetUserId(), projectId, new PagingParameters(page, pageSize), cancellationToken))
                    .ToOk())
            .Produces<PagedResult<LabelDto>>();

        projectLabels.MapPost("",
            async (Guid projectId, CreateLabelRequest request, ClaimsPrincipal principal, LabelService service,
                    CancellationToken cancellationToken)
                => (await service.CreateAsync(principal.GetUserId(), projectId, request, cancellationToken))
                    .ToCreated(l => $"/api/v1/labels/{l.Id}"))
            .Produces<LabelDto>(StatusCodes.Status201Created);

        var labels = api.MapGroup("/labels").RequireAuthorization().WithTags("Labels");

        labels.MapDelete("/{labelId:guid}",
            async (Guid labelId, ClaimsPrincipal principal, LabelService service, CancellationToken cancellationToken)
                => (await service.DeleteAsync(principal.GetUserId(), labelId, cancellationToken)).ToNoContent())
            .Produces(StatusCodes.Status204NoContent);

        var taskLabels = api.MapGroup("/tasks/{taskId:guid}/labels").RequireAuthorization().WithTags("Labels");

        taskLabels.MapPut("/{labelId:guid}",
            async (Guid taskId, Guid labelId, ClaimsPrincipal principal, LabelService service,
                    CancellationToken cancellationToken)
                => (await service.AttachAsync(principal.GetUserId(), taskId, labelId, cancellationToken))
                    .ToNoContent())
            .Produces(StatusCodes.Status204NoContent);

        taskLabels.MapDelete("/{labelId:guid}",
            async (Guid taskId, Guid labelId, ClaimsPrincipal principal, LabelService service,
                    CancellationToken cancellationToken)
                => (await service.DetachAsync(principal.GetUserId(), taskId, labelId, cancellationToken))
                    .ToNoContent())
            .Produces(StatusCodes.Status204NoContent);
    }
}
