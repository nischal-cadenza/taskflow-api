using Npgsql;
using Testcontainers.PostgreSql;

namespace TaskFlow.IntegrationTests.Support;

/// <summary>
/// One PostgreSQL 17 container for the whole test run (research R11); each
/// test class gets its own database inside it for isolation. The Testcontainers
/// resource reaper removes the container when the test process exits.
/// </summary>
public static class TestPostgres
{
    private static readonly SemaphoreSlim Gate = new(1, 1);
    private static PostgreSqlContainer? _container;

    public static async Task<string> CreateDatabaseAsync(CancellationToken cancellationToken = default)
    {
        var container = await EnsureStartedAsync(cancellationToken);
        var databaseName = $"test_{Guid.NewGuid():N}";

        await using var connection = new NpgsqlConnection(container.GetConnectionString());
        await connection.OpenAsync(cancellationToken);
        await using var command = new NpgsqlCommand($"CREATE DATABASE \"{databaseName}\"", connection);
        await command.ExecuteNonQueryAsync(cancellationToken);

        return new NpgsqlConnectionStringBuilder(container.GetConnectionString())
        {
            Database = databaseName,
        }.ConnectionString;
    }

    private static async Task<PostgreSqlContainer> EnsureStartedAsync(CancellationToken cancellationToken)
    {
        if (_container is not null)
        {
            return _container;
        }

        await Gate.WaitAsync(cancellationToken);
        try
        {
            if (_container is null)
            {
                var container = new PostgreSqlBuilder("postgres:17-alpine").Build();
                await container.StartAsync(cancellationToken);
                _container = container;
            }

            return _container;
        }
        finally
        {
            Gate.Release();
        }
    }
}
