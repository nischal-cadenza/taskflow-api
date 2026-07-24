using System.ComponentModel.DataAnnotations;

namespace TaskFlow.Application.Users;

/// <summary>Role arrives as its display string ("Admin" or "Member").</summary>
public sealed record ChangeRoleRequest([Required] string Role);
