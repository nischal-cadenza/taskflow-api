using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Common;
using TaskFlow.Domain;

namespace TaskFlow.Application.Auth;

public sealed class AuthService(
    ITaskFlowDbContext db,
    IPasswordHasher<User> passwordHasher,
    IJwtTokenService tokenService)
{
    public async Task<ServiceResult<UserDto>> RegisterAsync(RegisterRequest request, CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);
        if (await db.Users.AnyAsync(u => u.Email == email, cancellationToken))
        {
            return ServiceResult<UserDto>.Failure(
                ServiceError.Conflict("An account with this email already exists."));
        }

        var user = new User
        {
            Id = Guid.CreateVersion7(),
            Email = email,
            DisplayName = request.DisplayName.Trim(),
            PasswordHash = string.Empty,
            Role = UserRole.Member,
        };
        user.PasswordHash = passwordHasher.HashPassword(user, request.Password);

        db.Users.Add(user);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<UserDto>.Success(UserDto.From(user));
    }

    public async Task<ServiceResult<AuthResponse>> LoginAsync(LoginRequest request, CancellationToken cancellationToken)
    {
        var email = NormalizeEmail(request.Email);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email, cancellationToken);
        if (user is null
            || passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password)
                == PasswordVerificationResult.Failed)
        {
            // One message for both cases: never confirm whether the email exists.
            return ServiceResult<AuthResponse>.Failure(
                ServiceError.Unauthorized("Invalid email or password."));
        }

        var token = tokenService.CreateToken(user);
        return ServiceResult<AuthResponse>.Success(
            new AuthResponse(token.AccessToken, token.ExpiresAtUtc, UserDto.From(user)));
    }

    public async Task<ServiceResult<UserDto>> MeAsync(Guid callerId, CancellationToken cancellationToken)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == callerId, cancellationToken);
        return user is null
            ? ServiceResult<UserDto>.Failure(ServiceError.NotFound("User not found."))
            : ServiceResult<UserDto>.Success(UserDto.From(user));
    }

    internal static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();
}
