using System.ComponentModel.DataAnnotations;

namespace TaskFlow.Application.Projects;

public sealed record AddMemberRequest(
    [Required][EmailAddress][StringLength(254)] string Email);
