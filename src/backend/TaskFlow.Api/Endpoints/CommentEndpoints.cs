using System.Security.Claims;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Comments;
using TaskFlow.Application.Common;

namespace TaskFlow.Api.Endpoints;

public static class CommentEndpoints
{
    public static void MapCommentEndpoints(this IEndpointRouteBuilder api)
    {
        var taskComments = api.MapGroup("/tasks/{taskId:guid}/comments")
            .RequireAuthorization()
            .WithTags("Comments");

        taskComments.MapGet("",
            async (Guid taskId, ClaimsPrincipal principal, CommentService service, CancellationToken cancellationToken,
                    int page = 1, int pageSize = PagingParameters.DefaultPageSize)
                => (await service.ListAsync(
                        principal.GetUserId(), taskId, new PagingParameters(page, pageSize), cancellationToken))
                    .ToOk())
            .Produces<PagedResult<CommentDto>>();

        taskComments.MapPost("",
            async (Guid taskId, CreateCommentRequest request, ClaimsPrincipal principal, CommentService service,
                    CancellationToken cancellationToken)
                => (await service.AddAsync(principal.GetUserId(), taskId, request, cancellationToken))
                    .ToCreated(c => $"/api/v1/comments/{c.Id}"))
            .Produces<CommentDto>(StatusCodes.Status201Created);

        var comments = api.MapGroup("/comments").RequireAuthorization().WithTags("Comments");

        comments.MapPatch("/{commentId:guid}",
            async (Guid commentId, UpdateCommentRequest request, ClaimsPrincipal principal, CommentService service,
                    CancellationToken cancellationToken)
                => (await service.UpdateAsync(principal.GetUserId(), commentId, request, cancellationToken)).ToOk())
            .Produces<CommentDto>();

        comments.MapDelete("/{commentId:guid}",
            async (Guid commentId, ClaimsPrincipal principal, CommentService service, CancellationToken cancellationToken)
                => (await service.DeleteAsync(principal.GetUserId(), commentId, cancellationToken)).ToNoContent())
            .Produces(StatusCodes.Status204NoContent);
    }
}
