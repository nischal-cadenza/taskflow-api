using TaskFlow.Domain;

namespace TaskFlow.Application.Common;

/// <summary>
/// The caller's relationship to a project. Admins pass every check without
/// membership (FR-004 full-participant clarification).
/// </summary>
public sealed record ProjectAccess(Project Project, bool IsAdmin, bool IsOwner, bool IsMember)
{
    /// <summary>View + work on tasks/comments/labels (members and Admins).</summary>
    public bool CanView => IsAdmin || IsMember;

    /// <summary>Edit project details, manage membership, delete (owner and Admins).</summary>
    public bool CanManage => IsAdmin || IsOwner;
}
