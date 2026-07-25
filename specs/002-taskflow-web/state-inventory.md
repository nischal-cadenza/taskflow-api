# State Inventory & Capability Audit — TaskFlow Web Client

**Date**: 2026-07-25 · Satisfies **SC-006** (state inventory) and **SC-008** (capability audit)

## SC-006 — Loading / Empty / Error per data-bearing surface

Every surface implements the full triad (FR-029); "Proof" points at the automated
assertion that pins it. On-demand demo: throttle or stop the API (error), use a fresh
member account or the filter bar (empty), reload with devtools throttling (loading).

| Surface | Loading | Empty | Error (retryable) | Proof |
|---|---|---|---|---|
| Projects overview | skeleton cards | "No projects yet" | problem title + Try again | `projects.spec.ts`; outage e2e (`us5-resilience`) |
| Board column (×4) | skeleton cards | per-status designed hint ("Nothing in review") | inline panel + Try again per column | `board.spec.ts`, `workspace-state.spec.ts` |
| Board under filters | — | designed filtered-empty via column hints; chips carry the cue | as above | `filters.spec.ts`, `us2-triage` e2e |
| List view | skeleton rows | "No tasks here yet" vs "No tasks match" + Clear filters (distinct states) | problem title + Try again | `list.spec.ts` (both empties), impl `list.ts` |
| Workspace header | skeletons | — (project always has name) | 404 → concealment screen; other → Couldn't open + Try again | `workspace.spec.ts` |
| Task detail panel | skeletons | deliberate absent values ("No description", "Unassigned", "No due date", "No labels") | "This task isn't available" + back | `task-detail.spec.ts` |
| Comment thread | skeleton | "No comments yet — start the conversation." | problem + Try again; failed post keeps draft + notice | `comments.spec.ts` (incl. retention), `us5-resilience` e2e |
| Activity trail | skeleton | "No history yet." | problem + Try again | `activity.spec.ts`, impl `activity.ts` |
| Sign-in form | button "Signing in…" | — | one plain failure line; session-ended notice | `sign-in.spec.ts`, `us1`/`us5` e2e |
| Task form (create/edit) | skeleton while the task loads (edit) | — | field-level 400 mapping + form-level problem, input retained | `task-form.spec.ts` |
| Status move (board/list/detail) | optimistic (instant) | — | rollback + danger toast with Retry | `status-move.spec.ts`, `us2-triage` e2e |
| Toast / announcer | — | — | announces every notice politely | `toast.spec.ts` |

No surface ever renders raw technical text: every failure passes through the single
RFC 9457 mapper (`platform/http/problem.ts`, `problem.spec.ts` pins traceId exclusion).

## SC-008 — Capability audit (zero unsupported affordances)

Method: every interactive affordance in `src/web/src/app` was walked against
[contracts/api-consumption.md](contracts/api-consumption.md). Result: **every
affordance maps to a documented platform capability; no administrative screens
exist.**

| Affordance | Platform capability |
|---|---|
| Sign in / sign out | POST auth/login · client-side session end |
| Session restore on reload | GET users/me |
| Projects overview cards | GET projects |
| Workspace header | GET projects/{id} |
| Board columns / list / load-more / counts | GET projects/{id}/tasks (Status, Page, PageSize) |
| Search + filter bar (single-select per dimension) | tasks query params (Search, Priority, AssigneeId, LabelId, DueFrom, DueTo, Overdue) |
| Sort headers (list) | SortBy / SortDir |
| Assignee & label pickers | GET projects/{id}/members · GET projects/{id}/labels |
| Status moves (drag, card menu, row menu, detail select) | PATCH tasks/{id} {status} |
| Task detail fields | GET tasks/{id} |
| Comments read / add / edit-own / delete-permitted | GET·POST tasks/{id}/comments · PATCH·DELETE comments/{id} |
| Activity trail + load-more | GET tasks/{id}/activity |
| Create task | POST projects/{id}/tasks |
| Edit task (dirty fields, explicit nulls) | PATCH tasks/{id} |
| Label apply/remove in edit | PUT·DELETE tasks/{id}/labels/{labelId} |
| Delete task (named confirmation) | DELETE tasks/{id} |

Deliberately absent (matches the spec's Out of Scope and the unconsumed-endpoints
table): registration, user directory, role management, project create/edit/delete,
member management, label definition management, assigned-to-me view, health surface.

Grep check performed: no references to `auth/register`, `users/{id}/role`,
`projects POST/PATCH/DELETE`, `members POST/DELETE`, or `labels POST/DELETE
(definitions)` exist anywhere under `src/web/src/app` outside the generated client.
