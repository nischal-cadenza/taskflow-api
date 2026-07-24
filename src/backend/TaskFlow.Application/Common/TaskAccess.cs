using TaskFlow.Domain;

namespace TaskFlow.Application.Common;

public sealed record TaskAccess(TaskItem Task, ProjectAccess Access);
