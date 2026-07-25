using System.Security.Claims;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Auth;
using TaskFlow.Application.Common;
using TaskFlow.Application.Users;

namespace TaskFlow.Api.Endpoints;

public static class UserEndpoints
{
    public static void MapUserEndpoints(this IEndpointRouteBuilder api)
    {
        var users = api.MapGroup("/users").RequireAuthorization().WithTags("Users");

        // Admin-only checks live in the service against the database, so role
        // changes take effect on the next request (spec US2-S3).
        users.MapGet("",
            async (ClaimsPrincipal principal, UserService service, CancellationToken cancellationToken,
                    int page = 1, int pageSize = PagingParameters.DefaultPageSize)
                => (await service.ListAsync(principal.GetUserId(), new PagingParameters(page, pageSize), cancellationToken))
                    .ToOk())
            .Produces<PagedResult<UserDto>>();

        users.MapPut("/{userId:guid}/role",
            async (Guid userId, ChangeRoleRequest request, ClaimsPrincipal principal, UserService service,
                    CancellationToken cancellationToken)
                => (await service.ChangeRoleAsync(principal.GetUserId(), userId, request, cancellationToken)).ToOk())
            .Produces<UserDto>();
    }
}
