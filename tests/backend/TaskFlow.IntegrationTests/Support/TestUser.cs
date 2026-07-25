namespace TaskFlow.IntegrationTests.Support;

/// <summary>A registered (and logged-in) user created by the fixture helpers.</summary>
public sealed record TestUser(Guid Id, string Email, string Password, string DisplayName, string AccessToken);
