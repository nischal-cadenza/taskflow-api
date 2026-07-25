using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using TaskFlow.Domain;
using TaskFlow.Infrastructure.Persistence;

namespace TaskFlow.IntegrationTests.Support;

/// <summary>
/// Class fixture: a fresh database (in the shared container) with migrations
/// applied, a booted API host, and auth helpers. Tests within a class share
/// the database, so helpers always generate unique emails.
/// </summary>
public sealed class ApiFixture : IAsyncLifetime
{
    public const string DefaultPassword = "Passw0rd!test";

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public TaskFlowApiFactory Factory { get; private set; } = null!;

    /// <summary>An unauthenticated client.</summary>
    public HttpClient Client { get; private set; } = null!;

    public async ValueTask InitializeAsync()
    {
        var connectionString = await TestPostgres.CreateDatabaseAsync();
        Factory = new TaskFlowApiFactory(connectionString);
        await Factory.MigrateAsync();
        Client = Factory.CreateClient();
    }

    public async ValueTask DisposeAsync()
    {
        Client.Dispose();
        await Factory.DisposeAsync();
    }

    /// <summary>Registers a fresh user via the API and logs them in.</summary>
    public async Task<TestUser> RegisterUserAsync(string? displayName = null, CancellationToken cancellationToken = default)
    {
        var email = $"user-{Guid.NewGuid():N}@taskflow.test";
        displayName ??= $"Test User {Guid.NewGuid().ToString("N")[..6]}";

        var register = await Client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new { email, displayName, password = DefaultPassword },
            cancellationToken);
        register.EnsureSuccessStatusCode();
        var registered = await register.Content.ReadFromJsonAsync<JsonElement>(Json, cancellationToken);
        var id = registered.GetProperty("id").GetGuid();

        var token = await LoginAsync(email, DefaultPassword, cancellationToken);
        return new TestUser(id, email, DefaultPassword, displayName, token);
    }

    public async Task<string> LoginAsync(string email, string password, CancellationToken cancellationToken = default)
    {
        var response = await Client.PostAsJsonAsync("/api/v1/auth/login", new { email, password }, cancellationToken);
        response.EnsureSuccessStatusCode();
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(Json, cancellationToken);
        return body.GetProperty("accessToken").GetString()!;
    }

    /// <summary>Registers a user and promotes them to Admin directly in the database.</summary>
    public async Task<TestUser> RegisterAdminAsync(CancellationToken cancellationToken = default)
    {
        var user = await RegisterUserAsync(cancellationToken: cancellationToken);
        await using (var scope = Factory.Services.CreateAsyncScope())
        {
            var context = scope.ServiceProvider.GetRequiredService<TaskFlowDbContext>();
            var entity = await context.Users.SingleAsync(u => u.Id == user.Id, cancellationToken);
            entity.Role = UserRole.Admin;
            await context.SaveChangesAsync(cancellationToken);
        }

        // Re-login so any role-dependent claims are fresh (authorization itself
        // reads the role from the database per request).
        var token = await LoginAsync(user.Email, user.Password, cancellationToken);
        return user with { AccessToken = token };
    }

    /// <summary>A client sending the user's bearer token.</summary>
    public HttpClient ClientFor(TestUser user)
    {
        var client = Factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", user.AccessToken);
        return client;
    }

    /// <summary>Runs an assertion or arrangement directly against the database.</summary>
    public async Task<T> WithDbAsync<T>(Func<TaskFlowDbContext, Task<T>> action)
    {
        await using var scope = Factory.Services.CreateAsyncScope();
        var context = scope.ServiceProvider.GetRequiredService<TaskFlowDbContext>();
        return await action(context);
    }
}
