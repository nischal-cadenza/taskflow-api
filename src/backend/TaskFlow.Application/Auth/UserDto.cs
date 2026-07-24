using TaskFlow.Domain;

namespace TaskFlow.Application.Auth;

public sealed record UserDto(
    Guid Id,
    string Email,
    string DisplayName,
    UserRole Role,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc)
{
    public static UserDto From(User user)
        => new(user.Id, user.Email, user.DisplayName, user.Role, user.CreatedAtUtc, user.UpdatedAtUtc);
}
