namespace TaskFlow.Domain;

/// <summary>
/// Single source of truth for the display strings the API speaks
/// ("To Do", "In Progress", …) and their mapping back to enum values.
/// Storage uses enum member names; the API and activity log use these.
/// </summary>
public static class EnumDisplay
{
    public static readonly string[] AllowedStatuses = ["To Do", "In Progress", "In Review", "Done"];
    public static readonly string[] AllowedPriorities = ["Low", "Medium", "High", "Critical"];

    public static string ToDisplay(this TaskItemStatus status) => status switch
    {
        TaskItemStatus.ToDo => "To Do",
        TaskItemStatus.InProgress => "In Progress",
        TaskItemStatus.InReview => "In Review",
        TaskItemStatus.Done => "Done",
        _ => status.ToString(),
    };

    public static string ToDisplay(this TaskPriority priority) => priority.ToString();

    public static bool TryParseStatus(string value, out TaskItemStatus status)
    {
        status = value switch
        {
            "To Do" => TaskItemStatus.ToDo,
            "In Progress" => TaskItemStatus.InProgress,
            "In Review" => TaskItemStatus.InReview,
            "Done" => TaskItemStatus.Done,
            _ => (TaskItemStatus)(-1),
        };
        return (int)status >= 0;
    }

    public static bool TryParsePriority(string value, out TaskPriority priority)
    {
        // Enum.TryParse also accepts ordinals ("2" → High); the API speaks
        // display strings only, so the parse must round-trip to its input.
        if (Enum.TryParse(value, ignoreCase: false, out priority) && Enum.GetName(priority) == value)
        {
            return true;
        }

        priority = default;
        return false;
    }
}
