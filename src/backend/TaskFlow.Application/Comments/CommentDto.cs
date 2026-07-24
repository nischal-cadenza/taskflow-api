using TaskFlow.Application.Users;
using TaskFlow.Domain;

namespace TaskFlow.Application.Comments;

public sealed record CommentDto(
    Guid Id,
    Guid TaskId,
    UserSummaryDto Author,
    string Body,
    bool IsEdited,
    DateTime CreatedAtUtc,
    DateTime UpdatedAtUtc)
{
    /// <summary>Requires <see cref="Comment.Author"/> to be loaded.</summary>
    public static CommentDto From(Comment comment)
        => new(comment.Id, comment.TaskId, UserSummaryDto.From(comment.Author!),
            comment.Body, comment.IsEdited, comment.CreatedAtUtc, comment.UpdatedAtUtc);
}
