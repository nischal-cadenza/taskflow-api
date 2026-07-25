using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Domain;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Tasks;

public class TaskCrudEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    private async Task<(TestUser Owner, TestUser Member, Guid ProjectId)> SetUpProjectAsync(CancellationToken cancellationToken)
    {
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var member = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);
        var created = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Tasks-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        var add = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = member.Email }, cancellationToken);
        add.EnsureSuccessStatusCode();
        return (owner, member, projectId);
    }

    [Fact]
    public async Task Creating_with_title_only_applies_the_documented_defaults()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var response = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Bare minimum" }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var task = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        task.GetProperty("status").GetString().Should().Be("To Do", "FR-012");
        task.GetProperty("priority").GetString().Should().Be("Medium", "FR-013");
        task.GetProperty("assignee").ValueKind.Should().Be(JsonValueKind.Null);
        task.GetProperty("dueDate").ValueKind.Should().Be(JsonValueKind.Null);
        task.GetProperty("isOverdue").GetBoolean().Should().BeFalse();
    }

    [Fact]
    public async Task Creating_with_all_fields_persists_them()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, member, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var response = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new
            {
                title = "Fully specified",
                description = "With details",
                priority = "High",
                dueDate = "2031-05-20",
                assigneeId = member.Id,
            },
            cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var task = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        task.GetProperty("priority").GetString().Should().Be("High");
        task.GetProperty("dueDate").GetString().Should().Be("2031-05-20");
        task.GetProperty("assignee").GetProperty("id").GetGuid().Should().Be(member.Id);
    }

    [Fact]
    public async Task Assigning_a_non_member_is_refused_with_400_even_for_admins()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, projectId) = await SetUpProjectAsync(cancellationToken);
        var outsider = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var admin = await app.RegisterAdminAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var response = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Orphan", assigneeId = outsider.Id }, cancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest, "FR-014");
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        ProblemJson.ErrorsFor(problem, "assigneeId").Should().NotBeEmpty();

        var adminAsAssignee = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Admin target", assigneeId = admin.Id }, cancellationToken);
        adminAsAssignee.StatusCode.Should().Be(HttpStatusCode.BadRequest,
            "FR-014 is a data rule: even an Admin must be a member to be the assignee");
    }

    [Theory]
    [InlineData("")]
    [InlineData(null)]
    public async Task Title_validation_failures_return_400(string? title)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var response = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        ProblemJson.ErrorsFor(problem, "title").Should().NotBeEmpty();
    }

    [Fact]
    public async Task Tasks_are_concealed_from_non_members()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, projectId) = await SetUpProjectAsync(cancellationToken);
        var stranger = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var strangerClient = app.ClientFor(stranger);

        var created = await ownerClient.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Hidden" }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await strangerClient.GetAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound, "FR-009 concealment");
        (await ownerClient.GetAsync($"/api/v1/tasks/{Guid.CreateVersion7()}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound, "missing task");
    }

    [Fact]
    public async Task Patch_applies_only_provided_fields_and_explicit_nulls_clear()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, member, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Merge me", description = "Original", priority = "High", dueDate = "2031-01-01", assigneeId = member.Id },
            cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var patchPriority = await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
            new { priority = "Critical" }, cancellationToken);
        patchPriority.StatusCode.Should().Be(HttpStatusCode.OK);
        var afterPriority = await patchPriority.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        afterPriority.GetProperty("priority").GetString().Should().Be("Critical");
        afterPriority.GetProperty("description").GetString().Should().Be("Original", "omitted fields stay untouched");
        afterPriority.GetProperty("dueDate").GetString().Should().Be("2031-01-01");
        afterPriority.GetProperty("assignee").GetProperty("id").GetGuid().Should().Be(member.Id);

        using var clearRequest = new HttpRequestMessage(HttpMethod.Patch, $"/api/v1/tasks/{taskId}")
        {
            Content = new StringContent(
                """{"description":null,"dueDate":null,"assigneeId":null}""",
                System.Text.Encoding.UTF8,
                "application/json"),
        };
        var cleared = await client.SendAsync(clearRequest, cancellationToken);
        cleared.StatusCode.Should().Be(HttpStatusCode.OK);
        var afterClear = await cleared.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        afterClear.GetProperty("description").ValueKind.Should().Be(JsonValueKind.Null, "explicit null clears");
        afterClear.GetProperty("dueDate").ValueKind.Should().Be(JsonValueKind.Null);
        afterClear.GetProperty("assignee").ValueKind.Should().Be(JsonValueKind.Null);
        afterClear.GetProperty("title").GetString().Should().Be("Merge me");
    }

    [Fact]
    public async Task Status_accepts_display_strings_and_rejects_unknown_values_listing_the_allowed_set()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Status walk" }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var moved = await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
            new { status = "In Progress" }, cancellationToken);
        moved.StatusCode.Should().Be(HttpStatusCode.OK);
        (await moved.Content.ReadFromJsonAsync<JsonElement>(cancellationToken))
            .GetProperty("status").GetString().Should().Be("In Progress");

        var invalid = await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
            new { status = "Bogus" }, cancellationToken);
        invalid.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(invalid, cancellationToken);
        ProblemJson.ErrorsFor(problem, "status").Should().Contain(m => m.Contains("To Do"),
            "unknown values list the allowed set (Edge Cases)");

        var ordinalPriority = await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
            new { priority = "2" }, cancellationToken);
        ordinalPriority.StatusCode.Should().Be(HttpStatusCode.BadRequest,
            "priority is a display string; enum ordinals are not part of the contract");
    }

    [Fact]
    public async Task Past_due_dates_are_allowed_and_mark_the_task_overdue()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Late already", dueDate = "2020-01-01" }, cancellationToken);

        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var task = await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        task.GetProperty("isOverdue").GetBoolean().Should().BeTrue("past due and not Done");
    }

    [Fact]
    public async Task Any_member_can_delete_a_task()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, member, projectId) = await SetUpProjectAsync(cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var memberClient = app.ClientFor(member);

        var created = await ownerClient.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Deletable" }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await memberClient.DeleteAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent, "FR-015");
        (await ownerClient.GetAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Every_task_route_requires_authentication()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);
        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Locked" }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await app.Client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks", new { title = "x" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await app.Client.GetAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await app.Client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}", new { title = "y" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await app.Client.DeleteAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await app.Client.GetAsync("/api/v1/projects", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized, "FR-003");
    }

    [Fact]
    public async Task Creation_and_every_field_change_are_recorded_as_activity_in_the_same_transaction()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, member, projectId) = await SetUpProjectAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Audited" }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var patch = await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
            new { status = "In Progress", priority = "Low", dueDate = "2030-06-15", assigneeId = member.Id },
            cancellationToken);
        patch.StatusCode.Should().Be(HttpStatusCode.OK);

        var activities = await app.WithDbAsync(db =>
            db.TaskActivities.Where(a => a.TaskId == taskId).ToListAsync(cancellationToken));

        activities.Should().ContainSingle(a => a.Type == ActivityType.Created && a.ActorId == owner.Id);
        var changes = activities.Where(a => a.Type == ActivityType.FieldChanged).ToList();
        changes.Should().HaveCount(4, "one entry per changed field (FR-024)");
        changes.Should().Contain(a => a.Field == ActivityField.Status && a.OldValue == "To Do" && a.NewValue == "In Progress");
        changes.Should().Contain(a => a.Field == ActivityField.Priority && a.OldValue == "Medium" && a.NewValue == "Low");
        changes.Should().Contain(a => a.Field == ActivityField.DueDate && a.NewValue == "2030-06-15");
        changes.Should().Contain(a => a.Field == ActivityField.Assignee && a.OldValue == null && a.NewValue != null);
    }
}
