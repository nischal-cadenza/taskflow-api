using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using TaskFlow.Domain;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Users;

public class UserAdminEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task Only_admins_can_list_users()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var admin = await app.RegisterAdminAsync(cancellationToken);
        var member = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var adminClient = app.ClientFor(admin);
        using var memberClient = app.ClientFor(member);

        var list = await adminClient.GetAsync("/api/v1/users?pageSize=100", cancellationToken);
        list.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await list.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        body.GetProperty("items").EnumerateArray()
            .Should().Contain(u => u.GetProperty("id").GetGuid() == member.Id, "FR-005");
        body.GetProperty("totalCount").GetInt32().Should().BeGreaterThanOrEqualTo(2);

        (await memberClient.GetAsync("/api/v1/users", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden, "US2-S6");
    }

    [Fact]
    public async Task Role_changes_take_effect_on_the_users_next_request_without_a_new_token()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var admin = await app.RegisterAdminAsync(cancellationToken);
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var adminClient = app.ClientFor(admin);
        using var userClient = app.ClientFor(user);

        // As a Member, listing users is forbidden.
        (await userClient.GetAsync("/api/v1/users", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden);

        var promote = await adminClient.PutAsJsonAsync($"/api/v1/users/{user.Id}/role",
            new { role = "Admin" }, cancellationToken);
        promote.StatusCode.Should().Be(HttpStatusCode.OK);
        (await promote.Content.ReadFromJsonAsync<JsonElement>(cancellationToken))
            .GetProperty("role").GetString().Should().Be("Admin");

        // Same token, next request: now an Admin (US2-S3 — roles are read from
        // the database per request, not from token claims).
        (await userClient.GetAsync("/api/v1/users", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.OK,
                "the promotion must take effect immediately with the existing token");

        var demote = await adminClient.PutAsJsonAsync($"/api/v1/users/{user.Id}/role",
            new { role = "Member" }, cancellationToken);
        demote.StatusCode.Should().Be(HttpStatusCode.OK);
        (await userClient.GetAsync("/api/v1/users", cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.Forbidden, "the demotion is equally immediate");
    }

    [Fact]
    public async Task Changing_the_role_of_an_unknown_user_returns_404_and_bad_roles_400()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var admin = await app.RegisterAdminAsync(cancellationToken);
        using var client = app.ClientFor(admin);

        (await client.PutAsJsonAsync($"/api/v1/users/{Guid.CreateVersion7()}/role",
            new { role = "Admin" }, cancellationToken))
            .StatusCode.Should().Be(HttpStatusCode.NotFound);

        var bad = await client.PutAsJsonAsync($"/api/v1/users/{admin.Id}/role",
            new { role = "Overlord" }, cancellationToken);
        bad.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(bad, cancellationToken);
        ProblemJson.ErrorsFor(problem, "role").Should().Contain(m => m.Contains("Admin") && m.Contains("Member"));

        var ordinal = await client.PutAsJsonAsync($"/api/v1/users/{admin.Id}/role",
            new { role = "1" }, cancellationToken);
        ordinal.StatusCode.Should().Be(HttpStatusCode.BadRequest,
            "the contract's role names are the only accepted values, not enum ordinals");
    }

    [Fact]
    public async Task Demoting_the_last_remaining_admin_is_refused()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var admin = await app.RegisterAdminAsync(cancellationToken);

        // Force this database into a single-admin state (tests share the class DB).
        await app.WithDbAsync(async db =>
        {
            var others = await db.Users
                .Where(u => u.Role == UserRole.Admin && u.Id != admin.Id)
                .ToListAsync(cancellationToken);
            foreach (var other in others)
            {
                other.Role = UserRole.Member;
            }

            return await db.SaveChangesAsync(cancellationToken);
        });

        using var client = app.ClientFor(admin);
        var response = await client.PutAsJsonAsync($"/api/v1/users/{admin.Id}/role",
            new { role = "Member" }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Conflict, "US2-S4, FR-005");
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        problem.GetProperty("detail").GetString().Should().Contain("Admin");
    }
}
