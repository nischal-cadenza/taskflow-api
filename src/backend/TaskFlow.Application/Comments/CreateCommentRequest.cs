using System.ComponentModel.DataAnnotations;

namespace TaskFlow.Application.Comments;

public sealed record CreateCommentRequest(
    [Required][StringLength(2000, MinimumLength = 1)] string Body);
