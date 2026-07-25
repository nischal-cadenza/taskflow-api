using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Tasks;

public class AssignedToMeEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task The_view_spans_the_callers_projects_and_carries_a_project_reference()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var me = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var myClient = app.ClientFor(me);

        async Task<Guid> ProjectWithMeAsync(string name)
        {
            var created = await ownerClient.PostAsJsonAsync("/api/v1/projects", new { name }, cancellationToken);
            var id = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
            (await ownerClient.PostAsJsonAsync($"/api/v1/projects/{id}/members",
                new { email = me.Email }, cancellationToken)).EnsureSuccessStatusCode();
            return id;
        }

        var alpha = await ProjectWithMeAsync($"Alpha-{Guid.NewGuid():N}");
        var beta = await ProjectWithMeAsync($"Beta-{Guid.NewGuid():N}");

        foreach (var (projectId, title) in new[] { (alpha, "A1"), (alpha, "A2"), (beta, "B1") })
        {
            (await ownerClient.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
                new { title, assigneeId = me.Id }, cancellationToken)).EnsureSuccessStatusCode();
        }

        // A task assigned to someone else must not appear.
        (await ownerClient.PostAsJsonAsync($"/api/v1/projects/{alpha}/tasks",
            new { title = "Not mine", assigneeId = owner.Id }, cancellationToken)).EnsureSuccessStatusCode();

        var mine = await myClient.GetFromJsonAsync<JsonElement>(
            "/api/v1/tasks/assigned-to-me?pageSize=100", cancellationToken);

        var items = mine.GetProperty("items").EnumerateArray().ToList();
        items.Select(t => t.GetProperty("title").GetString())
            .Should().BeEquivalentTo(["A1", "A2", "B1"], "US4-S7");
        items.Should().OnlyContain(t => t.GetProperty("project").GetProperty("name").GetString() != null,
            "each item carries its project reference (contract)");
        items.Select(t => t.GetProperty("project").GetProperty("id").GetGuid())
            .Distinct().Should().BeEquivalentTo([alpha, beta]);
    }

    [Fact]
    public async Task Filters_apply_and_admins_see_only_their_own_assignments()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var me = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var admin = await app.RegisterAdminAsync(cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var myClient = app.ClientFor(me);
        using var adminClient = app.ClientFor(admin);

        var created = await ownerClient.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Mine-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        (await ownerClient.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = me.Email }, cancellationToken)).EnsureSuccessStatusCode();

        var t1 = await ownerClient.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Open one", assigneeId = me.Id }, cancellationToken);
        t1.EnsureSuccessStatusCode();
        var t2 = await ownerClient.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Done one", assigneeId = me.Id }, cancellationToken);
        var doneId = (await t2.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        (await ownerClient.PatchAsJsonAsync($"/api/v1/tasks/{doneId}",
            new { status = "Done" }, cancellationToken)).EnsureSuccessStatusCode();

        var open = await myClient.GetFromJsonAsync<JsonElement>(
            "/api/v1/tasks/assigned-to-me?status=To%20Do", cancellationToken);
        open.GetProperty("items").EnumerateArray()
            .Select(t => t.GetProperty("title").GetString())
            .Should().BeEquivalentTo(["Open one"], "the same filters apply (clarification 1)");

        var adminView = await adminClient.GetFromJsonAsync<JsonElement>(
            "/api/v1/tasks/assigned-to-me?pageSize=100", cancellationToken);
        adminView.GetProperty("totalCount").GetInt32().Should().Be(0,
            "assigned-to-me is about the caller's assignments, even for Admins");

        (await app.Client.GetAsync("/api/v1/tasks/assigned-to-me", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }
}
