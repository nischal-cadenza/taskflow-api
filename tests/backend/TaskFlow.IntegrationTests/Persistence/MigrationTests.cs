using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using TaskFlow.Infrastructure.Persistence;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Persistence;

public class MigrationTests
{
    [Fact]
    public async Task Migrations_apply_cleanly_to_an_empty_postgres_database()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var connectionString = await TestPostgres.CreateDatabaseAsync(cancellationToken);

        var options = new DbContextOptionsBuilder<TaskFlowDbContext>()
            .UseNpgsql(connectionString)
            .UseSnakeCaseNamingConvention()
            .Options;

        await using var context = new TaskFlowDbContext(options, TimeProvider.System);
        var known = context.Database.GetMigrations().ToList();
        known.Should().NotBeEmpty("the migrations assembly must contain the committed initial migration");
        var pending = await context.Database.GetPendingMigrationsAsync(cancellationToken);
        pending.Should().NotBeEmpty("no migration has been applied to a fresh database yet");

        await context.Database.MigrateAsync(cancellationToken);

        await using var connection = new NpgsqlConnection(connectionString);
        await connection.OpenAsync(cancellationToken);
        await using var command = new NpgsqlCommand(
            "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
            connection);
        var tables = new List<string>();
        await using (var reader = await command.ExecuteReaderAsync(cancellationToken))
        {
            while (await reader.ReadAsync(cancellationToken))
            {
                tables.Add(reader.GetString(0));
            }
        }

        tables.Should().Contain(
            ["users", "projects", "project_members", "tasks", "labels", "task_labels", "comments", "task_activities"],
            "the schema must match data-model.md");
    }
}
