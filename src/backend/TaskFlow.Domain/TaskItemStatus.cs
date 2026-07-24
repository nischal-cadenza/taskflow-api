using System.Text.Json.Serialization;

namespace TaskFlow.Domain;

// Named TaskItemStatus (not TaskStatus) to avoid colliding with
// System.Threading.Tasks.TaskStatus, which implicit usings import everywhere.
public enum TaskItemStatus
{
    [JsonStringEnumMemberName("To Do")]
    ToDo,

    [JsonStringEnumMemberName("In Progress")]
    InProgress,

    [JsonStringEnumMemberName("In Review")]
    InReview,

    Done,
}
