using Microsoft.EntityFrameworkCore;
using TaskFlow.Domain;

namespace TaskFlow.Application.Abstractions;

/// <summary>
/// The application's view of persistence — the project's single custom data
/// abstraction (plan structure decision). Implemented by the EF Core context
/// in Infrastructure. Every use case is one SaveChangesAsync, which is atomic.
/// </summary>
public interface ITaskFlowDbContext
{
    DbSet<User> Users { get; }

    DbSet<Project> Projects { get; }

    DbSet<ProjectMember> ProjectMembers { get; }

    DbSet<TaskItem> Tasks { get; }

    DbSet<Label> Labels { get; }

    DbSet<TaskLabel> TaskLabels { get; }

    DbSet<Comment> Comments { get; }

    DbSet<TaskActivity> TaskActivities { get; }

    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
}
