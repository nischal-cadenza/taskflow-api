using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Domain;

namespace TaskFlow.Application.Common;

/// <summary>
/// The single place authorization facts are established (analyze finding I1):
/// role and membership are read from the database on every request, so role
/// changes take effect on the caller's next action (spec US2-S3). Callers that
/// lack access are answered with NotFound concealment by services (FR-009).
/// </summary>
public sealed class ProjectAccessGuard(ITaskFlowDbContext db)
{
    public Task<bool> IsAdminAsync(Guid userId, CancellationToken cancellationToken)
        => db.Users.AnyAsync(u => u.Id == userId && u.Role == UserRole.Admin, cancellationToken);

    public async Task<ProjectAccess?> ForProjectAsync(Guid callerId, Guid projectId, CancellationToken cancellationToken)
    {
        var project = await db.Projects
            .Include(p => p.Owner)
            .FirstOrDefaultAsync(p => p.Id == projectId, cancellationToken);
        if (project is null)
        {
            return null;
        }

        var isAdmin = await IsAdminAsync(callerId, cancellationToken);
        var isMember = await db.ProjectMembers
            .AnyAsync(m => m.ProjectId == projectId && m.UserId == callerId, cancellationToken);
        return new ProjectAccess(project, isAdmin, project.OwnerId == callerId, isMember);
    }

    public async Task<TaskAccess?> ForTaskAsync(Guid callerId, Guid taskId, CancellationToken cancellationToken)
    {
        var task = await db.Tasks
            .Include(t => t.Assignee)
            .Include(t => t.Labels)
            .ThenInclude(tl => tl.Label)
            .FirstOrDefaultAsync(t => t.Id == taskId, cancellationToken);
        if (task is null)
        {
            return null;
        }

        var access = await ForProjectAsync(callerId, task.ProjectId, cancellationToken);
        return access is null ? null : new TaskAccess(task, access);
    }
}
