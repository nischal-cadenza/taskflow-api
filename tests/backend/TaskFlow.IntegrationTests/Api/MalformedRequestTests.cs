using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Api;

/// <summary>
/// A request the platform cannot read is the caller's mistake, so it must be
/// answered 400 in the RFC 9457 shape — never 500, which would also log every
/// piece of client garbage as a server fault (constitution VI, FR-027).
/// </summary>
public class MalformedRequestTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    private static StringContent Json(string body)
        => new(body, Encoding.UTF8, "application/json");

    [Theory]
    [InlineData("{not json")]
    [InlineData("")]
    [InlineData("[]")]
    [InlineData("\"a string\"")]
    [InlineData("""{"email":123,"password":true}""")]
    public async Task Unreadable_login_bodies_are_answered_400(string body)
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        var response = await app.Client.PostAsync("/api/v1/auth/login", Json(body), cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest,
            "a body the platform cannot read is a client error, not a server fault");
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        problem.GetProperty("status").GetInt32().Should().Be(400);
        problem.TryGetProperty("traceId", out _).Should().BeTrue();
    }

    [Fact]
    public async Task Unreadable_authenticated_bodies_are_answered_400_not_500()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(user);

        var response = await client.PostAsync("/api/v1/projects", Json("{oops"), cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        await ProblemJson.ReadAsync(response, cancellationToken);
    }

    [Fact]
    public async Task An_unreadable_body_never_leaks_internal_detail()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        var response = await app.Client.PostAsync("/api/v1/auth/login", Json("{nope"), cancellationToken);
        var raw = await response.Content.ReadAsStringAsync(cancellationToken);

        raw.Should().NotContainAny(
            ["System.", "Microsoft.", "Npgsql", "at TaskFlow", "JsonReaderException", "Stack"]);
    }

    [Theory]
    [InlineData("page=abc")]
    [InlineData("pageSize=abc")]
    [InlineData("pageSize=99999999999999999999")]
    public async Task Unreadable_paging_values_are_answered_400_in_the_problem_shape(string query)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(user);

        var response = await client.GetAsync($"/api/v1/projects?{query}", cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest,
            "a query value the platform cannot read is a client error");
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        problem.GetProperty("status").GetInt32().Should().Be(400);
        problem.TryGetProperty("traceId", out _).Should().BeTrue();
    }

    [Theory]
    [InlineData("page=-1&pageSize=0")]
    [InlineData("page=0&pageSize=1000")]
    [InlineData("unknownParameter=whatever")]
    public async Task Readable_but_out_of_range_paging_is_clamped_not_rejected(string query)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var client = app.ClientFor(user);

        var response = await client.GetAsync($"/api/v1/projects?{query}", cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK,
            "values the platform can read are normalized, and unknown parameters are ignored");
        var page = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        page.GetProperty("page").GetInt32().Should().BeGreaterThanOrEqualTo(1);
        page.GetProperty("pageSize").GetInt32().Should().BeInRange(1, 100);
    }

    [Fact]
    public async Task A_wrong_content_type_is_answered_415_not_500()
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        var content = new StringContent("email=a&password=b", Encoding.UTF8);
        content.Headers.ContentType = new MediaTypeHeaderValue("application/x-www-form-urlencoded");
        var response = await app.Client.PostAsync("/api/v1/auth/login", content, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.UnsupportedMediaType);
    }
}
