using System.Text;
using Microsoft.Extensions.Options;

namespace TaskFlow.Infrastructure.Security;

public sealed class JwtSettingsValidator : IValidateOptions<JwtSettings>
{
    private const int MinimumKeyBytes = 32;

    public ValidateOptionsResult Validate(string? name, JwtSettings options)
    {
        if (string.IsNullOrWhiteSpace(options.SigningKey))
        {
            return ValidateOptionsResult.Fail(
                "Jwt:SigningKey is required. Supply it via user-secrets or an environment variable — never commit it.");
        }

        if (Encoding.UTF8.GetByteCount(options.SigningKey) < MinimumKeyBytes)
        {
            return ValidateOptionsResult.Fail(
                $"Jwt:SigningKey must be at least {MinimumKeyBytes} bytes for HMAC-SHA256.");
        }

        if (options.AccessTokenMinutes <= 0)
        {
            return ValidateOptionsResult.Fail("Jwt:AccessTokenMinutes must be positive.");
        }

        return ValidateOptionsResult.Success;
    }
}
