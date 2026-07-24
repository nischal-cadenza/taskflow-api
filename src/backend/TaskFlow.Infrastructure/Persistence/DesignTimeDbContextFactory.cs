using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace TaskFlow.Infrastructure.Persistence;

/// <summary>
/// Used only by `dotnet ef` at design time (migration generation). The
/// connection string here is the non-sensitive local compose default; override
/// with TASKFLOW_MIGRATIONS_CONNECTION when needed.
/// </summary>
public sealed class DesignTimeDbContextFactory : IDesignTimeDbContextFactory<TaskFlowDbContext>
{
    public TaskFlowDbContext CreateDbContext(string[] args)
    {
        var connectionString = Environment.GetEnvironmentVariable("TASKFLOW_MIGRATIONS_CONNECTION")
            ?? "Host=localhost;Port=5432;Database=taskflow;Username=taskflow;Password=taskflow_local_dev";
        var options = new DbContextOptionsBuilder<TaskFlowDbContext>()
            .UseNpgsql(connectionString)
            .UseSnakeCaseNamingConvention()
            .Options;
        return new TaskFlowDbContext(options, TimeProvider.System);
    }
}
