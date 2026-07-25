using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Domain;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Labels;

public class LabelEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    private async Task<(TestUser Owner, Guid ProjectId, Guid TaskId)> ArrangeAsync(CancellationToken cancellationToken)
    {
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);
        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Labels-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        var task = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Taggable" }, cancellationToken);
        var taskId = (await task.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        return (owner, projectId, taskId);
    }

    private async Task<Guid> CreateLabelAsync(
        HttpClient client, Guid projectId, string name, string? color, CancellationToken cancellationToken)
    {
        var response = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/labels",
            new { name, color }, cancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.Created);
        return (await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
    }

    [Fact]
    public async Task Labels_are_created_listed_and_color_validated()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, projectId, _) = await ArrangeAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        await CreateLabelAsync(client, projectId, "bug", "#FF0000", cancellationToken);
        await CreateLabelAsync(client, projectId, "docs", null, cancellationToken);

        var invalidColor = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/labels",
            new { name = "ugly", color = "red" }, cancellationToken);
        invalidColor.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(invalidColor, cancellationToken);
        ProblemJson.ErrorsFor(problem, "color").Should().NotBeEmpty();

        var list = await client.GetFromJsonAsync<JsonElement>(
            $"/api/v1/projects/{projectId}/labels?pageSize=50", cancellationToken);
        var names = list.GetProperty("items").EnumerateArray()
            .Select(l => l.GetProperty("name").GetString()).ToList();
        names.Should().Contain(["bug", "docs"]);
    }

    [Fact]
    public async Task Label_names_are_unique_per_project_case_insensitively()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, projectId, _) = await ArrangeAsync(cancellationToken);
        using var client = app.ClientFor(owner);
        await CreateLabelAsync(client, projectId, "Backend", null, cancellationToken);

        var duplicate = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/labels",
            new { name = "backend" }, cancellationToken);

        duplicate.StatusCode.Should().Be(HttpStatusCode.Conflict, "US3-S6, case-insensitive (FR-018)");
    }

    [Fact]
    public async Task Attach_is_idempotent_and_cross_project_attachment_is_refused()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, projectId, taskId) = await ArrangeAsync(cancellationToken);
        using var client = app.ClientFor(owner);
        var labelId = await CreateLabelAsync(client, projectId, "urgent", "#AA0000", cancellationToken);

        (await client.PutAsync($"/api/v1/tasks/{taskId}/labels/{labelId}", content: null, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await client.PutAsync($"/api/v1/tasks/{taskId}/labels/{labelId}", content: null, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent, "attach is idempotent");

        var task = await client.GetFromJsonAsync<JsonElement>($"/api/v1/tasks/{taskId}", cancellationToken);
        task.GetProperty("labels").EnumerateArray().Should().ContainSingle(
            l => l.GetProperty("id").GetGuid() == labelId);

        var added = await app.WithDbAsync(db => db.TaskActivities
            .CountAsync(a => a.TaskId == taskId && a.Type == ActivityType.LabelAdded, cancellationToken));
        added.Should().Be(1, "idempotent re-attach must not duplicate history (FR-024)");

        // A label from a different project cannot be attached.
        var otherProject = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Other-{Guid.NewGuid():N}" }, cancellationToken);
        var otherProjectId = (await otherProject.Content.ReadFromJsonAsync<JsonElement>(cancellationToken))
            .GetProperty("id").GetGuid();
        var foreignLabel = await CreateLabelAsync(client, otherProjectId, "foreign", null, cancellationToken);

        (await client.PutAsync($"/api/v1/tasks/{taskId}/labels/{foreignLabel}", content: null, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.BadRequest, "cross-project labels are refused (Edge Cases)");

        // A label in a project the caller cannot see is concealed instead: a
        // 400 "different project" would confirm that the label id exists.
        var stranger = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var strangerClient = app.ClientFor(stranger);
        var strangerProject = await strangerClient.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Hidden-{Guid.NewGuid():N}" }, cancellationToken);
        var strangerProjectId = (await strangerProject.Content.ReadFromJsonAsync<JsonElement>(cancellationToken))
            .GetProperty("id").GetGuid();
        var hiddenLabel = await CreateLabelAsync(strangerClient, strangerProjectId, "hidden", null, cancellationToken);

        var probe = await client.PutAsync(
            $"/api/v1/tasks/{taskId}/labels/{hiddenLabel}", content: null, cancellationToken);
        probe.StatusCode.Should().Be(HttpStatusCode.NotFound,
            "an invisible label must be indistinguishable from one that does not exist (FR-009)");

        var unknown = await client.PutAsync(
            $"/api/v1/tasks/{taskId}/labels/{Guid.CreateVersion7()}", content: null, cancellationToken);
        unknown.StatusCode.Should().Be(HttpStatusCode.NotFound);

        // Identical apart from the per-request traceId — any other difference
        // would be the tell that separates "hidden" from "does not exist".
        static async Task<string> WithoutTraceAsync(HttpResponseMessage response, CancellationToken token)
        {
            var problem = await ProblemJson.ReadAsync(response, token);
            return string.Join('|', problem.EnumerateObject()
                .Where(p => p.Name != "traceId")
                .OrderBy(p => p.Name)
                .Select(p => $"{p.Name}={p.Value}"));
        }

        (await WithoutTraceAsync(probe, cancellationToken))
            .Should().Be(await WithoutTraceAsync(unknown, cancellationToken),
                "the two answers must be indistinguishable or the difference is the leak");
    }

    [Fact]
    public async Task Detaching_records_activity_and_label_deletion_detaches_everywhere()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, projectId, taskId) = await ArrangeAsync(cancellationToken);
        using var client = app.ClientFor(owner);
        var labelId = await CreateLabelAsync(client, projectId, "temp", null, cancellationToken);

        (await client.PutAsync($"/api/v1/tasks/{taskId}/labels/{labelId}", content: null, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await client.DeleteAsync($"/api/v1/tasks/{taskId}/labels/{labelId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

        var removed = await app.WithDbAsync(db => db.TaskActivities
            .CountAsync(a => a.TaskId == taskId && a.Type == ActivityType.LabelRemoved, cancellationToken));
        removed.Should().Be(1);

        // Re-attach, then delete the label entirely: it must vanish from the task.
        (await client.PutAsync($"/api/v1/tasks/{taskId}/labels/{labelId}", content: null, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await client.DeleteAsync($"/api/v1/labels/{labelId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);

        var task = await client.GetFromJsonAsync<JsonElement>($"/api/v1/tasks/{taskId}", cancellationToken);
        task.GetProperty("labels").EnumerateArray().Should().BeEmpty("label deletion detaches everywhere (FR-019)");
    }

    [Fact]
    public async Task Tasks_can_be_created_with_labels_attached()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, projectId, _) = await ArrangeAsync(cancellationToken);
        using var client = app.ClientFor(owner);
        var bug = await CreateLabelAsync(client, projectId, "bug2", "#00FF00", cancellationToken);
        var docs = await CreateLabelAsync(client, projectId, "docs2", null, cancellationToken);

        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Pre-labeled", labelIds = new[] { bug, docs } }, cancellationToken);

        created.StatusCode.Should().Be(HttpStatusCode.Created);
        var task = await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        task.GetProperty("labels").EnumerateArray().Should().HaveCount(2, "contract: create accepts labelIds");
    }
}
