using System.IdentityModel.Tokens.Jwt;
using FluentAssertions;
using Microsoft.Extensions.Options;
using TaskFlow.Domain;
using TaskFlow.Infrastructure.Security;

namespace TaskFlow.UnitTests.Security;

public class JwtTokenServiceTests
{
    private static JwtSettings ValidSettings() => new()
    {
        SigningKey = new string('k', 64),
        Issuer = "taskflow-tests",
        Audience = "taskflow-tests",
        AccessTokenMinutes = 60,
    };

    private static User SampleUser() => new()
    {
        Id = Guid.CreateVersion7(),
        Email = "sample@taskflow.test",
        DisplayName = "Sample User",
        PasswordHash = "irrelevant",
        Role = UserRole.Admin,
    };

    [Fact]
    public void CreateToken_carries_identity_claims()
    {
        var user = SampleUser();
        var service = new JwtTokenService(Options.Create(ValidSettings()), TimeProvider.System);

        var result = service.CreateToken(user);

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(result.AccessToken);
        jwt.Claims.Should().Contain(c => c.Type == "sub" && c.Value == user.Id.ToString());
        jwt.Claims.Should().Contain(c => c.Type == "email" && c.Value == user.Email);
        jwt.Claims.Should().Contain(c => c.Type == "name" && c.Value == user.DisplayName);
        jwt.Issuer.Should().Be("taskflow-tests");
    }

    [Fact]
    public void CreateToken_expires_after_the_configured_lifetime()
    {
        var service = new JwtTokenService(Options.Create(ValidSettings()), TimeProvider.System);

        var before = DateTime.UtcNow;
        var result = service.CreateToken(SampleUser());
        var after = DateTime.UtcNow;

        result.ExpiresAtUtc.Should().BeOnOrAfter(before.AddMinutes(59))
            .And.BeOnOrBefore(after.AddMinutes(61));

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(result.AccessToken);
        jwt.ValidTo.Should().BeCloseTo(result.ExpiresAtUtc, TimeSpan.FromSeconds(5));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("too-short-key")]
    public void Settings_validation_rejects_missing_or_short_signing_keys(string? key)
    {
        var validator = new JwtSettingsValidator();
        var settings = ValidSettings();
        settings.SigningKey = key!;

        var result = validator.Validate(null, settings);

        result.Failed.Should().BeTrue();
        result.FailureMessage.Should().Contain("SigningKey");
    }

    [Fact]
    public void Settings_validation_accepts_a_sufficient_key()
    {
        var validator = new JwtSettingsValidator();

        var result = validator.Validate(null, ValidSettings());

        result.Succeeded.Should().BeTrue();
    }
}
