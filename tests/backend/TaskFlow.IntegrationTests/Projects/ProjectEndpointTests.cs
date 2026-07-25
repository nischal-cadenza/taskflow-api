using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Projects;

public class ProjectEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task Creating_a_project_makes_the_caller_owner_and_first_member()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);

        var response = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = "Apollo", description = "Launch prep" }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var project = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        project.GetProperty("name").GetString().Should().Be("Apollo");
        project.GetProperty("owner").GetProperty("id").GetGuid().Should().Be(owner.Id);
        var projectId = project.GetProperty("id").GetGuid();

        var members = await client.GetFromJsonAsync<JsonElement>(
            $"/api/v1/projects/{projectId}/members", cancellationToken);
        members.GetProperty("items").EnumerateArray()
            .Should().Contain(m => m.GetProperty("user").GetProperty("id").GetGuid() == owner.Id,
                "the creator becomes the first member (FR-007)");
    }

    [Fact]
    public async Task Project_lists_show_only_the_callers_projects()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var alice = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var bob = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var aliceClient = app.ClientFor(alice);
        using var bobClient = app.ClientFor(bob);

        var mine = $"AliceOnly-{Guid.NewGuid():N}";
        await aliceClient.PostAsJsonAsync("/api/v1/projects", new { name = mine }, cancellationToken);
        await bobClient.PostAsJsonAsync("/api/v1/projects", new { name = $"BobOnly-{Guid.NewGuid():N}" }, cancellationToken);

        var list = await aliceClient.GetFromJsonAsync<JsonElement>("/api/v1/projects?pageSize=100", cancellationToken);
        var names = list.GetProperty("items").EnumerateArray()
            .Select(p => p.GetProperty("name").GetString()).ToList();
        names.Should().Contain(mine);
        names.Should().NotContain(n => n!.StartsWith("BobOnly-", StringComparison.Ordinal), "FR-009");
        list.GetProperty("totalCount").GetInt32().Should().BeGreaterThanOrEqualTo(1);
        list.GetProperty("page").GetInt32().Should().Be(1);
    }

    [Fact]
    public async Task Non_members_get_404_concealment_for_a_project()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var stranger = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var strangerClient = app.ClientFor(stranger);

        var created = await ownerClient.PostAsJsonAsync("/api/v1/projects", new { name = "Private" }, cancellationToken);
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await ownerClient.GetAsync($"/api/v1/projects/{projectId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        (await strangerClient.GetAsync($"/api/v1/projects/{projectId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound,
                "existence must not be revealed to non-members (FR-009)");
    }

    [Fact]
    public async Task Owner_can_update_details_and_delete_cascades_all_contained_data()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync("/api/v1/projects", new { name = "Old name" }, cancellationToken);
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var patched = await client.PatchAsJsonAsync($"/api/v1/projects/{projectId}",
            new { name = "New name", description = "Now documented" }, cancellationToken);
        patched.StatusCode.Should().Be(HttpStatusCode.OK);
        (await patched.Content.ReadFromJsonAsync<JsonElement>(cancellationToken))
            .GetProperty("name").GetString().Should().Be("New name");

        var task = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Doomed task" }, cancellationToken);
        var taskId = (await task.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await client.DeleteAsync($"/api/v1/projects/{projectId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await client.GetAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        var remainingTasks = await app.WithDbAsync(db => db.Tasks.CountAsync(t => t.ProjectId == projectId, cancellationToken));
        remainingTasks.Should().Be(0, "project deletion removes contained data (Edge Cases)");
    }

    [Theory]
    [InlineData("")]
    [InlineData(null)]
    public async Task Project_name_validation_returns_400_naming_the_field(string? name)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(user);

        var response = await client.PostAsJsonAsync("/api/v1/projects", new { name }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        ProblemJson.ErrorsFor(problem, "name").Should().NotBeEmpty();
    }

    [Fact]
    public async Task Members_are_added_by_exact_email_with_clear_conflicts()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var teammate = await app.RegisterUserAsync("Tina Teammate", cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync("/api/v1/projects", new { name = "Crewed" }, cancellationToken);
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var add = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = teammate.Email }, cancellationToken);
        add.StatusCode.Should().Be(HttpStatusCode.Created);
        var member = await add.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        member.GetProperty("user").GetProperty("email").GetString().Should().Be(teammate.Email,
            "member emails are visible within the project (FR-009)");

        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = teammate.Email }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Conflict, "already a member (Edge Cases)");

        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = $"nobody-{Guid.NewGuid():N}@taskflow.test" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound, "unknown email (Edge Cases)");
    }

    [Fact]
    public async Task Removing_a_member_unassigns_their_tasks_and_records_the_change()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var member = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync("/api/v1/projects", new { name = "Churn" }, cancellationToken);
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members", new { email = member.Email }, cancellationToken);

        var task = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Assigned work", assigneeId = member.Id }, cancellationToken);
        task.StatusCode.Should().Be(HttpStatusCode.Created);
        var taskId = (await task.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await client.DeleteAsync($"/api/v1/projects/{projectId}/members/{member.Id}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

        var reloaded = await client.GetFromJsonAsync<JsonElement>($"/api/v1/tasks/{taskId}", cancellationToken);
        reloaded.GetProperty("assignee").ValueKind.Should().Be(JsonValueKind.Null, "FR-010");

        var activities = await app.WithDbAsync(db =>
            db.TaskActivities.Where(a => a.TaskId == taskId).ToListAsync(cancellationToken));
        activities.Should().Contain(a => a.Field == TaskFlow.Domain.ActivityField.Assignee,
            "the removal-driven unassignment is itself an audited change (FR-024)");
    }

    [Fact]
    public async Task The_owner_cannot_be_removed_from_their_project()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync("/api/v1/projects", new { name = "Anchored" }, cancellationToken);
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var response = await client.DeleteAsync($"/api/v1/projects/{projectId}/members/{owner.Id}", cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict, "the owner is permanent (contract)");
    }
}
