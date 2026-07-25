using System.Net.Http.Json;
using System.Text.Json;
using TaskFlow.IntegrationTests.Support;

namespace TaskFlow.IntegrationTests.Smoke;

/// <summary>
/// Constitution VI requires the OpenAPI document to describe every response
/// shape. The web client (feature 002) generates its typed API client from
/// this document, so missing response schemas are a contract defect: this
/// suite pins success-response schemas for every endpoint the client consumes.
/// </summary>
[Trait("Category", "Smoke")]
public class OpenApiResponseSchemaTests(ApiFixture app) : IClassFixture<ApiFixture>
{
    [Fact]
    public async Task Response_dto_components_are_described()
    {
        var document = await LoadDocumentAsync();

        var schemas = document.GetProperty("components").GetProperty("schemas");
        foreach (var name in new[]
                 {
                     "AuthResponse", "UserDto", "ProjectDto", "MemberDto",
                     "TaskDto", "LabelDto", "CommentDto", "ActivityDto",
                 })
        {
            schemas.TryGetProperty(name, out _).Should()
                .BeTrue($"components.schemas must describe {name} (Constitution VI)");
        }
    }

    [Fact]
    public async Task Success_responses_declare_json_schemas()
    {
        var document = await LoadDocumentAsync();

        // Single-resource responses.
        GetJsonSchema(document, "/api/v1/auth/login", "post", "200").Should().NotBeNull();
        GetJsonSchema(document, "/api/v1/auth/register", "post", "201").Should().NotBeNull();
        GetJsonSchema(document, "/api/v1/users/me", "get", "200").Should().NotBeNull();
        GetJsonSchema(document, "/api/v1/projects/{projectId}", "get", "200").Should().NotBeNull();
        GetJsonSchema(document, "/api/v1/tasks/{taskId}", "get", "200").Should().NotBeNull();
        GetJsonSchema(document, "/api/v1/tasks/{taskId}", "patch", "200").Should().NotBeNull();
        GetJsonSchema(document, "/api/v1/projects/{projectId}/tasks", "post", "201").Should().NotBeNull();

        // Paged list responses resolve to the envelope (items + totalCount).
        foreach (var (path, verb) in new[]
                 {
                     ("/api/v1/projects", "get"),
                     ("/api/v1/projects/{projectId}/tasks", "get"),
                     ("/api/v1/projects/{projectId}/members", "get"),
                     ("/api/v1/projects/{projectId}/labels", "get"),
                     ("/api/v1/tasks/{taskId}/comments", "get"),
                     ("/api/v1/tasks/{taskId}/activity", "get"),
                     ("/api/v1/tasks/assigned-to-me", "get"),
                 })
        {
            var schema = GetJsonSchema(document, path, verb, "200");
            schema.Should().NotBeNull($"{verb.ToUpperInvariant()} {path} must describe its 200 body");

            var resolved = Resolve(document, schema!.Value);
            var properties = resolved.GetProperty("properties");
            properties.TryGetProperty("items", out _).Should()
                .BeTrue($"{path} 200 must be the paged envelope");
            properties.TryGetProperty("totalCount", out _).Should()
                .BeTrue($"{path} 200 must expose the true total (FR-023 pagination metadata)");
        }
    }

    private async Task<JsonElement> LoadDocumentAsync()
    {
        var cancellationToken = TestContext.Current.CancellationToken;
        return await app.Client.GetFromJsonAsync<JsonElement>("/openapi/v1.json", cancellationToken);
    }

    private static JsonElement? GetJsonSchema(JsonElement document, string path, string verb, string status)
    {
        if (!document.GetProperty("paths").TryGetProperty(path, out var pathItem)) return null;
        if (!pathItem.TryGetProperty(verb, out var operation)) return null;
        if (!operation.TryGetProperty("responses", out var responses)) return null;
        if (!responses.TryGetProperty(status, out var response)) return null;
        if (!response.TryGetProperty("content", out var content)) return null;
        if (!content.TryGetProperty("application/json", out var json)) return null;
        return json.TryGetProperty("schema", out var schema) ? schema : null;
    }

    private static JsonElement Resolve(JsonElement document, JsonElement schema)
    {
        if (!schema.TryGetProperty("$ref", out var reference)) return schema;

        var name = reference.GetString()!.Split('/')[^1];
        return document.GetProperty("components").GetProperty("schemas").GetProperty(name);
    }
}
