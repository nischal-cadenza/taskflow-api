using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Tasks;

public class TaskQueryEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    private sealed record Arrangement(TestUser Owner, TestUser Member, Guid ProjectId, Guid BugLabelId);

    /// <summary>
    /// Ten tasks with a deliberate spread (relative to today, T = today):
    /// A(To Do, Low, T+5, member, bug) · B(In Progress, High, T-3, member) ·
    /// C(Done, Critical, T-10, desc has "needle") · D(In Review, Medium, no due) ·
    /// E(To Do, Critical, T+1, bug) · F(In Progress, Medium, T-1) ·
    /// G(To Do, High, no due) · H(Done, Low, T+10) · I(To Do, Medium, T+30) ·
    /// J(In Progress, Low, T+2, member, bug)
    /// </summary>
    private async Task<Arrangement> ArrangeAsync(CancellationToken cancellationToken)
    {
        var owner = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var member = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(owner);
        var project = await client.PostAsJsonAsync("/api/v1/projects",
            new { name = $"Query-{Guid.NewGuid():N}" }, cancellationToken);
        var projectId = (await project.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        (await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/members",
            new { email = member.Email }, cancellationToken)).EnsureSuccessStatusCode();

        var label = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/labels",
            new { name = "bug" }, cancellationToken);
        var bugLabelId = (await label.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();

        var today = DateOnly.FromDateTime(DateTime.UtcNow);
        string Day(int offset) => today.AddDays(offset).ToString("yyyy-MM-dd");

        async Task<Guid> AddAsync(object payload)
        {
            var response = await client.PostAsJsonAsync($"/api/v1/projects/{projectId}/tasks", payload, cancellationToken);
            response.EnsureSuccessStatusCode();
            return (await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken)).GetProperty("id").GetGuid();
        }

        async Task SetStatusAsync(Guid id, string status)
            => (await client.PatchAsJsonAsync($"/api/v1/tasks/{id}", new { status }, cancellationToken))
                .EnsureSuccessStatusCode();

        await AddAsync(new { title = "Alpha searchable NEEDLE", priority = "Low", dueDate = Day(5), assigneeId = member.Id, labelIds = new[] { bugLabelId } });
        var b = await AddAsync(new { title = "Beta build", priority = "High", dueDate = Day(-3), assigneeId = member.Id });
        await SetStatusAsync(b, "In Progress");
        var c = await AddAsync(new { title = "Gamma", description = "hides a needle here", priority = "Critical", dueDate = Day(-10) });
        await SetStatusAsync(c, "Done");
        var d = await AddAsync(new { title = "Delta docs", priority = "Medium" });
        await SetStatusAsync(d, "In Review");
        await AddAsync(new { title = "Epsilon", priority = "Critical", dueDate = Day(1), labelIds = new[] { bugLabelId } });
        var f = await AddAsync(new { title = "Zeta zone", priority = "Medium", dueDate = Day(-1) });
        await SetStatusAsync(f, "In Progress");
        await AddAsync(new { title = "Eta effort", priority = "High" });
        var h = await AddAsync(new { title = "Theta theme", priority = "Low", dueDate = Day(10) });
        await SetStatusAsync(h, "Done");
        await AddAsync(new { title = "Iota item", priority = "Medium", dueDate = Day(30) });
        var j = await AddAsync(new { title = "Kappa keel", priority = "Low", dueDate = Day(2), assigneeId = member.Id, labelIds = new[] { bugLabelId } });
        await SetStatusAsync(j, "In Progress");

        return new Arrangement(owner, member, projectId, bugLabelId);
    }

    private async Task<JsonElement> QueryAsync(
        Arrangement arrangement, string queryString, CancellationToken cancellationToken)
    {
        using var client = app.ClientFor(arrangement.Owner);
        var response = await client.GetAsync(
            $"/api/v1/projects/{arrangement.ProjectId}/tasks{queryString}", cancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK, $"query '{queryString}' must succeed");
        return await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
    }

    private static List<string> Titles(JsonElement page)
        => [.. page.GetProperty("items").EnumerateArray().Select(t => t.GetProperty("title").GetString()!)];

    [Fact]
    public async Task Free_text_search_is_case_insensitive_over_title_and_description()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);

        var page = await QueryAsync(arrangement, "?search=needle", cancellationToken);

        Titles(page).Should().BeEquivalentTo(["Alpha searchable NEEDLE", "Gamma"], "FR-021");
    }

    [Fact]
    public async Task Filters_combine_with_AND_semantics()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);

        var page = await QueryAsync(arrangement,
            "?status=In%20Progress&priority=High", cancellationToken);

        Titles(page).Should().BeEquivalentTo(["Beta build"], "US4-S2");
    }

    [Fact]
    public async Task Assignee_label_and_due_range_filters_work()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);
        var today = DateOnly.FromDateTime(DateTime.UtcNow);

        var byAssignee = await QueryAsync(arrangement, $"?assigneeId={arrangement.Member.Id}", cancellationToken);
        Titles(byAssignee).Should().BeEquivalentTo(
            ["Alpha searchable NEEDLE", "Beta build", "Kappa keel"], "FR-020 assignee filter");

        var byLabel = await QueryAsync(arrangement, $"?labelId={arrangement.BugLabelId}", cancellationToken);
        Titles(byLabel).Should().BeEquivalentTo(
            ["Alpha searchable NEEDLE", "Epsilon", "Kappa keel"], "FR-020 label filter");

        var inRange = await QueryAsync(arrangement,
            $"?dueFrom={today.AddDays(-5):yyyy-MM-dd}&dueTo={today:yyyy-MM-dd}", cancellationToken);
        Titles(inRange).Should().BeEquivalentTo(["Beta build", "Zeta zone"], "FR-020 due range");
    }

    [Fact]
    public async Task Overdue_means_past_due_and_not_done()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);

        var page = await QueryAsync(arrangement, "?overdue=true", cancellationToken);

        Titles(page).Should().BeEquivalentTo(["Beta build", "Zeta zone"],
            "Gamma is past due but Done, so it is not overdue (US4-S3)");
    }

    [Fact]
    public async Task Sorting_by_due_date_puts_missing_dates_last_and_priority_sorts_by_rank()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);

        var byDue = await QueryAsync(arrangement, "?sortBy=dueDate&sortDir=asc&pageSize=100", cancellationToken);
        var dueTitles = Titles(byDue);
        dueTitles.First().Should().Be("Gamma", "earliest due date first (US4-S4)");
        dueTitles.TakeLast(2).Should().BeEquivalentTo(["Delta docs", "Eta effort"],
            "tasks without a due date sort last (FR-022)");

        var byPriority = await QueryAsync(arrangement, "?sortBy=priority&sortDir=desc&pageSize=100", cancellationToken);
        var first = byPriority.GetProperty("items").EnumerateArray().First();
        var last = byPriority.GetProperty("items").EnumerateArray().Last();
        first.GetProperty("priority").GetString().Should().Be("Critical",
            "priority sorts by rank, not alphabetically (FR-022)");
        last.GetProperty("priority").GetString().Should().Be("Low");
    }

    [Fact]
    public async Task Default_order_is_newest_first()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);

        var page = await QueryAsync(arrangement, "", cancellationToken);

        Titles(page).First().Should().Be("Kappa keel", "created last (FR-022 default)");
    }

    [Fact]
    public async Task Pagination_envelope_is_correct_and_out_of_range_pages_are_empty()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);

        var page2 = await QueryAsync(arrangement, "?pageSize=3&page=2", cancellationToken);
        page2.GetProperty("items").GetArrayLength().Should().Be(3);
        page2.GetProperty("page").GetInt32().Should().Be(2);
        page2.GetProperty("pageSize").GetInt32().Should().Be(3);
        page2.GetProperty("totalCount").GetInt32().Should().Be(10);
        page2.GetProperty("totalPages").GetInt32().Should().Be(4);

        var beyond = await QueryAsync(arrangement, "?page=99", cancellationToken);
        beyond.GetProperty("items").GetArrayLength().Should().Be(0, "US4-S6");
        beyond.GetProperty("totalCount").GetInt32().Should().Be(10);

        var capped = await QueryAsync(arrangement, "?pageSize=500", cancellationToken);
        capped.GetProperty("pageSize").GetInt32().Should().Be(100, "pageSize caps at 100 (FR-023)");
    }

    [Theory]
    [InlineData("?status=Bogus", "status", "To Do")]
    [InlineData("?priority=Sneaky", "priority", "Critical")]
    [InlineData("?sortBy=hacker", "sortBy", "dueDate")]
    [InlineData("?sortDir=sideways", "sortDir", "asc")]
    public async Task Unknown_filter_values_return_400_listing_the_allowed_set(
        string query, string field, string expectedInMessage)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var arrangement = await ArrangeAsync(cancellationToken);
        using var client = app.ClientFor(arrangement.Owner);

        var response = await client.GetAsync(
            $"/api/v1/projects/{arrangement.ProjectId}/tasks{query}", cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        ProblemJson.ErrorsFor(problem, field).Should().Contain(m => m.Contains(expectedInMessage),
            "unknown values must list the allowed set (Edge Cases)");
    }
}
