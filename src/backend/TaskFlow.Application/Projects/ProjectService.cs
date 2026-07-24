using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Common;
using TaskFlow.Application.Tasks;
using TaskFlow.Domain;

namespace TaskFlow.Application.Projects;

public sealed class ProjectService(
    ITaskFlowDbContext db,
    ProjectAccessGuard guard,
    ActivityRecorder activityRecorder,
    TimeProvider timeProvider)
{
    private const string ConcealedMessage = "Project not found.";

    public async Task<ServiceResult<ProjectDto>> CreateAsync(
        Guid callerId, CreateProjectRequest request, CancellationToken cancellationToken)
    {
        var owner = await db.Users.FirstOrDefaultAsync(u => u.Id == callerId, cancellationToken);
        if (owner is null)
        {
            return ServiceResult<ProjectDto>.Failure(ServiceError.Unauthorized("Unknown caller."));
        }

        var project = new Project
        {
            Id = Guid.CreateVersion7(),
            Name = request.Name.Trim(),
            Description = request.Description,
            OwnerId = owner.Id,
            Owner = owner,
        };
        db.Projects.Add(project);
        db.ProjectMembers.Add(new ProjectMember
        {
            ProjectId = project.Id,
            UserId = owner.Id,
            AddedAtUtc = timeProvider.GetUtcNow().UtcDateTime,
        });
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<ProjectDto>.Success(ProjectDto.From(project));
    }

    public async Task<ServiceResult<PagedResult<ProjectDto>>> ListAsync(
        Guid callerId, PagingParameters paging, CancellationToken cancellationToken)
    {
        var isAdmin = await guard.IsAdminAsync(callerId, cancellationToken);
        var query = isAdmin
            ? db.Projects.AsQueryable()
            : db.Projects.Where(p => db.ProjectMembers.Any(m => m.ProjectId == p.Id && m.UserId == callerId));

        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .Include(p => p.Owner)
            .OrderByDescending(p => p.CreatedAtUtc)
            .Skip(paging.Skip)
            .Take(paging.PageSize)
            .Select(p => ProjectDto.From(p))
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<ProjectDto>>.Success(
            new PagedResult<ProjectDto>(items, paging.Page, paging.PageSize, totalCount));
    }

    public async Task<ServiceResult<ProjectDto>> GetAsync(
        Guid callerId, Guid projectId, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        return access is null || !access.CanView
            ? ServiceResult<ProjectDto>.Failure(ServiceError.NotFound(ConcealedMessage))
            : ServiceResult<ProjectDto>.Success(ProjectDto.From(access.Project));
    }

    public async Task<ServiceResult<ProjectDto>> UpdateAsync(
        Guid callerId, Guid projectId, UpdateProjectRequest request, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult<ProjectDto>.Failure(ServiceError.NotFound(ConcealedMessage));
        }

        if (!access.CanManage)
        {
            return ServiceResult<ProjectDto>.Failure(
                ServiceError.Forbidden("Only the project owner or an Admin can modify the project."));
        }

        var errors = new Dictionary<string, string[]>();
        if (request.Name.IsSet && string.IsNullOrWhiteSpace(request.Name.Value))
        {
            errors["name"] = ["Name cannot be empty."];
        }
        else if (request.Name.IsSet && request.Name.Value!.Trim().Length > 100)
        {
            errors["name"] = ["Name must be at most 100 characters."];
        }

        if (request.Description.IsSet && request.Description.Value?.Length > 1000)
        {
            errors["description"] = ["Description must be at most 1000 characters."];
        }

        if (errors.Count > 0)
        {
            return ServiceResult<ProjectDto>.Failure(ServiceError.Validation(errors));
        }

        if (request.Name.IsSet)
        {
            access.Project.Name = request.Name.Value!.Trim();
        }

        if (request.Description.IsSet)
        {
            access.Project.Description = request.Description.Value;
        }

        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<ProjectDto>.Success(ProjectDto.From(access.Project));
    }

    public async Task<ServiceResult> DeleteAsync(
        Guid callerId, Guid projectId, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult.Failure(ServiceError.NotFound(ConcealedMessage));
        }

        if (!access.CanManage)
        {
            return ServiceResult.Failure(
                ServiceError.Forbidden("Only the project owner or an Admin can delete the project."));
        }

        db.Projects.Remove(access.Project);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Success();
    }

    public async Task<ServiceResult<PagedResult<MemberDto>>> ListMembersAsync(
        Guid callerId, Guid projectId, PagingParameters paging, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult<PagedResult<MemberDto>>.Failure(ServiceError.NotFound(ConcealedMessage));
        }

        var query = db.ProjectMembers.Where(m => m.ProjectId == projectId);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .Include(m => m.User)
            .OrderBy(m => m.AddedAtUtc)
            .Skip(paging.Skip)
            .Take(paging.PageSize)
            .Select(m => MemberDto.From(m))
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<MemberDto>>.Success(
            new PagedResult<MemberDto>(items, paging.Page, paging.PageSize, totalCount));
    }

    public async Task<ServiceResult<MemberDto>> AddMemberAsync(
        Guid callerId, Guid projectId, AddMemberRequest request, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult<MemberDto>.Failure(ServiceError.NotFound(ConcealedMessage));
        }

        if (!access.CanManage)
        {
            return ServiceResult<MemberDto>.Failure(
                ServiceError.Forbidden("Only the project owner or an Admin can manage membership."));
        }

        var email = Auth.AuthService.NormalizeEmail(request.Email);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email, cancellationToken);
        if (user is null)
        {
            return ServiceResult<MemberDto>.Failure(
                ServiceError.NotFound("No registered user has that email address."));
        }

        var alreadyMember = await db.ProjectMembers
            .AnyAsync(m => m.ProjectId == projectId && m.UserId == user.Id, cancellationToken);
        if (alreadyMember)
        {
            return ServiceResult<MemberDto>.Failure(
                ServiceError.Conflict("That user is already a member of this project."));
        }

        var member = new ProjectMember
        {
            ProjectId = projectId,
            UserId = user.Id,
            User = user,
            AddedAtUtc = timeProvider.GetUtcNow().UtcDateTime,
        };
        db.ProjectMembers.Add(member);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<MemberDto>.Success(MemberDto.From(member));
    }

    public async Task<ServiceResult> RemoveMemberAsync(
        Guid callerId, Guid projectId, Guid userId, CancellationToken cancellationToken)
    {
        var access = await guard.ForProjectAsync(callerId, projectId, cancellationToken);
        if (access is null || !access.CanView)
        {
            return ServiceResult.Failure(ServiceError.NotFound(ConcealedMessage));
        }

        if (!access.CanManage)
        {
            return ServiceResult.Failure(
                ServiceError.Forbidden("Only the project owner or an Admin can manage membership."));
        }

        if (userId == access.Project.OwnerId)
        {
            return ServiceResult.Failure(ServiceError.Conflict("The project owner cannot be removed."));
        }

        var member = await db.ProjectMembers
            .Include(m => m.User)
            .FirstOrDefaultAsync(m => m.ProjectId == projectId && m.UserId == userId, cancellationToken);
        if (member is null)
        {
            return ServiceResult.Failure(ServiceError.NotFound("That user is not a member of this project."));
        }

        // Unassign their tasks in the same unit of work; the unassignment is an
        // audited change performed by the caller (FR-010, FR-024).
        var assignedTasks = await db.Tasks
            .Where(t => t.ProjectId == projectId && t.AssigneeId == userId)
            .ToListAsync(cancellationToken);
        foreach (var task in assignedTasks)
        {
            task.AssigneeId = null;
            activityRecorder.RecordFieldChanged(
                task.Id, callerId, ActivityField.Assignee, member.User!.DisplayName, newValue: null);
        }

        db.ProjectMembers.Remove(member);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Success();
    }
}
