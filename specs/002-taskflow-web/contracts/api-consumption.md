# API Consumption Contract: TaskFlow Web Client

**Date**: 2026-07-24 | **Plan**: [../plan.md](../plan.md) |
**Backend contract**: [../../001-taskflow-backend/contracts/rest-api.md](../../001-taskflow-backend/contracts/rest-api.md)

This is the audit artifact for spec FR-033 / SC-008 and Constitution VIII/X: every
interactive affordance in the client maps to a row here, every row maps to a documented
backend endpoint, and endpoints the client deliberately does not consume are listed
with reasons. The client's types and services are **generated** from the OpenAPI
document (`src/web/openapi/v1.json` snapshot; `npm run generate:api` regenerates from
the running backend) — hand-written request/response types are prohibited.

## Routes (client addresses — FR-007)

| Route | Screen | Access |
|---|---|---|
| `/sign-in` | Sign-in (redirects to `/projects` if already signed in) | anonymous |
| `/projects` | Projects overview | guarded |
| `/projects/:projectId` | Workspace (board/list per session view preference) | guarded |
| `/projects/:projectId/tasks/:taskId` | Workspace + task detail overlay (deep-linkable) | guarded |
| `**` and concealed/missing resources | "Not available" screen → link to `/projects` | guarded |

Guards route signed-out visits through `/sign-in` and return to the requested address
after success (FR-002); a `returnUrl` never contains credentials (FR-004).

## Consumption matrix (screen/interaction → endpoint)

| Client capability | Method & path | Notes |
|---|---|---|
| Sign in (US1) | POST `/api/v1/auth/login` | 200 → session envelope; 400/401 → single failure message (FR-001) |
| Restore session on reload (FR-003) | GET `/api/v1/users/me` | validates stored token; rejection → reactive expiry flow (FR-004) |
| Projects overview (US1) | GET `/api/v1/projects` | paged; member sees own, Admin all (FR-006) |
| Open workspace header (US1) | GET `/api/v1/projects/{projectId}` | name/description; 404 → not-available (FR-028) |
| Board columns (US1/US2) | GET `/api/v1/projects/{projectId}/tasks?status={col}` ×4 | one query per column + shared filters/search; `totalCount` = column count; per-column load-more (R11) |
| List view (US1/US2) | GET `/api/v1/projects/{projectId}/tasks` | paged; `sortBy`/`sortDir` per FR-010 |
| Search & filters (US2) | same tasks endpoint, query params `search,status,priority,assigneeId,labelId,dueFrom,dueTo,overdue` | single value per dimension (clarification); combinable |
| Assignee picker + filter source | GET `/api/v1/projects/{projectId}/members` | paged; demo scale fits one page |
| Label picker + filter source | GET `/api/v1/projects/{projectId}/labels` | paged |
| Status move (US2) | PATCH `/api/v1/tasks/{taskId}` `{status}` | single-field merge; optimistic UI + rollback on failure (FR-016) |
| Task detail (US3) | GET `/api/v1/tasks/{taskId}` | 404 → not-available (concealment preserved) |
| Comments read (US3) | GET `/api/v1/tasks/{taskId}/comments` | paged oldest-first; load-more (FR-025) |
| Comment add (US3) | POST `/api/v1/tasks/{taskId}/comments` `{body}` | appears at thread end (US3-4) |
| Comment edit — own only (US3) | PATCH `/api/v1/comments/{commentId}` `{body}` | author-only; sets `isEdited`; control hidden otherwise (FR-026) |
| Comment delete (US3) | DELETE `/api/v1/comments/{commentId}` | author/owner/Admin; confirmation first (FR-023) |
| Audit history (US3) | GET `/api/v1/tasks/{taskId}/activity` | paged chronological; read-only (FR-024) |
| Create task (US4) | POST `/api/v1/projects/{projectId}/tasks` | `{title, description?, priority?, dueDate?, assigneeId?, labelIds?}`; defaults To Do / Medium (FR-017) |
| Edit task (US4) | PATCH `/api/v1/tasks/{taskId}` | dirty fields only; explicit `null` clears dueDate/description/assignee (FR-018) |
| Attach/detach label during edit (US4) | PUT / DELETE `/api/v1/tasks/{taskId}/labels/{labelId}` | idempotent attach; project-scoped labels only (FR-019) |
| Delete task (US4) | DELETE `/api/v1/tasks/{taskId}` | confirmation names the task (FR-021) |

## Error handling contract (RFC 9457 → UI states)

| Response | Client behavior |
|---|---|
| 400 with `errors` object | map each field's messages onto the matching form control; unknown fields → form-level message (FR-020) |
| 400 without field errors | plain-language message near the action (e.g., invalid filter) |
| 401 | reactive expiry flow: clear session, notify, route to sign-in with return address (FR-004) |
| 403 | plain-language refusal near the action; screen stays usable; affected state refreshes (FR-027) |
| 404 | "not available" screen/treatment — missing and concealed are indistinguishable (FR-028) |
| 409 | none reachable in scope (label/member management excluded); if ever received, treat as FR-027 refusal |
| 5xx / network failure | screen-level error state with retry; forms retain input (FR-029, US5-4) |

Raw problem-details text (`title`, `traceId`, stack-free detail) is never shown
verbatim; mapping lives in one place (`platform/http`).

## Deliberately unconsumed endpoints (FR-033 / Out of Scope audit)

| Endpoint | Reason |
|---|---|
| POST `/api/v1/auth/register` | Registration UI out of scope — seeded accounts only |
| GET `/api/v1/users` · PUT `/api/v1/users/{id}/role` | Administrative screens excluded by spec mandate |
| POST/PATCH/DELETE `/api/v1/projects...` (create/edit/delete) | Project lifecycle management out of scope |
| POST/DELETE `/api/v1/projects/{id}/members...` | Member management out of scope |
| POST `/api/v1/projects/{id}/labels` · DELETE `/api/v1/labels/{id}` | Label definition management out of scope (applying existing labels is in scope) |
| GET `/api/v1/tasks/assigned-to-me` | Supported but deferred (spec Out of Scope) |
| GET `/health` · `/swagger` | Operational/dev surfaces; not part of the user-facing client |

Any future UI affordance requires a new row in the consumption matrix first — keeping
SC-008's "zero unsupported affordances" auditable by inspection.
