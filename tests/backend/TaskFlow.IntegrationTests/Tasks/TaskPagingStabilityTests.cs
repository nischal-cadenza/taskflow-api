using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Tasks;

/// <summary>
/// Paging is only trustworthy if the sort is a total order. Where a sort key
/// ties, PostgreSQL is free to order the tied rows differently per query, so a
/// paged read can hand back the same task twice and never show another at all
/// — the load-more surfaces in the client page exactly this way (FR-023).
/// </summary>
public class TaskPagingStabilityTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    private const int TaskCount = 24;
    private const int PageSize = 5;

    private async Task<(TestUser Owner, Guid ProjectId)> ArrangeTiedTasksAsync(CancellationToken cancellationToken)
    {
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);

        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Paging-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken))
            .GetProperty("id").GetGuid();

        // Every task shares one due date, one priority, and one title, so every
        // sort key below is entirely tied and only a tiebreaker can order them.
        var sharedDueDate = DateOnly.FromDateTime(DateTime.UtcNow).AddDays(7).ToString("yyyy-MM-dd");
        for (var i = 0; i < TaskCount; i++)
        {
            (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks",
                new { title = "Tied title", priority = "Medium", dueDate = sharedDueDate },
                cancellationToken)).EnsureSuccessStatusCode();
        }

        return (owner, projectId);
    }

    [Theory]
    [InlineData("dueDate", "asc")]
    [InlineData("dueDate", "desc")]
    [InlineData("title", "asc")]
    [InlineData("priority", "desc")]
    [InlineData("createdAt", "desc")]
    public async Task Paging_a_fully_tied_sort_returns_every_task_exactly_once(string sortBy, string sortDir)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, projectId) = await ArrangeTiedTasksAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var seen = new List<Guid>();
        for (var page = 1; page <= (TaskCount / PageSize) + 1; page++)
        {
            var response = await client.GetFromJsonAsync<JsonElement>(
                $"/api/v1/projects/{projectId}/tasks?sortBy={sortBy}&sortDir={sortDir}&page={page}&pageSize={PageSize}",
                cancellationToken);
            seen.AddRange(response.GetProperty("items").EnumerateArray()
                .Select(t => t.GetProperty("id").GetGuid()));
        }

        seen.Should().OnlyHaveUniqueItems(
            "a task must never be handed back twice while paging a tied sort");
        seen.Should().HaveCount(TaskCount,
            "every task must be reachable — a tie that reorders between pages hides some entirely");
    }

    [Fact]
    public async Task Repeating_the_same_tied_page_returns_the_same_tasks()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var (owner, projectId) = await ArrangeTiedTasksAsync(cancellationToken);
        using var client = app.ClientFor(owner);

        var url = $"/api/v1/projects/{projectId}/tasks?sortBy=dueDate&sortDir=asc&page=2&pageSize={PageSize}";
        var first = await client.GetFromJsonAsync<JsonElement>(url, cancellationToken);
        var again = await client.GetFromJsonAsync<JsonElement>(url, cancellationToken);

        Ids(first).Should().Equal(Ids(again), "the same page must be stable across reads");

        static Guid[] Ids(JsonElement page)
            => [.. page.GetProperty("items").EnumerateArray().Select(t => t.GetProperty("id").GetGuid())];
    }
}
