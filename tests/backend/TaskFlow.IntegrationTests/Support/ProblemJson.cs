using System.Text.Json;
using FluentAssertions;

namespace TaskFlow.IntegrationTests.Support;

/// <summary>Assertion helpers for RFC 9457 problem+json bodies.</summary>
public static class ProblemJson
{
    public static async Task<JsonElement> ReadAsync(HttpResponseMessage response, CancellationToken cancellationToken)
    {
        response.Content.Headers.ContentType?.MediaType.Should().Be(
            "application/problem+json", "every error must use the problem details shape (FR-027)");
        var body = await response.Content.ReadAsStringAsync(cancellationToken);
        return JsonDocument.Parse(body).RootElement;
    }

    /// <summary>Field-error messages for a field, matched case-insensitively.</summary>
    public static string[] ErrorsFor(JsonElement problem, string field)
    {
        problem.TryGetProperty("errors", out var errors).Should().BeTrue(
            $"a validation problem must carry field errors (looking for '{field}')");
        foreach (var property in errors.EnumerateObject())
        {
            if (string.Equals(property.Name, field, StringComparison.OrdinalIgnoreCase))
            {
                return [.. property.Value.EnumerateArray().Select(e => e.GetString()!)];
            }
        }

        return [];
    }
}
