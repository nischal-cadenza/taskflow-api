# REST API Contract: TaskFlow v1

**Date**: 2026-07-23 | **Plan**: [../plan.md](../plan.md) |
**Data model**: [../data-model.md](../data-model.md)

The runtime OpenAPI document (`/openapi/v1.json`, Swagger UI at `/swagger` in
Development) is the executable contract; this file is the design-time catalog the
implementation and tests must honor.

## Global Conventions (FR-027, Principle VI)

- **Base path**: `/api/v1` (fixed; no negotiation). Health lives at `/health`
  (outside the API prefix, anonymous).
- **Auth**: `Authorization: Bearer <JWT>` on everything except `register`, `login`,
  `/health`, and the OpenAPI/Swagger endpoints. Missing/invalid token → `401`.
- **JSON**: camelCase properties; enums as display strings (`"To Do"`,
  `"In Progress"`, `"In Review"`, `"Done"`; `"Low"|"Medium"|"High"|"Critical"`;
  `"Admin"|"Member"`); timestamps ISO-8601 UTC (`2026-07-23T14:05:00Z`); dates
  `YYYY-MM-DD`.
- **Errors**: RFC 9457 `application/problem+json` for every non-2xx. Validation
  failures (400) carry an `errors` object keyed by field. No stack traces, ever.

  ```json
  {
    "type": "https://tools.ietf.org/html/rfc9457",
    "title": "Validation failed",
    "status": 400,
    "errors": { "title": ["Title must be between 1 and 200 characters."] },
    "traceId": "00-…"
  }
  ```

- **Status taxonomy**: `200` read/updated · `201` created (+`Location`) ·
  `204` deleted/attached/detached · `400` invalid shape or domain-invalid value
  (unknown enum, non-member assignee) · `401` unauthenticated · `403` authenticated
  but refused where the resource's existence is not secret (role/user-management,
  comment/project permission on a project the caller CAN see) · `404` missing —
  and also concealment for any project/task the caller cannot access (FR-009) ·
  `409` conflict (duplicate label name, duplicate member, last-admin, owner
  removal) · `503` health failure.
- **Pagination** (every list): query `page` (1-based, default 1), `pageSize`
  (default 20, max 100); envelope:

  ```json
  { "items": [], "page": 1, "pageSize": 20, "totalCount": 240, "totalPages": 12 }
  ```

  Out-of-range page → empty `items`, real metadata (Edge Cases).
- **PATCH semantics** (tasks, projects, comments): merge — only provided properties
  are applied; explicit `null` clears a nullable field (`description`, `dueDate`,
  `assigneeId`); omitted properties are untouched. This implements the spec's
  per-field last-write-wins.

## Resource Shapes (response DTOs)

- **UserDto**: `id, email, displayName, role, createdAtUtc, updatedAtUtc`
- **UserSummaryDto**: `id, displayName, email` (used inside project/task/comment DTOs)
- **AuthResponseDto**: `accessToken, expiresAtUtc, user: UserDto`
- **ProjectDto**: `id, name, description, owner: UserSummaryDto, createdAtUtc, updatedAtUtc`
- **MemberDto**: `user: UserSummaryDto, addedAtUtc`
- **TaskDto**: `id, projectId, title, description, status, priority, dueDate,
  isOverdue, assignee: UserSummaryDto|null, labels: LabelDto[], createdAtUtc,
  updatedAtUtc`
- **TaskListItemDto**: TaskDto minus nothing at this scale (same shape; the
  "assigned to me" view adds `project: {id, name}`)
- **CommentDto**: `id, taskId, author: UserSummaryDto, body, isEdited,
  createdAtUtc, updatedAtUtc`
- **LabelDto**: `id, projectId, name, color, createdAtUtc, updatedAtUtc`
- **ActivityDto**: `id, taskId, actor: UserSummaryDto, type, field, oldValue,
  newValue, occurredAtUtc`

`isOverdue` is computed: `dueDate < today(UTC) && status != "Done"`.

## Endpoints

### Auth & Users

| Method & Path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| POST `/api/v1/auth/register` | anon | `{email, displayName, password}` | 201 UserDto | 400; 409 email taken |
| POST `/api/v1/auth/login` | anon | `{email, password}` | 200 AuthResponseDto | 400; 401 bad credentials |
| GET `/api/v1/users/me` | any | — | 200 UserDto | 401 |
| GET `/api/v1/users` | **Admin** | paging | 200 Paged\<UserDto\> | 401, 403 |
| PUT `/api/v1/users/{userId}/role` | **Admin** | `{role}` | 200 UserDto | 400; 404 user; 409 last-admin (FR-005) |

### Projects & Members

| Method & Path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| GET `/api/v1/projects` | any | paging | 200 Paged\<ProjectDto\> — member's own; Admin: all (FR-009) | 401 |
| POST `/api/v1/projects` | any | `{name, description?}` | 201 ProjectDto; caller becomes owner+member (FR-007) | 400 |
| GET `/api/v1/projects/{projectId}` | member/Admin | — | 200 ProjectDto | 401; 404 (missing or concealed) |
| PATCH `/api/v1/projects/{projectId}` | owner/Admin | `{name?, description?}` | 200 ProjectDto | 400; 403 member-not-owner; 404 |
| DELETE `/api/v1/projects/{projectId}` | owner/Admin | — | 204 (cascade per Edge Cases) | 403; 404 |
| GET `/api/v1/projects/{projectId}/members` | member/Admin | paging | 200 Paged\<MemberDto\> | 404 |
| POST `/api/v1/projects/{projectId}/members` | owner/Admin | `{email}` | 201 MemberDto | 400; 403; 404 project or unknown email; 409 already member |
| DELETE `/api/v1/projects/{projectId}/members/{userId}` | owner/Admin | — | 204; unassigns their tasks (FR-010) | 403; 404; 409 owner cannot be removed |

