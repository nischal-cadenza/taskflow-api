using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TaskFlow.Infrastructure.Persistence;

namespace TaskFlow.IntegrationTests.Support;

/// <summary>
/// Boots the real API host against a test database. The JWT key below is a
/// test-only constant, not a secret; real environments fail fast without a
/// key supplied via user-secrets/environment (constitution VII).
/// </summary>
public sealed class TaskFlowApiFactory(string connectionString) : WebApplicationFactory<Program>
{
    public const string TestSigningKey = "taskflow-integration-tests-signing-key-0123456789abcdef";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:taskflow", connectionString);
        builder.UseSetting("Jwt:SigningKey", TestSigningKey);
    }

    public async Task MigrateAsync(CancellationToken cancellationToken = default)
    {
        using var scope = Services.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<TaskFlowDbContext>();
        await context.Database.MigrateAsync(cancellationToken);
    }
}
