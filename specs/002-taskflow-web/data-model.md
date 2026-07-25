# Data Model: TaskFlow Web Client

**Date**: 2026-07-24 | **Plan**: [plan.md](plan.md) | **Spec**: [spec.md](spec.md)

The client owns no domain data. Every server entity arrives through the generated API
client (research R4) and is rendered as-is; the models below are split into **generated
server types** (never hand-written — Constitution X) and **client-owned UI state**
(signals in services). `isOverdue` is always the API's computed value — the client MUST
NOT recompute it.

## Generated server types (from `/openapi/v1.json` via ng-openapi-gen)

Source of truth: the backend contract
([001 contract catalog](../001-taskflow-backend/contracts/rest-api.md)). Listed here for
reference only; the generated code in `src/web/src/app/platform/api/generated/` is authoritative.

| Type | Key fields (camelCase) | Notes |
|---|---|---|
| `UserDto` | id, email, displayName, role, createdAtUtc, updatedAtUtc | role: `Admin` \| `Member` |
| `UserSummaryDto` | id, displayName, email | embedded in project/task/comment/activity |
| `AuthResponseDto` | accessToken, expiresAtUtc, user | login response → session envelope |
| `ProjectDto` | id, name, description, owner, createdAtUtc, updatedAtUtc | owner: UserSummaryDto |
| `MemberDto` | user, addedAtUtc | assignee picker + filter source |
| `TaskDto` | id, projectId, title, description, status, priority, dueDate, isOverdue, assignee?, labels[], createdAtUtc, updatedAtUtc | statuses: `To Do`/`In Progress`/`In Review`/`Done`; priorities: `Low`/`Medium`/`High`/`Critical` |
| `LabelDto` | id, projectId, name, color?, createdAtUtc, updatedAtUtc | color `#RRGGBB` or null |
| `CommentDto` | id, taskId, author, body, isEdited, createdAtUtc, updatedAtUtc | oldest-first from API |
| `ActivityDto` | id, taskId, actor, type, field?, oldValue?, newValue?, occurredAtUtc | types: Created / FieldChanged / LabelAdded / LabelRemoved |
| `Paged<T>` | items[], page, pageSize, totalCount, totalPages | every list endpoint |
| Problem details | type, title, status, errors?, traceId | RFC 9457; `errors` keyed by field on 400 |

## Client-owned state (signals; no persistence beyond noted)

### AuthSession (platform/auth)

- **Shape**: `{ accessToken: string, expiresAtUtc: string, user: UserDto }`
- **Persistence**: `sessionStorage` (survives reload — FR-003; clears with the tab);
  restored on startup then revalidated via the current-user endpoint.
- **Invariants**: cleared atomically on sign-out and on any auth rejection (FR-004);
  never serialized into URLs or logs; expiry handled reactively only (clarification).
- **Lifecycle**: `signed-out → signing-in → active → (rejection) → signed-out(expired,
  returnUrl retained) → signing-in → active`.

### AsyncState\<T\> (platform/state)

- **Shape**: `{ status: 'idle' | 'loading' | 'loaded' | 'error', data?: T,
  problem?: UiProblem }` — the uniform backing for FR-029's loading/empty/error
  triad; `UiProblem` is the mapped, plain-language form of a problem-details response
  (never raw technical text).

### WorkspaceFilters (features/tasks/workspace)

- **Shape**: `{ search?: string, status?: TaskStatus, priority?: TaskPriority,
  assigneeId?: string, labelId?: string, dueFrom?: string, dueTo?: string,
  overdue?: boolean, sortBy: 'createdAt' | 'dueDate' | 'priority' | 'title',
  sortDir: 'asc' | 'desc' }`
- **Rules**: one value per dimension (clarification — mirrors the API exactly); maps
  1:1 to tasks-endpoint query parameters; defaults `sortBy: createdAt`,
  `sortDir: desc` (API defaults). Identical filter state drives board and list; an
  active `status` collapses the board to that column (clarification).

### BoardState (features/tasks/workspace)

- **Shape**: per status column `{ status, tasks: TaskDto[], totalCount: number,
  page: number, state: AsyncState }` — one status-filtered query per column
  (research R11); `totalCount` is the column header count (FR-008 truthful counts);
  `page < totalPages` drives per-column "load more" (FR-032).
- **Optimistic move**: a drag/keyboard status change moves the card immediately,
  issues the single-field update, and on failure restores the card to its source
  column with a retryable message (FR-016).

### ViewPreference (features/tasks/workspace)

- `'board' | 'list'`, default `'board'`; session-scoped (FR-011) and persisted to
  `sessionStorage` beside the session envelope, so it survives reloads within the
  same session (FR-003/SC-009) and clears with sign-out. Not encoded in the URL —
  addresses identify resources (FR-007), not view modes.

### TaskDetailState (features/tasks)

- **Shape**: `{ task: AsyncState<TaskDto>, comments: PagedState<CommentDto>,
  activity: PagedState<ActivityDto> }` where `PagedState` = AsyncState + accumulated
  items + page cursor ("load more" — FR-025). Comments append oldest-first; activity
  chronological (API order preserved).

### Derived permissions (computed signals — mirror platform rules, never invent)

| Capability | Rule (from the authorization matrix) |
|---|---|
| edit comment | `comment.author.id === session.user.id` (author only — incl. for owners/admins) |
| delete comment | author, or `project.owner.id === session.user.id`, or `session.user.role === 'Admin'` |
| everything else in scope | visible ⇒ permitted (membership/Admin implies task create/edit/delete, status moves, commenting, label attach) |

If the platform still refuses (stale client), the mapped refusal message surfaces and
state refreshes — FR-027.

## Form models (typed Reactive Forms; client validation mirrors platform limits)

| Form | Fields → rules (platform-authoritative; client mirrors for UX only) |
|---|---|
| Sign-in | email (required), password (required); failure → single plain-language message (FR-001) |
| Task create/edit | title required 1–200; description ≤4000 (nullable); status/priority from enum lists; dueDate `YYYY-MM-DD` (nullable); assigneeId from project members (nullable); labelIds from project labels |
| Comment | body required 1–2000 |

Server 400 `errors` map onto the matching controls; unknown-field errors surface at
form level (FR-020). Create sends only provided fields; edit sends **only dirty
fields** (per-field merge — FR-018); clearing dueDate/assignee sends explicit null.

## State transitions

- **Task status**: any → any (platform rule), from board drag, keyboard move control,
  list row control, or detail panel — all the same single-field update.
- **Session**: see AuthSession lifecycle; no timers (reactive-only clarification).
- **Detail overlay**: closed → open(taskId route) → closed; deleting the open task
  closes it after the confirmation completes (US4-7).
