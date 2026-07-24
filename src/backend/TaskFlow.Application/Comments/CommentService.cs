using Microsoft.EntityFrameworkCore;
using TaskFlow.Application.Abstractions;
using TaskFlow.Application.Common;
using TaskFlow.Domain;

namespace TaskFlow.Application.Comments;

public sealed class CommentService(ITaskFlowDbContext db, ProjectAccessGuard guard)
{
    private const string ConcealedTask = "Task not found.";
    private const string ConcealedComment = "Comment not found.";

    public async Task<ServiceResult<CommentDto>> AddAsync(
        Guid callerId, Guid taskId, CreateCommentRequest request, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        if (found is null || !found.Access.CanView)
        {
            return ServiceResult<CommentDto>.Failure(ServiceError.NotFound(ConcealedTask));
        }

        var author = await db.Users.FirstAsync(u => u.Id == callerId, cancellationToken);
        var comment = new Comment
        {
            Id = Guid.CreateVersion7(),
            TaskId = taskId,
            AuthorId = callerId,
            Author = author,
            Body = request.Body,
        };
        db.Comments.Add(comment);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<CommentDto>.Success(CommentDto.From(comment));
    }

    public async Task<ServiceResult<PagedResult<CommentDto>>> ListAsync(
        Guid callerId, Guid taskId, PagingParameters paging, CancellationToken cancellationToken)
    {
        var found = await guard.ForTaskAsync(callerId, taskId, cancellationToken);
        if (found is null || !found.Access.CanView)
        {
            return ServiceResult<PagedResult<CommentDto>>.Failure(ServiceError.NotFound(ConcealedTask));
        }

        var query = db.Comments.Where(c => c.TaskId == taskId);
        var totalCount = await query.CountAsync(cancellationToken);
        var items = await query
            .Include(c => c.Author)
            .OrderBy(c => c.CreatedAtUtc)
            .Skip(paging.Skip)
            .Take(paging.PageSize)
            .Select(c => CommentDto.From(c))
            .ToListAsync(cancellationToken);

        return ServiceResult<PagedResult<CommentDto>>.Success(
            new PagedResult<CommentDto>(items, paging.Page, paging.PageSize, totalCount));
    }

    public async Task<ServiceResult<CommentDto>> UpdateAsync(
        Guid callerId, Guid commentId, UpdateCommentRequest request, CancellationToken cancellationToken)
    {
        var (comment, access) = await LoadAsync(callerId, commentId, cancellationToken);
        if (comment is null || access is null || !access.CanView)
        {
            return ServiceResult<CommentDto>.Failure(ServiceError.NotFound(ConcealedComment));
        }

        // Editing is author-only by design — the owner/Admin bypass does not
        // apply because the spec grants editing to the author, not to members
        // (FR-017; contract authorization matrix).
        if (comment.AuthorId != callerId)
        {
            return ServiceResult<CommentDto>.Failure(
                ServiceError.Forbidden("Only the comment's author can edit it."));
        }

        comment.Body = request.Body;
        comment.IsEdited = true;
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult<CommentDto>.Success(CommentDto.From(comment));
    }

    public async Task<ServiceResult> DeleteAsync(
        Guid callerId, Guid commentId, CancellationToken cancellationToken)
    {
        var (comment, access) = await LoadAsync(callerId, commentId, cancellationToken);
        if (comment is null || access is null || !access.CanView)
        {
            return ServiceResult.Failure(ServiceError.NotFound(ConcealedComment));
        }

        var canDelete = comment.AuthorId == callerId || access.IsOwner || access.IsAdmin;
        if (!canDelete)
        {
            return ServiceResult.Failure(ServiceError.Forbidden(
                "Only the comment's author, the project owner, or an Admin can delete it."));
        }

        db.Comments.Remove(comment);
        await db.SaveChangesAsync(cancellationToken);
        return ServiceResult.Success();
    }

    private async Task<(Comment? Comment, ProjectAccess? Access)> LoadAsync(
        Guid callerId, Guid commentId, CancellationToken cancellationToken)
    {
        var comment = await db.Comments
            .Include(c => c.Author)
            .Include(c => c.Task)
            .FirstOrDefaultAsync(c => c.Id == commentId, cancellationToken);
        if (comment is null)
        {
            return (null, null);
        }

        var access = await guard.ForProjectAsync(callerId, comment.Task!.ProjectId, cancellationToken);
        return (comment, access);
    }
}
