using System.Security.Claims;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Activity;
using TaskFlow.Application.Common;

namespace TaskFlow.Api.Endpoints;

public static class ActivityEndpoints
{
    public static void MapActivityEndpoints(this IEndpointRouteBuilder api)
    {
        api.MapGet("/tasks/{taskId:guid}/activity",
                async (Guid taskId, ClaimsPrincipal principal, ActivityService service,
                        CancellationToken cancellationToken,
                        int page = 1, int pageSize = PagingParameters.DefaultPageSize)
                    => (await service.ListForTaskAsync(
                            principal.GetUserId(), taskId, new PagingParameters(page, pageSize), cancellationToken))
                        .ToOk())
            .RequireAuthorization()
            .WithTags("Activity")
            .Produces<PagedResult<ActivityDto>>();
    }
}
