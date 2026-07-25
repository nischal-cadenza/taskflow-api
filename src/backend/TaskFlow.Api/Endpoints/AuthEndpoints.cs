using System.Security.Claims;
using TaskFlow.Api.Infrastructure;
using TaskFlow.Application.Auth;

namespace TaskFlow.Api.Endpoints;

public static class AuthEndpoints
{
    public static void MapAuthEndpoints(this IEndpointRouteBuilder api)
    {
        var auth = api.MapGroup("/auth").WithTags("Auth");

        auth.MapPost("/register",
            async (RegisterRequest request, AuthService service, CancellationToken cancellationToken)
                => (await service.RegisterAsync(request, cancellationToken))
                    .ToCreated(user => $"/api/v1/users/{user.Id}"))
            .Produces<UserDto>(StatusCodes.Status201Created);

        auth.MapPost("/login",
            async (LoginRequest request, AuthService service, CancellationToken cancellationToken)
                => (await service.LoginAsync(request, cancellationToken)).ToOk())
            .Produces<AuthResponse>();

        api.MapGet("/users/me",
            async (ClaimsPrincipal principal, AuthService service, CancellationToken cancellationToken)
                => (await service.MeAsync(principal.GetUserId(), cancellationToken)).ToOk())
            .RequireAuthorization()
            .WithTags("Users")
            .Produces<UserDto>();
    }
}
