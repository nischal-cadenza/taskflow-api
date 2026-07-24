using TaskFlow.Application.Users;
using TaskFlow.Domain;

namespace TaskFlow.Application.Projects;

public sealed record MemberDto(UserSummaryDto User, DateTime AddedAtUtc)
{
    /// <summary>Requires <see cref="ProjectMember.User"/> to be loaded.</summary>
    public static MemberDto From(ProjectMember member)
        => new(UserSummaryDto.From(member.User!), member.AddedAtUtc);
}
