using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Authorization;

/// <summary>
/// Implements the contract's authorization matrix (SC-005). "Concealment"
/// means 404 without confirming existence (FR-009); Admin passes every row
/// without membership (FR-004 full-participant clarification).
/// </summary>
public class AuthorizationMatrixTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    private async Task<(TestUser Owner, TestUser Member, Guid ProjectId, Guid TaskId)> ArrangeProjectAsync(
        CancellationToken cancellationToken)
    {
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var member = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);
        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Matrix-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = member.Email }, cancellationToken)).EnsureSuccessStatusCode();
        var task = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Matrix task" }, cancellationToken);
        var taskId = (await task.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        return (owner, member, projectId, taskId);
    }

    [Fact]
    public async Task Anonymous_callers_get_401_on_every_protected_route()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (_, _, projectId, taskId) = await ArrangeProjectAsync(cancellationToken);

        (string Method, string Url)[] routes =
        [
            ("GET", "/api/v1/users/me"),
            ("GET", "/api/v1/users"),
            ("GET", "/api/v1/projects"),
            ("GET", $"/api/v1/projects/{projectId}"),
            ("PATCH", $"/api/v1/projects/{projectId}"),
            ("DELETE", $"/api/v1/projects/{projectId}"),
            ("GET", $"/api/v1/projects/{projectId}/members"),
            ("POST", $"/api/v1/projects/{projectId}/members"),
            ("POST", $"/api/v1/projects/{projectId}/tasks"),
            ("GET", $"/api/v1/tasks/{taskId}"),
            ("PATCH", $"/api/v1/tasks/{taskId}"),
            ("DELETE", $"/api/v1/tasks/{taskId}"),
        ];

        foreach (var (method, url) in routes)
        {
            using var request = new HttpRequestMessage(new HttpMethod(method), url);
            if (method is "POST" or "PATCH")
            {
                request.Content = JsonContent.Create(new { });
            }

            var response = await app.Client.SendAsync(request, cancellationToken);
            response.StatusCode.Should().Be(HttpStatusCode.Unauthorized,
                $"{method} {url} must refuse anonymous callers (FR-003)");
        }
    }

    [Fact]
    public async Task Non_members_get_404_concealment_on_every_project_scoped_route()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (_, _, projectId, taskId) = await ArrangeProjectAsync(cancellationToken);
        var stranger = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(stranger);

        (await client.GetAsync($"/api/v1/projects/{projectId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.PatchAsJsonAsync($"/api/v1/projects/{projectId}", new { name = "Taken" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.DeleteAsync($"/api/v1/projects/{projectId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.GetAsync($"/api/v1/projects/{projectId}/members", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = stranger.Email }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Sneaky" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.GetAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}", new { title = "Hijack" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await client.DeleteAsync($"/api/v1/tasks/{taskId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Plain_members_get_403_on_owner_only_operations()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (_, member, projectId, _) = await ArrangeProjectAsync(cancellationToken);
        var third = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(member);

        (await client.PatchAsJsonAsync($"/api/v1/projects/{projectId}", new { name = "Renamed" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden, "US2-S5");
        (await client.DeleteAsync($"/api/v1/projects/{projectId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = third.Email }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await client.DeleteAsync($"/api/v1/projects/{projectId}/members/{member.Id}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Admins_view_manage_and_author_in_projects_they_do_not_belong_to()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (_, member, projectId, taskId) = await ArrangeProjectAsync(cancellationToken);
        var admin = await app.RegisterAdminAsync(cancellationToken);
        using var client = app.ClientFor(admin);

        // View
        (await client.GetAsync($"/api/v1/projects/{projectId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.OK, "US2-S2");
        (await client.GetAsync($"/api/v1/projects/{projectId}/members", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.OK);
        var list = await client.GetFromJsonAsync<JsonElement>("/api/v1/projects?pageSize=100", cancellationToken);
        list.GetProperty("items").EnumerateArray()
            .Should().Contain(p => p.GetProperty("id").GetGuid() == projectId, "Admins see all projects (FR-009)");

        // Manage
        (await client.PatchAsJsonAsync($"/api/v1/projects/{projectId}",
            new { description = "Admin annotated" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.OK);

        // Author content
        var created = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Admin-authored", assigneeId = member.Id }, cancellationToken);
        created.StatusCode.Should().Be(HttpStatusCode.Created, "Admins are full participants (FR-004)");

        // Modify an existing task
        (await client.PatchAsJsonAsync($"/api/v1/tasks/{taskId}", new { status = "Done" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
