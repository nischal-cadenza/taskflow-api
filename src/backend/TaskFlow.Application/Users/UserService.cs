using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Auth;
using TaskFlow.Application.Common;
using TaskFlow.Domain;

namespace TaskFlow.Application.Users;

public sealed class UserService(ITaskFlowDbContext db, ProjectAccessGuard guard)
{
    public async Task<ServiceResult<PagedResult<UserDto>>> ListAsync(
        Guid callerId, PagingParameters paging, CancellationToken cancellationToken)
    {
        if (!await guard.IsAdminAsync(callerId, cancellationToken))
        {
            return ServiceResult<PagedResult<UserDto>>.Failure(
                ServiceError.Forbidden("Only Admins can list users."));
        }

        var query = db.Users.OrderBy(u => u.Email);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .Skip(paging.Skip)
            .Take(paging.PageSize)
            .Select(u => UserDto.From(u))
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<UserDto>>.Success(
            new PagedResult<UserDto>(items, paging.Page, paging.PageSize, totalCount));
    }

    public async Task<ServiceResult<UserDto>> ChangeRoleAsync(
        Guid callerId, Guid targetUserId, ChangeRoleRequest request, CancellationToken cancellationToken)
    {
        if (!await guard.IsAdminAsync(callerId, cancellationToken))
        {
            return ServiceResult<UserDto>.Failure(
                ServiceError.Forbidden("Only Admins can change user roles."));
        }

        // The round-trip check rejects ordinals ("1"), which Enum.TryParse
        // would otherwise accept in place of the contract's role names.
        if (!Enum.TryParse<UserRole>(request.Role, ignoreCase: false, out var newRole)
            || Enum.GetName(newRole) != request.Role)
        {
            return ServiceResult<UserDto>.Failure(
                ServiceError.Validation("role", "Role must be one of: Admin, Member."));
        }

        var target = await db.Users.FirstOrDefaultAsync(u => u.Id == targetUserId, cancellationToken);
        if (target is null)
        {
            return ServiceResult<UserDto>.Failure(ServiceError.NotFound("User not found."));
        }

        if (target.Role == UserRole.Admin && newRole == UserRole.Member)
        {
            var adminCount = await db.Users.CountAsync(u => u.Role == UserRole.Admin, cancellationToken);
            if (adminCount <= 1)
            {
                return ServiceResult<UserDto>.Failure(
                    ServiceError.Conflict("Cannot demote the last remaining Admin."));
            }
        }

        target.Role = newRole;
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<UserDto>.Success(UserDto.From(target));
    }
}
