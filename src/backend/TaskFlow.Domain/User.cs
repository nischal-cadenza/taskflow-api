namespace TaskFlow.Domain;

public class User : ITimestamped
{
    public Guid Id { get; set; }

    /// <summary>Stored lowercase-normalized; unique.</summary>
    public required string Email { get; set; }

    public required string DisplayName { get; set; }

    public required string PasswordHash { get; set; }

    public UserRole Role { get; set; } = UserRole.Member;

    public DateTime CreatedAtUtc { get; set; }

    public DateTime UpdatedAtUtc { get; set; }
}
