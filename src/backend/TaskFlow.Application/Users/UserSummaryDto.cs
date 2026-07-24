using TaskFlow.Domain;

namespace TaskFlow.Application.Users;

/// <summary>Compact user shape embedded in project/task/comment responses.</summary>
public sealed record UserSummaryDto(Guid Id, string DisplayName, string Email)
{
    public static UserSummaryDto From(User user) => new(user.Id, user.DisplayName, user.Email);
}