### Tasks

| Method & Path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| GET `/api/v1/projects/{projectId}/tasks` | member/Admin | filters below + paging | 200 Paged\<TaskDto\> | 400 bad filter/sort; 404 |
| POST `/api/v1/projects/{projectId}/tasks` | member/Admin | `{title, description?, priority?, dueDate?, assigneeId?, labelIds?}` | 201 TaskDto (+Created activity) | 400 incl. non-member assignee / cross-project label; 404 |
| GET `/api/v1/tasks/{taskId}` | member/Admin | — | 200 TaskDto | 404 (missing or concealed) |
| PATCH `/api/v1/tasks/{taskId}` | member/Admin | `{title?, description?, status?, priority?, dueDate?, assigneeId?}` merge semantics | 200 TaskDto (+one activity per changed field, same transaction — FR-024) | 400; 404 |
| DELETE `/api/v1/tasks/{taskId}` | member/Admin | — | 204 (FR-015) | 404 |
| GET `/api/v1/tasks/assigned-to-me` | any | same filters minus `assigneeId` + paging | 200 Paged\<TaskListItemDto + project\> across caller's projects (clarification) | 400 |

**Task list filters** (all combinable — FR-020/021/022): `search` (case-insensitive
over title+description), `status`, `priority`, `assigneeId`, `labelId`, `dueFrom`,
`dueTo`, `overdue` (bool), `sortBy` ∈ {`createdAt`, `dueDate`, `priority`, `title`}
(default `createdAt`), `sortDir` ∈ {`asc`, `desc`} (default `desc` → newest first).
Due-date sort places null due dates last.

### Comments, Labels, Activity

| Method & Path | Auth | Request | Success | Errors |
|---|---|---|---|---|
| GET `/api/v1/tasks/{taskId}/comments` | member/Admin | paging | 200 Paged\<CommentDto\> oldest-first (FR-016) | 404 |
| POST `/api/v1/tasks/{taskId}/comments` | member/Admin | `{body}` | 201 CommentDto | 400; 404 |
| PATCH `/api/v1/comments/{commentId}` | author only | `{body}` | 200 CommentDto (`isEdited: true`) | 400; 403 not author (incl. owner/Admin — edit is author-only, FR-017); 404 |
| DELETE `/api/v1/comments/{commentId}` | author/owner/Admin | — | 204 | 403; 404 |
| GET `/api/v1/projects/{projectId}/labels` | member/Admin | paging | 200 Paged\<LabelDto\> | 404 |
| POST `/api/v1/projects/{projectId}/labels` | member/Admin | `{name, color?}` | 201 LabelDto | 400; 404; 409 duplicate name (case-insensitive, FR-018) |
| DELETE `/api/v1/labels/{labelId}` | member/Admin | — | 204 detaches everywhere (FR-019) | 404 |
| PUT `/api/v1/tasks/{taskId}/labels/{labelId}` | member/Admin | — | 204 idempotent attach (+LabelAdded activity on first attach) | 400 cross-project; 404 |
| DELETE `/api/v1/tasks/{taskId}/labels/{labelId}` | member/Admin | — | 204 (+LabelRemoved activity if it was attached) | 404 |
| GET `/api/v1/tasks/{taskId}/activity` | member/Admin | paging | 200 Paged\<ActivityDto\> chronological (FR-025) | 404 |

### System

| Method & Path | Auth | Success | Notes |
|---|---|---|---|
| GET `/health` | anon | 200 `{status, components: {database}}`; 503 when degraded | FR-030 |
| GET `/openapi/v1.json`, `/swagger` | anon (Development) | OpenAPI document / UI | FR-029 |

## Authorization Matrix (test blueprint for US2 — SC-005)

"Member" below means membership in the target project. **Admin passes every row
without membership (FR-004 full-participant clarification).** Non-members receive
404 concealment on all project-scoped rows.

| Action | Anon | Non-member | Member | Owner | Admin |
|---|---|---|---|---|---|
| Register / Login | ✅ | — | — | — | — |
| List own projects / create project | ❌401 | ✅ | ✅ | ✅ | ✅ |
| View project, tasks, comments, labels, activity | ❌401 | ❌404 | ✅ | ✅ | ✅ |
| Create/update/delete tasks; attach labels; comment | ❌401 | ❌404 | ✅ | ✅ | ✅ |
| Edit own comment | ❌401 | ❌404 | ✅ (author) | ✅ (author) | ✅ (author) |
| Delete someone else's comment | ❌401 | ❌404 | ❌403 | ✅ | ✅ |
| Edit project / manage members / delete project | ❌401 | ❌404 | ❌403 | ✅ | ✅ |
| List all users / change roles | ❌401 | ❌403 | ❌403 | ❌403 | ✅ |
| Demote last Admin | — | — | — | — | ❌409 |
