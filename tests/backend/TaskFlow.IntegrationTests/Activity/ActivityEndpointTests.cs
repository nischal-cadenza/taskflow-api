using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Activity;

public class ActivityEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task History_lists_every_change_chronologically_with_actor_and_old_new_values()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync("Olive Owner", cancellationToken);
        var member = await app.RegisterUserAsync("Manny Member", cancellationToken);
        using var client = app.ClientFor(owner);

        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"History-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = member.Email }, cancellationToken)).EnsureSuccessStatusCode();
        var label = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/labels",
            new { name = "audit" }, cancellationToken);
        var labelId = (await label.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Audit me" }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
            new { status = "In Progress", priority = "High", dueDate = "2030-09-09", assigneeId = member.Id },
            cancellationToken)).EnsureSuccessStatusCode();
        (await client.PutAsync($"/api/v1/tasks/{taskId}/labels/{labelId}", content: null, cancellationToken))
            .EnsureSuccessStatusCode();
        (await client.DeleteAsync($"/api/v1/tasks/{taskId}/labels/{labelId}", cancellationToken))
            .EnsureSuccessStatusCode();

        var response = await client.GetAsync($"/api/v1/tasks/{taskId}/activity?pageSize=100", cancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var page = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        var items = page.GetProperty("items").EnumerateArray().ToList();

        items.Should().HaveCount(7, "Created + 4 field changes + LabelAdded + LabelRemoved (FR-024, SC-006)");
        items.First().GetProperty("type").GetString().Should().Be("Created", "US5-S1, chronological order (FR-025)");
        items.First().GetProperty("actor").GetProperty("displayName").GetString().Should().Be("Olive Owner");

        var timestamps = items.Select(i => i.GetProperty("occurredAtUtc").GetDateTime()).ToList();
        timestamps.Should().BeInAscendingOrder();

        JsonElement FieldEntry(string field) => items.Single(i =>
            i.GetProperty("type").GetString() == "FieldChanged"
            && i.GetProperty("field").GetString() == field);

        FieldEntry("Status").GetProperty("oldValue").GetString().Should().Be("To Do");
        FieldEntry("Status").GetProperty("newValue").GetString().Should().Be("In Progress");
        FieldEntry("Priority").GetProperty("oldValue").GetString().Should().Be("Medium");
        FieldEntry("Priority").GetProperty("newValue").GetString().Should().Be("High");
        FieldEntry("DueDate").GetProperty("oldValue").ValueKind.Should().Be(JsonValueKind.Null);
        FieldEntry("DueDate").GetProperty("newValue").GetString().Should().Be("2030-09-09");
        FieldEntry("Assignee").GetProperty("oldValue").ValueKind.Should().Be(JsonValueKind.Null);
        FieldEntry("Assignee").GetProperty("newValue").GetString().Should().Be("Manny Member",
            "assignee changes show display names (US5-S2)");

        items.Should().Contain(i => i.GetProperty("type").GetString() == "LabelAdded"
            && i.GetProperty("newValue").GetString() == "audit");
        items.Should().Contain(i => i.GetProperty("type").GetString() == "LabelRemoved"
            && i.GetProperty("oldValue").GetString() == "audit");

        page.GetProperty("totalCount").GetInt32().Should().Be(7);
    }

    [Fact]
    public async Task History_of_a_task_created_with_labels_still_starts_with_Created()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);

        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Labelled-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        var label = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/labels",
            new { name = "at-birth" }, cancellationToken);
        var labelId = (await label.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Born labelled", labelIds = new[] { labelId } }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var page = await client.GetFromJsonAsync<JsonElement>(
            $"/api/v1/tasks/{taskId}/activity", cancellationToken);
        var items = page.GetProperty("items").EnumerateArray().ToList();

        items.Should().HaveCount(2, "Created + LabelAdded");
        items.First().GetProperty("type").GetString().Should().Be("Created",
            "a task cannot be labelled before it exists (FR-025 chronological order)");
        items.Last().GetProperty("type").GetString().Should().Be("LabelAdded");
    }

    [Fact]
    public async Task History_is_paginated_and_concealed_from_non_members()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var stranger = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);
        using var strangerClient = app.ClientFor(stranger);

        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Paged-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Busy task" }, cancellationToken);
        var taskId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        for (var i = 1; i <= 4; i++)
        {
            (await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}",
                new { title = $"Busy task v{i}" }, cancellationToken)).EnsureSuccessStatusCode();
        }

        var page2 = await client.GetFromJsonAsync<JsonElement>(
            $"/api/v1/tasks/{taskId}/activity?page=2&pageSize=2", cancellationToken);
        page2.GetProperty("items").GetArrayLength().Should().Be(2);
        page2.GetProperty("totalCount").GetInt32().Should().Be(5, "Created + 4 title changes");
        page2.GetProperty("totalPages").GetInt32().Should().Be(3);

        (await strangerClient.GetAsync($"/api/v1/tasks/{taskId}/activity", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound, "US5-S4");
        (await app.Client.GetAsync($"/api/v1/tasks/{taskId}/activity", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }
}
