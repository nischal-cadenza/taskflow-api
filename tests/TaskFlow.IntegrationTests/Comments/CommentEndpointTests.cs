using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Comments;

public class CommentEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    private async Task<(TestUser Owner, TestUser Member, Guid ProjectId, Guid TaskId)> ArrangeAsync(
        CancellationToken cancellationToken)
    {
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var member = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);
        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Comments-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = member.Email }, cancellationToken)).EnsureSuccessStatusCode();
        var task = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
            new { title = "Discussed" }, cancellationToken);
        var taskId = (await task.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        return (owner, member, projectId, taskId);
    }

    [Fact]
    public async Task Members_comment_and_the_list_reads_oldest_first_with_authors()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, member, _, taskId) = await ArrangeAsync(cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var memberClient = app.ClientFor(member);

        var first = await ownerClient.PostAsJsonAsync($"/api/v1/tasks/{taskId}/comments",
            new { body = "First!" }, cancellationToken);
        first.StatusCode.Should().Be(HttpStatusCode.Created);
        var second = await memberClient.PostAsJsonAsync($"/api/v1/tasks/{taskId}/comments",
            new { body = "Second." }, cancellationToken);
        second.StatusCode.Should().Be(HttpStatusCode.Created);

        var list = await ownerClient.GetFromJsonAsync<JsonElement>(
            $"/api/v1/tasks/{taskId}/comments", cancellationToken);
        var items = list.GetProperty("items").EnumerateArray().ToList();
        items.Should().HaveCount(2);
        items[0].GetProperty("body").GetString().Should().Be("First!", "oldest first (FR-016)");
        items[0].GetProperty("author").GetProperty("id").GetGuid().Should().Be(owner.Id);
        items[1].GetProperty("body").GetString().Should().Be("Second.");
        items[0].GetProperty("isEdited").GetBoolean().Should().BeFalse();
    }

    [Theory]
    [InlineData("")]
    [InlineData(null)]
    public async Task Comment_body_validation_returns_400(string? body)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, _, taskId) = await ArrangeAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var response = await client.PostAsJsonAsync($"/api/v1/tasks/{taskId}/comments",
            new { body }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        ProblemJson.ErrorsFor(problem, "body").Should().NotBeEmpty();
    }

    [Fact]
    public async Task Only_the_author_can_edit_a_comment_and_editing_marks_it_edited()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, member, _, taskId) = await ArrangeAsync(cancellationToken);
        var admin = await app.RegisterAdminAsync(cancellationToken);
        using var memberClient = app.ClientFor(member);
        using var ownerClient = app.ClientFor(owner);
        using var adminClient = app.ClientFor(admin);

        var created = await memberClient.PostAsJsonAsync($"/api/v1/tasks/{taskId}/comments",
            new { body = "Original text" }, cancellationToken);
        var commentId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var edited = await memberClient.PatchAsJsonAsync($"/api/v1/comments/{commentId}",
            new { body = "Edited text" }, cancellationToken);
        edited.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await edited.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        body.GetProperty("body").GetString().Should().Be("Edited text");
        body.GetProperty("isEdited").GetBoolean().Should().BeTrue("US3-S2");

        (await ownerClient.PatchAsJsonAsync($"/api/v1/comments/{commentId}",
            new { body = "Owner takeover" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden, "edit is author-only (FR-017)");
        (await adminClient.PatchAsJsonAsync($"/api/v1/comments/{commentId}",
            new { body = "Admin takeover" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden, "even Admins cannot edit others' comments (FR-017)");
    }

    [Fact]
    public async Task Deletion_is_allowed_for_author_owner_and_admin_but_not_other_members()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, member, projectId, taskId) = await ArrangeAsync(cancellationToken);
        var admin = await app.RegisterAdminAsync(cancellationToken);
        var bystander = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var memberClient = app.ClientFor(member);
        using var adminClient = app.ClientFor(admin);
        using var bystanderClient = app.ClientFor(bystander);
        (await ownerClient.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = bystander.Email }, cancellationToken)).EnsureSuccessStatusCode();

        async Task<Guid> PostCommentAsync()
        {
            var created = await memberClient.PostAsJsonAsync($"/api/v1/tasks/{taskId}/comments",
                new { body = "Deletable" }, cancellationToken);
            return (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        }

        var byAuthor = await PostCommentAsync();
        var byOwner = await PostCommentAsync();
        var byAdmin = await PostCommentAsync();
        var protectedOne = await PostCommentAsync();

        (await bystanderClient.DeleteAsync($"/api/v1/comments/{protectedOne}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden, "plain members cannot delete others' comments");
        (await memberClient.DeleteAsync($"/api/v1/comments/{byAuthor}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent, "author");
        (await ownerClient.DeleteAsync($"/api/v1/comments/{byOwner}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent, "project owner");
        (await adminClient.DeleteAsync($"/api/v1/comments/{byAdmin}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NoContent, "Admin");
    }

    [Fact]
    public async Task Comments_are_concealed_from_non_members()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, _, _, taskId) = await ArrangeAsync(cancellationToken);
        var stranger = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var ownerClient = app.ClientFor(owner);
        using var strangerClient = app.ClientFor(stranger);

        var created = await ownerClient.PostAsJsonAsync($"/api/v1/tasks/{taskId}/comments",
            new { body = "Secret" }, cancellationToken);
        var commentId = (await created.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        (await strangerClient.GetAsync($"/api/v1/tasks/{taskId}/comments", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await strangerClient.PostAsJsonAsync($"/api/v1/tasks/{taskId}/comments",
            new { body = "Intrusion" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await strangerClient.DeleteAsync($"/api/v1/comments/{commentId}", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
