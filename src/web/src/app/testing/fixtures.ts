import type { AuthResponse } from '../platform/api/generated/models/auth-response';
import type { LabelDto } from '../platform/api/generated/models/label-dto';
import type { PagedResultOfProjectDto } from '../platform/api/generated/models/paged-result-of-project-dto';
import type { PagedResultOfTaskDto } from '../platform/api/generated/models/paged-result-of-task-dto';
import type { ProjectDto } from '../platform/api/generated/models/project-dto';
import type { TaskDto } from '../platform/api/generated/models/task-dto';
import type { UserDto } from '../platform/api/generated/models/user-dto';
import type { UserSummaryDto } from '../platform/api/generated/models/user-summary-dto';

export const demoUser: UserDto = {
  id: 'user-1',
  email: 'demo@taskflow.local',
  displayName: 'Demo Driver',
  role: 'Member',
  createdAtUtc: '2026-01-01T00:00:00Z',
  updatedAtUtc: '2026-01-01T00:00:00Z',
};

export const demoSummary: UserSummaryDto = {
  id: 'user-1',
  displayName: 'Demo Driver',
  email: 'demo@taskflow.local',
};

export const demoAuth: AuthResponse = {
  accessToken: 'jwt-demo',
  expiresAtUtc: '2026-07-24T12:00:00Z',
  user: demoUser,
};

export const project = (overrides: Partial<ProjectDto> = {}): ProjectDto => ({
  id: 'project-1',
  name: 'Interview Demo',
  description: 'Live walkthrough project',
  owner: demoSummary,
  createdAtUtc: '2026-06-01T00:00:00Z',
  updatedAtUtc: '2026-07-01T00:00:00Z',
  ...overrides,
});

export const label = (overrides: Partial<LabelDto> = {}): LabelDto => ({
  id: 'label-1',
  projectId: 'project-1',
  name: 'bug',
  color: '#dc2626',
  createdAtUtc: '2026-06-01T00:00:00Z',
  updatedAtUtc: '2026-06-01T00:00:00Z',
  ...overrides,
});

export const task = (overrides: Partial<TaskDto> = {}): TaskDto => ({
  id: 'task-1',
  projectId: 'project-1',
  title: 'Walk through architecture',
  description: 'Show the modular monolith',
  status: 'To Do',
  priority: 'Medium',
  dueDate: '2026-08-01',
  isOverdue: false,
  assignee: demoSummary,
  labels: [],
  createdAtUtc: '2026-07-01T00:00:00Z',
  updatedAtUtc: '2026-07-02T00:00:00Z',
  ...overrides,
});

export const pagedTasks = (
  items: TaskDto[],
  overrides: Partial<PagedResultOfTaskDto> = {},
): PagedResultOfTaskDto => ({
  items,
  page: 1,
  pageSize: 100,
  totalCount: items.length,
  totalPages: items.length > 0 ? 1 : 0,
  ...overrides,
});

export const pagedProjects = (
  items: ProjectDto[],
  overrides: Partial<PagedResultOfProjectDto> = {},
): PagedResultOfProjectDto => ({
  items,
  page: 1,
  pageSize: 50,
  totalCount: items.length,
  totalPages: items.length > 0 ? 1 : 0,
  ...overrides,
});

/** Lets pending promises and signal effects settle in zoneless tests. */
export const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

export const comment = (
  overrides: Partial<import('../platform/api/generated/models/comment-dto').CommentDto> = {},
): import('../platform/api/generated/models/comment-dto').CommentDto => ({
  id: 'comment-1',
  taskId: 'task-1',
  author: demoSummary,
  body: 'Looks good to me.',
  isEdited: false,
  createdAtUtc: '2026-07-10T10:00:00Z',
  updatedAtUtc: '2026-07-10T10:00:00Z',
  ...overrides,
});

export const activityEntry = (
  overrides: Partial<import('../platform/api/generated/models/activity-dto').ActivityDto> = {},
): import('../platform/api/generated/models/activity-dto').ActivityDto => ({
  id: 'activity-1',
  taskId: 'task-1',
  actor: demoSummary,
  type: 'Created',
  field: null,
  oldValue: null,
  newValue: null,
  occurredAtUtc: '2026-07-01T09:00:00Z',
  ...overrides,
});

export const paged = <T>(items: T[], overrides: Record<string, unknown> = {}) => ({
  items,
  page: 1,
  pageSize: 20,
  totalCount: items.length,
  totalPages: items.length > 0 ? 1 : 0,
  ...overrides,
});
