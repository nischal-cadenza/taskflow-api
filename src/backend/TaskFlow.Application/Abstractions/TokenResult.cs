namespace TaskFlow.Application.Abstractions;

public sealed record TokenResult(string AccessToken, DateTime ExpiresAtUtc);
