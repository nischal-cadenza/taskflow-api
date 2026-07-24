namespace TaskFlow.Application.Auth;

public sealed record AuthResponse(string AccessToken, DateTime ExpiresAtUtc, UserDto User);
