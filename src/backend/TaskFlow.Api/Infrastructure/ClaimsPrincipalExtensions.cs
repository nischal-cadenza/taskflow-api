using System.Security.Claims;

namespace TaskFlow.Api.Infrastructure;

public static class ClaimsPrincipalExtensions
{
    /// <summary>
    /// The caller's user id from the token's "sub" claim. Only identity comes
    /// from the token — role and membership are read from the database per
    /// request so changes take effect immediately (spec US2-S3).
    /// </summary>
    public static Guid GetUserId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue("sub") ?? principal.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(value, out var id)
            ? id
            : throw new InvalidOperationException("Authenticated principal has no valid user id claim.");
    }
}
