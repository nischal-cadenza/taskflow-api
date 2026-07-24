namespace TaskFlow.Infrastructure.Security;

/// <summary>
/// Bound from the "Jwt" configuration section. SigningKey is never committed:
/// it comes from user-secrets (dev) or environment variables, and startup
/// fails fast when it is missing or too short (constitution VII, research R4).
/// </summary>
public sealed class JwtSettings
{
    public const string SectionName = "Jwt";

    public string SigningKey { get; set; } = string.Empty;

    public string Issuer { get; set; } = "TaskFlow";

    public string Audience { get; set; } = "TaskFlow";

    public int AccessTokenMinutes { get; set; } = 60;
}
