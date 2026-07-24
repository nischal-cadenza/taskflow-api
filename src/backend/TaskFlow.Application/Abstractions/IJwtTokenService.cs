using TaskFlow.Domain;

namespace TaskFlow.Application.Abstractions;

/// <summary>
/// Issues signed access tokens (FR-002). Implemented in Infrastructure;
/// abstracted so login logic is testable without crypto configuration.
/// </summary>
public interface IJwtTokenService
{
    TokenResult CreateToken(User user);
}
