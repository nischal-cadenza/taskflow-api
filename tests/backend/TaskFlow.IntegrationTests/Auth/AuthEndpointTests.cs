using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Auth;

public class AuthEndpointTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task Register_returns_201_with_member_role_and_never_echoes_the_password()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var email = $"reg-{Guid.NewGuid():N}@taskflow.test";

        var response = await app.Client.PostAsJsonAsync("/api/v1/auth/register",
            new { email, displayName = "Regina Register", password = ApiFixture.DefaultPassword },
            cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Created);
        var raw = await response.Content.ReadAsStringAsync(cancellationToken);
        raw.Should().NotContainEquivalentOf("password", "credentials must never be echoed (FR-006)");
        var user = JsonDocument.Parse(raw).RootElement;
        user.GetProperty("email").GetString().Should().Be(email);
        user.GetProperty("displayName").GetString().Should().Be("Regina Register");
        user.GetProperty("role").GetString().Should().Be("Member", "new registrations are Members (FR-004)");
        user.GetProperty("createdAtUtc").GetDateTime().Should().BeAfter(DateTime.UtcNow.AddMinutes(-5));
    }

    [Fact]
    public async Task Register_with_a_duplicate_email_returns_409_case_insensitively()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var email = $"dup-{Guid.NewGuid():N}@taskflow.test";
        var first = await app.Client.PostAsJsonAsync("/api/v1/auth/register",
            new { email, displayName = "First", password = ApiFixture.DefaultPassword }, cancellationToken);
        first.StatusCode.Should().Be(HttpStatusCode.Created);

        var duplicate = await app.Client.PostAsJsonAsync("/api/v1/auth/register",
            new { email = email.ToUpperInvariant(), displayName = "Second", password = ApiFixture.DefaultPassword },
            cancellationToken);

        duplicate.StatusCode.Should().Be(HttpStatusCode.Conflict);
        var problem = await ProblemJson.ReadAsync(duplicate, cancellationToken);
        problem.GetProperty("status").GetInt32().Should().Be(409);
    }

    [Theory]
    [InlineData("not-an-email", "Valid Name", "Passw0rd!ok", "email")]
    [InlineData("ok@taskflow.test", "Valid Name", "short", "password")]
    [InlineData("ok@taskflow.test", "", "Passw0rd!ok", "displayName")]
    public async Task Register_validation_failures_return_400_naming_the_field(
        string email, string displayName, string password, string expectedField)
    {
        var cancellationToken = TestContext.Current.CancellationToken;

        var response = await app.Client.PostAsJsonAsync("/api/v1/auth/register",
            new { email = $"{Guid.NewGuid():N}-{email}", displayName, password }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        ProblemJson.ErrorsFor(problem, expectedField).Should().NotBeEmpty(
            $"the offending field '{expectedField}' must be named (FR-027)");
    }

    [Fact]
    public async Task Login_returns_a_token_with_expiry_and_the_user()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);

        var response = await app.Client.PostAsJsonAsync("/api/v1/auth/login",
            new { email = user.Email, password = user.Password }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(cancellationToken);
        body.GetProperty("accessToken").GetString().Should().NotBeNullOrWhiteSpace();
        body.GetProperty("expiresAtUtc").GetDateTime().Should().BeAfter(DateTime.UtcNow.AddMinutes(30),
            "the token lifetime is a documented period (FR-002)");
        body.GetProperty("user").GetProperty("id").GetGuid().Should().Be(user.Id);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task Login_with_bad_credentials_returns_401(bool knownEmail)
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        var email = knownEmail ? user.Email : $"ghost-{Guid.NewGuid():N}@taskflow.test";

        var response = await app.Client.PostAsJsonAsync("/api/v1/auth/login",
            new { email, password = "Wrong-passw0rd!" }, cancellationToken);

        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        var problem = await ProblemJson.ReadAsync(response, cancellationToken);
        problem.GetProperty("detail").GetString().Should().NotContain("hash");
    }

    [Fact]
    public async Task Me_returns_the_current_user_and_requires_authentication()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        var user = await app.RegisterUserAsync(cancellationToken: cancellationToken);
        using var authed = app.ClientFor(user);

        var me = await authed.GetFromJsonAsync<JsonElement>("/api/v1/users/me", cancellationToken);
        me.GetProperty("id").GetGuid().Should().Be(user.Id);
        me.GetProperty("email").GetString().Should().Be(user.Email);

        var anonymous = await app.Client.GetAsync("/api/v1/users/me", cancellationToken);
        anonymous.StatusCode.Should().Be(HttpStatusCode.Unauthorized, "FR-003");
    }
}
