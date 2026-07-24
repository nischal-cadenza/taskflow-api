using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Smoke;

/// <summary>
/// Endpoint smoke suite (plan: Smoke trait). Walks the SC-007 interview
/// journey end-to-end through the HTTP surface and checks the system
/// endpoints (health, OpenAPI document).
/// </summary>
[Trait("Category", "Smoke")]
public class DemoJourneyTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task The_full_interview_demo_journey_works_end_to_end()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        // Sign in (registration stands in for the seeded account in the
        // isolated test database).
        var owner = await app.RegisterUserAsync("Demo Driver", cancellationToken);
        var teammate = await app.RegisterUserAsync("Demo Teammate", cancellationToken);
        using var client = app.ClientFor(owner);

        // Create a project.
        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = "Interview Demo", description = "Live walkthrough" }, cancellationToken);
        project.StatusCode.Should().Be(HttpStatusCode.Created);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        // Add a member by email.
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = teammate.Email }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Created);

        // Create and assign a task.
        var task = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new
            {
                title = "Walk through architecture",
                priority = "High",
                dueDate = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(1).ToString("yyyy-MM-dd"),
                assigneeId = teammate.Id,
            },
            cancellationToken);
        task.StatusCode.Should().Be(HttpStatusCode.Created);
        var taskId = (await task.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        // Move it to Done.
        var done = await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
            new { status = "Done" }, cancellationToken);
        done.StatusCode.Should().Be(HttpStatusCode.OK);
        (await done.Content.ReadFromJsonAsync<JsonElement>(cancellationToken))
            .GetProperty("status").GetString().Should().Be("Done");

        // Show the audited trail.
        var activity = await client.GetFromJsonAsync<JsonElement>(
            $"/api/v1/tasks/{taskId}/activity?pageSize=100", cancellationToken);
        var types = activity.GetProperty("items").EnumerateArray()
            .Select(a => a.GetProperty("type").GetString()).ToList();
        types.Should().Contain("Created");
        types.Should().Contain("FieldChanged");

        // Cross-project view from the teammate's perspective.
        using var teammateClient = app.ClientFor(teammate);
        var mine = await teammateClient.GetFromJsonAsync<JsonElement>(
            "/api/v1/tasks/assigned-to-me", cancellationToken);
        mine.GetProperty("items").EnumerateArray()
            .Should().Contain(t => t.GetProperty("id").GetGuid() == taskId);
    }

    [Fact]
    public async Task Health_reports_the_database_component_and_the_openapi_document_is_served()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        var health = await app.Client.GetAsync("/health", cancellationToken);
        health.StatusCode.Should().Be(HttpStatusCode.OK, "FR-030");
        var body = await health.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        body.GetProperty("status").GetString().Should().Be("Healthy");
        body.GetProperty("components").GetProperty("database").GetString().Should().Be("Healthy");

        var openApi = await app.Client.GetAsync("/openapi/v1.json", cancellationToken);
        openApi.StatusCode.Should().Be(HttpStatusCode.OK, "FR-029");
        var document = await openApi.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        document.GetProperty("paths").EnumerateObject().Select(p => p.Name)
            .Should().Contain("/api/v1/projects", "every operation is documented (SC-002)");
    }
}
