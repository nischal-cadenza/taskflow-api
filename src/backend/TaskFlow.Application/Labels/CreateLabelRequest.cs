using System.ComponentModel.DataAnnotations;

namespace TaskFlow.Application.Labels;

public sealed record CreateLabelRequest(
    [Required][StringLength(50, MinimumLength = 1)] string Name,
    [RegularExpression("^#[0-9A-Fa-f]{6}$",
        ErrorMessage = "Color must be a hex value like #1A2B3C.")] string? Color);
