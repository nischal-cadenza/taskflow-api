using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace TaskFlow.Api.Infrastructure;

/// <summary>Writes /health as JSON with per-component status (FR-030).</summary>
public static class HealthResponseWriter
{
    public static Task WriteAsync(HttpContext context, HealthReport report)
    {
        context.Response.ContentType = "application/json";
        var payload = new
        {
            status = report.Status.ToString(),
            components = report.Entries.ToDictionary(
                entry => entry.Key,
                entry => entry.Value.Status.ToString()),
        };
        return context.Response.WriteAsJsonAsync(payload);
    }
}
