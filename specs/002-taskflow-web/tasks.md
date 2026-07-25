# Tasks: TaskFlow Web Client

**Input**: Design documents from `/specs/002-taskflow-web/`

**Prerequisites**: plan.md (required), spec.md (required for user stories), research.md, data-model.md, contracts/api-consumption.md, quickstart.md

**Tests**: Test tasks are MANDATORY (Constitution Principle IV — Test-Driven Implementation). Every user story phase lists its test tasks before its implementation tasks; tests are written first and observed failing before implementation begins. As frontend user stories, every phase additionally carries unit-test, e2e-test, and browser-verification tasks (Constitution Principle XIII — Frontend Testing & Browser-Verified Evidence).

**Organization**: Tasks are grouped by user story (US1–US5 from spec.md). The backend is never modified by any task; generated client code in `src/web/src/app/platform/api/generated/` is never hand-edited.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story label (US1–US5) — story phases only
- Every path is exact; "test-first" tasks mean: write the spec, watch it fail for the expected reason, then implement to green (red–green–refactor)

## Path Conventions

- Frontend workspace: `src/web/` (Angular 22, standalone, zoneless, strict)
- Unit specs co-located: `src/web/src/app/**/*.spec.ts` (Vitest)
- E2E: `src/web/e2e/*.spec.ts` (Playwright, real API + PostgreSQL, seeded data)
- Backend (`src/backend/`, `tests/`) is out of bounds for this feature

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Scaffold the Angular workspace and every quality gate before any feature code

- [X] T001 Scaffold Angular 22 workspace at `src/web` (standalone, zoneless, `strict: true`, Vitest unit runner, CSS) with `src/web/package.json` scripts: `start`, `build`, `test`, `lint`, `format:check`, `e2e`, `generate:api`; verify the scaffold smoke spec passes
- [X] T002 [P] Enforce `strictTemplates` and fail-on-warning budgets in `src/web/tsconfig.json` and `src/web/angular.json`
- [X] T003 [P] Configure angular-eslint in `src/web/eslint.config.js` and Prettier in `src/web/.prettierrc` (generated `src/app/platform/api/generated/` excluded from both)
- [X] T004 [P] Define the Tailwind v4 `@theme` design-token system (color palette, type scale, spacing, radii, elevation, motion durations + `prefers-reduced-motion` handling) in `src/web/src/styles.css`; commit the self-hosted variable font under `src/web/public/fonts/` (no CDN)
- [X] T005 [P] Create dev proxy `src/web/proxy.conf.json` (`/api`, `/openapi` → `http://localhost:5153`) and wire it into `npm start`; confirm zero backend/CORS changes needed
- [X] T006 [P] Configure Playwright in `src/web/e2e/playwright.config.ts` (baseURL `http://localhost:4200`, trace + screenshot retention as evidence artifacts)
- [X] T007 Add `frontend` job to `.github/workflows/ci.yml` (Node 22: `npm ci`, lint, format check, strict build, unit tests) running alongside — never instead of — the existing backend job

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Generated API client, auth/session plumbing, shell, and shared primitives every story needs

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T008 Capture the backend OpenAPI document to `src/web/openapi/v1.json` (backend running per quickstart) and configure ng-openapi-gen in `src/web/ng-openapi-gen.json` behind the `generate:api` script
- [X] T009 Generate the committed API client into `src/web/src/app/platform/api/generated/` and verify it compiles strictly (models + services for auth, users, projects, members, tasks, labels, comments, activity)
- [X] T010 [P] Test-first `AsyncState`/`PagedState` helpers: `src/web/src/app/platform/state/async-state.spec.ts` → `src/web/src/app/platform/state/async-state.ts` (idle/loading/loaded/error; paged accumulation for load-more)
- [X] T011 [P] Test-first RFC 9457 problem mapper (400 field-error map, 401/403/404/409/5xx/network → plain-language `UiProblem`, never raw text): `src/web/src/app/platform/http/problem.spec.ts` → `src/web/src/app/platform/http/problem.ts`
- [X] T012 Test-first session store (signals + `sessionStorage` persist/restore/clear; startup revalidation via current-user endpoint; token never serialized into URLs or logs): `src/web/src/app/platform/auth/session-store.spec.ts` → `src/web/src/app/platform/auth/session-store.ts`
- [X] T013 Test-first auth interceptor (attach bearer to API calls; on 401 clear session and route to `/sign-in` carrying the return address): `src/web/src/app/platform/auth/auth.interceptor.spec.ts` → `src/web/src/app/platform/auth/auth.interceptor.ts`
- [X] T014 [P] Test-first route guards (`authGuard` for protected routes, `redirectIfAuthenticated` for `/sign-in`): `src/web/src/app/platform/auth/auth.guard.spec.ts` → `src/web/src/app/platform/auth/auth.guard.ts`
- [X] T015 App shell, config, and routes: `src/web/src/app/app.config.ts` (zoneless, router, `withInterceptors`), `src/web/src/app/app.routes.ts` (`/sign-in`, `/projects`, `/projects/:projectId`, `/projects/:projectId/tasks/:taskId`, `**` → not-available; lazy features), `src/web/src/app/shell/app.ts` shell (skip link, header with signed-in name + always-reachable sign-out, `main` landmark) with `src/web/src/app/shell/app.spec.ts`
- [X] T016 [P] Test-first shared primitives (token-styled, visible focus states): button, badge, skeleton, empty-state in `src/web/src/app/design-system/` with co-located `*.spec.ts`
- [X] T017 [P] Test-first overlay primitives: CDK Dialog shell (focus trap, Escape, labelled-by) + confirm dialog + toast/announcer service (CDK `LiveAnnouncer`) in `src/web/src/app/design-system/` with co-located `*.spec.ts`
- [X] T018 Test-first "not available" screen (concealment-preserving copy, path back to `/projects`) wired to the `**` route and reusable for 404 treatments: `src/web/src/app/shell/not-available/not-available.spec.ts` → `not-available.ts`

**Checkpoint**: Foundation ready — user story phases can begin

---

## Phase 3: User Story 1 - Sign In and Survey the Workspace (Priority: P1) 🎯 MVP

**Goal**: Sign in with seeded credentials, browse projects, open a workspace, see the four-column board (swipeable single column at ~360 px) and the list alternative, sign out

**Independent Test**: Seeded account signs in → populated board in ≤3 interactions with correct card facts; view toggle persists; deep link redirects through sign-in and continues; sign-out locks everything (spec US1 scenarios 1–7)

### Tests for User Story 1 (MANDATORY — write first, observe failing) ⚠️

- [X] T019 [P] [US1] Failing specs for sign-in page (required fields, wrong-credentials message reveals nothing else, redirect-if-authenticated, return-address continuation): `src/web/src/app/features/auth/sign-in.spec.ts`
- [X] T020 [P] [US1] Failing specs for projects overview (loading/empty/error triad, card shows name/description/owner, open navigates): `src/web/src/app/features/projects/projects.spec.ts`
- [X] T021 [P] [US1] Failing specs for workspace state service (one status-filtered query per column, truthful `totalCount` per column, project header load, view preference persisted to `sessionStorage` — restored after reload within the session, cleared on sign-out): `src/web/src/app/features/tasks/workspace/workspace-state.spec.ts`
- [X] T022 [P] [US1] Failing specs for board view (exactly four columns with counts; card facts: title, priority, due date + overdue badge, assignee/unassigned, labels with +N overflow; swipeable single-column mode at narrow viewport with current-column indicator): `src/web/src/app/features/tasks/workspace/board.spec.ts`
- [X] T023 [P] [US1] Failing specs for list view + view toggle (same tasks and facts, toggle persists for the session): `src/web/src/app/features/tasks/workspace/list.spec.ts`

### Implementation for User Story 1

- [X] T024 [US1] Sign-in page (typed reactive form → generated auth service, store session, navigate to `/projects` or return address): `src/web/src/app/features/auth/sign-in.ts` + `sign-in.html`
- [X] T025 [US1] Projects overview page + state (paged projects query, cards, open project): `src/web/src/app/features/projects/projects.ts` + `projects-state.ts`
- [X] T026 [US1] Workspace state service (per-column queries via generated client, project header, view preference signal): `src/web/src/app/features/tasks/workspace/workspace-state.ts`
- [X] T027 [US1] Board view + task card component (columns, truthful counts, card facts, overflow handling): `src/web/src/app/features/tasks/workspace/board.ts` + `task-card.ts`
- [X] T028 [US1] Swipeable single-column board at narrow widths (one column at a time, swipe/tab navigation, current-column indicator, no horizontal page scroll): `board.ts` + `board.html` responsive styles
- [X] T029 [US1] List view + board/list toggle: `src/web/src/app/features/tasks/workspace/list.ts` + `view-toggle.ts`
- [X] T030 [US1] E2E journey + browser evidence at desktop and ~360 px (sign-in → projects → board → toggle → deep-link redirect → sign-out; traces/screenshots retained): `src/web/e2e/us1-signin-survey.spec.ts`

**Checkpoint**: MVP — demonstrable sign-in-to-board slice against the live stack

---

## Phase 4: User Story 2 - Find and Triage Tasks (Priority: P2)

**Goal**: Search, single-select-per-dimension filters, sorting, and status moves (drag + keyboard) with optimistic updates

**Independent Test**: Known keyword search narrows results with count; stacked filters intersect; filtered-empty state offers clear; a drag move survives full reload; keyboard-only move works (spec US2 scenarios 1–7)

### Tests for User Story 2 (MANDATORY — write first, observe failing) ⚠️

- [X] T031 [P] [US2] Failing specs for filter model → query-param mapping (one value per dimension: status, priority, assignee, label, due range, overdue; combinable with search; defaults createdAt/desc): `src/web/src/app/features/tasks/workspace/filters.spec.ts`
- [X] T032 [P] [US2] Failing specs for filter bar UI (active-filter chips, individual remove, clear-all, member/label pickers fed from project data): `src/web/src/app/features/tasks/workspace/filter-bar.spec.ts`
- [X] T033 [P] [US2] Failing specs for search + filtered-empty state (case-insensitive term, visible result count, designed no-match state with clear action distinct from error) extending `src/web/src/app/features/tasks/workspace/workspace-state.spec.ts`
- [X] T034 [P] [US2] Failing specs for status moves (optimistic move, rollback + plain-language retry on failure, keyboard move menu asserted from both a board card and a list row, board collapse to matching column under status filter with one-step clear): `src/web/src/app/features/tasks/workspace/status-move.spec.ts`
- [X] T035 [P] [US2] Failing specs for list sorting (createdAt default newest, dueDate asc puts null-due last, priority, title) extending `src/web/src/app/features/tasks/workspace/list.spec.ts`

### Implementation for User Story 2

- [X] T036 [US2] Filter state + query mapping driving board columns and list from one `WorkspaceFilters` signal: `src/web/src/app/features/tasks/workspace/workspace-state.ts`
- [X] T037 [US2] Filter bar + search components (chips, clear-all, pickers; members/labels loaded via generated client): `src/web/src/app/features/tasks/workspace/filter-bar.ts`
- [X] T038 [US2] Board collapse to the matching column while a status filter is active (visible cue + one-step clear): `src/web/src/app/features/tasks/workspace/board.ts`
- [X] T039 [US2] CDK drag-drop between columns + keyboard status-move control + `LiveAnnouncer` move announcements: `src/web/src/app/features/tasks/workspace/board.ts`, `task-card.ts`, `status-menu.ts`
- [X] T040 [US2] Optimistic single-field status update with rollback and retry toast: `src/web/src/app/features/tasks/workspace/workspace-state.ts`
- [X] T041 [US2] List sorting controls bound to sortBy/sortDir: `src/web/src/app/features/tasks/workspace/list.ts`
- [X] T042 [US2] Truthful-count load-more: per-column on the board, pagination on the list (`totalCount`-driven): `workspace-state.ts`, `board.ts`, `list.ts`
- [X] T043 [US2] E2E journey + browser evidence (search → stacked filters → filtered-empty + clear → drag To Do→In Review persists after reload → keyboard-only move): `src/web/e2e/us2-triage.spec.ts`

**Checkpoint**: Board triage loop complete — the demo's visual core works end to end

---

## Phase 5: User Story 3 - Inspect a Task in Detail (Priority: P3)

**Goal**: Deep-linkable detail panel with all fields, comments (add / edit-own / permission-gated delete), and the audit trail

**Independent Test**: Seeded task with comments + history shows every field and deliberate absent-values; thread is oldest-first with edited markers; own-comment-only edit controls; audit lists actor/time/old→new (spec US3 scenarios 1–8)

### Tests for User Story 3 (MANDATORY — write first, observe failing) ⚠️

- [X] T044 [P] [US3] Failing specs for detail state service (task + comments + activity as paged state, load-more appends without losing place): `src/web/src/app/features/tasks/task-detail-state.spec.ts`
- [X] T045 [P] [US3] Failing specs for detail panel (title, description, status, priority, assignee, due date + overdue, full label list, created/updated times; "No description"/"Unassigned"/"No due date" presentations; Escape/close returns to workspace; direct-address open): `src/web/src/app/features/tasks/task-detail.spec.ts`
- [X] T046 [P] [US3] Failing specs for comments (oldest-first with author + time, edited marker, add form 1–2000 validation, edit control on own comments only, delete per author/owner/Admin matrix with confirm): `src/web/src/app/features/tasks/comments.spec.ts`
- [X] T047 [P] [US3] Failing specs for activity rendering (Created, FieldChanged with old→new values, LabelAdded/LabelRemoved; chronological; read-only): `src/web/src/app/features/tasks/activity.spec.ts`

### Implementation for User Story 3

- [X] T048 [US3] Task detail state service: `src/web/src/app/features/tasks/task-detail-state.ts`
- [X] T049 [US3] Detail overlay panel on the routed task address (focus-trapped dialog over the workspace, close/Escape navigates back): `src/web/src/app/features/tasks/task-detail.ts` + `task-detail.html`
- [X] T050 [US3] Comments section (thread, add, edit-own, permission-gated delete via confirm dialog): `src/web/src/app/features/tasks/comments.ts`
- [X] T051 [US3] Activity section with load-more (user-facing label: "Activity" — the spec's "audit history" concept): `src/web/src/app/features/tasks/activity.ts`
- [X] T052 [US3] E2E journey + browser evidence (open from board, list, and direct link; absent-value task; add + edit own comment; verify no edit control on another author's; delete with confirm; audit entries appear): `src/web/e2e/us3-detail.spec.ts`

**Checkpoint**: Data depth + permission model visibly demonstrable

---

## Phase 6: User Story 4 - Create and Edit Tasks (Priority: P4)

**Goal**: Create (title-only fast path through full form), edit with dirty-fields-only saves, clear/unassign, delete with confirmation, discard protection

**Independent Test**: Title-only create lands in To Do/Medium; invalid title blocked inline; edits reflect in board/list/detail and add one audit row per changed field; delete removes everywhere after named confirmation (spec US4 scenarios 1–7)

### Tests for User Story 4 (MANDATORY — write first, observe failing) ⚠️

- [X] T053 [P] [US4] Failing specs for the task form (visible defaults To Do/Medium; title required 1–200 inline; description ≤4000; due-date format; assignee list = project members only; label list = project labels only): `src/web/src/app/features/tasks/task-form.spec.ts`
- [X] T054 [P] [US4] Failing specs for edit semantics (dirty-fields-only submission, explicit null to clear due date/assignee, platform 400 `errors` mapped onto the offending controls, unknown errors → form-level) extending `src/web/src/app/features/tasks/task-form.spec.ts`
- [X] T055 [P] [US4] Failing specs for destructive protections (delete confirm names the task and warns permanent; unsaved-changes discard confirmation): `src/web/src/app/features/tasks/form-guard.spec.ts`

### Implementation for User Story 4

- [X] T056 [US4] Task form component (create + edit modes, typed reactive form, defaults, member/label pickers): `src/web/src/app/features/tasks/task-form.ts` + `task-form.html`
- [X] T057 [US4] Create/edit wiring (create entry from workspace; edit from detail; dirty-diff single-request save + label attach/detach diff; views refresh): `task-form.ts` + `src/web/src/app/features/tasks/workspace/workspace-state.ts`
- [X] T058 [US4] Server validation mapping into controls via the platform problem mapper in `src/web/src/app/platform/http/problem.ts` (input never lost on failure): `src/web/src/app/features/tasks/task-form.ts`
- [X] T059 [US4] Delete-task flow (confirmation naming the task; open detail closes; disappears from board/list): `src/web/src/app/features/tasks/task-detail.ts` + `workspace-state.ts`
- [X] T060 [US4] Unsaved-changes guard with discard confirmation on leave/close: `src/web/src/app/features/tasks/form-guard.ts`
- [X] T061 [US4] E2E journey + browser evidence (title-only create → To Do/Medium; validation blocks; multi-field edit reflects everywhere + audit rows per field; clear due/assignee; discard confirm; delete confirm): `src/web/e2e/us4-create-edit.spec.ts`

**Checkpoint**: Full task lifecycle demonstrable with validation and confirmations

---

## Phase 7: User Story 5 - Trust the Client When Things Go Wrong (Priority: P5)

**Goal**: Expired-session recovery, not-available treatments, retryable errors, input retention, loading skeletons, designed empty states — everywhere

**Independent Test**: Forced expiry mid-use → notice → re-sign-in → same screen; dead/foreign links → not-available; API-down load → retry succeeds after recovery; failed save keeps input; every screen has its designed triad (spec US5 scenarios 1–6)

### Tests for User Story 5 (MANDATORY — write first, observe failing) ⚠️

- [X] T062 [P] [US5] Failing specs for the expired-session flow (mid-action rejection → session cleared + notice on sign-in + return to prior screen; no stale data rendered) extending `src/web/src/app/platform/auth/auth.interceptor.spec.ts` and `src/web/src/app/features/auth/sign-in.spec.ts`
- [X] T063 [P] [US5] Failing specs for error surfaces (retry action on every data-load failure; failed saves retain form input; refusals leave screens usable) extending `projects.spec.ts`, `workspace-state.spec.ts`, `task-detail-state.spec.ts`, `task-form.spec.ts`
- [X] T064 [P] [US5] Failing specs for the state triad (loading skeletons per screen; designed empty states: no projects, empty column, filtered-empty vs error distinction, no comments, no history) extending the respective feature specs

### Implementation for User Story 5

- [X] T065 [US5] Session-expired notice + return-to-place polish on sign-in; audit that no token or credential ever appears in addresses or logs: `src/web/src/app/features/auth/sign-in.ts` + `src/web/src/app/platform/auth/session-store.ts`
- [X] T066 [US5] Retry affordances and failed-save input retention across all surfaces: `projects.ts`, `workspace-state.ts`, `board.ts`, `list.ts`, `task-detail.ts`, `comments.ts`, `task-form.ts`
- [X] T067 [US5] Loading skeletons + designed empty states for every data-bearing screen (FR-029 triad complete, raw technical text nowhere): feature templates + `src/web/src/app/design-system/empty-state.ts` usage
- [X] T068 [US5] E2E resilience journey + browser evidence (forced expiry → return-to-place; unknown/foreign task address → not-available; API stopped → error state → retry after restart succeeds; failed save retains input; mid-session reload restores signed-in view): `src/web/e2e/us5-resilience.spec.ts`

**Checkpoint**: All five stories complete and independently demonstrated

---

## Phase 8: Polish & Cross-Cutting Concerns

- [X] T069 [P] Produce the state inventory (SC-006) and the capability audit against `specs/002-taskflow-web/contracts/api-consumption.md` (SC-008: zero unsupported affordances, zero admin screens): `specs/002-taskflow-web/state-inventory.md`
- [X] T070 [P] Keyboard-only full-narrative pass with visible-focus audit (SC-004) recorded as e2e evidence: `src/web/e2e/keyboard-narrative.spec.ts`
- [X] T071 [P] Reduced-motion honoring + ~360 px sweep of all five journeys (SC-005, FR-031): viewport/motion projects in `src/web/e2e/playwright.config.ts` + evidence
- [X] T072 Performance verification at demo volume (SC-001: board ≤3 interactions/≤2 s waits; SC-003: <1 s interactions; SC-009: reload <2 s) with measured evidence stored in `specs/002-taskflow-web/evidence/`
- [X] T073 [P] Documentation: `src/web/README.md` (setup, scripts, client regeneration, sessionStorage trade-off) + root `README.md` frontend section linking `specs/002-taskflow-web/quickstart.md`
- [X] T074 Final gates + demo dry-run: backend CI parity (`dotnet format --verify-no-changes && dotnet build -warnaserror && dotnet test`) and frontend parity (`npm run lint && npm run format:check && npm run build && npm test && npm run e2e`); verify `git diff` shows zero `src/backend` changes; execute the quickstart 10-minute demo path (SC-002) with final browser evidence

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → no dependencies
- **Foundational (Phase 2)** → depends on Setup; **blocks all stories** (generated client, auth plumbing, shell, primitives)
- **US1 (Phase 3)** → depends on Foundational; delivers the workspace base
- **US2 (Phase 4)** → depends on US1 (extends `workspace-state`, `board`, `list`)
- **US3 (Phase 5)** → depends on US1 (opens from board/list); independent of US2
- **US4 (Phase 6)** → depends on US1 + US3 (edit entry lives in the detail panel)
- **US5 (Phase 7)** → depends on US1–US4 (states attach to every surface); foundational error machinery already exists, this phase completes and proves it
- **Polish (Phase 8)** → depends on all stories

Note: unlike a greenfield backend, these UI stories intentionally layer on US1's
workspace — each checkpoint is still an independently *demonstrable, testable*
increment per the spec's independent-test criteria.

### Parallel Opportunities

- Setup: T002–T006 in parallel after T001
- Foundational: T010, T011, T014, T016, T017 parallel; T012→T013 sequential (interceptor uses store); T015 after T012–T014
- Every story phase: all its test tasks [P] together first; then implementation tasks touching different files in parallel
- After US1 completes, **US2 and US3 can proceed in parallel** (different files: workspace filter/drag vs task detail feature)
- Polish: T069, T070, T071, T073 in parallel; T072 and T074 last

### Parallel Example: User Story 1

```bash
# Write all US1 failing specs together (before any implementation):
Task: "Failing specs for sign-in page in src/web/src/app/features/auth/sign-in.spec.ts"
Task: "Failing specs for projects overview in src/web/src/app/features/projects/projects.spec.ts"
Task: "Failing specs for workspace state in src/web/src/app/features/tasks/workspace/workspace-state.spec.ts"
Task: "Failing specs for board view in src/web/src/app/features/tasks/workspace/board.spec.ts"
Task: "Failing specs for list view + toggle in src/web/src/app/features/tasks/workspace/list.spec.ts"

# Then implement, parallel where files differ:
Task: "Sign-in page in src/web/src/app/features/auth/"
Task: "Projects overview in src/web/src/app/features/projects/"
```

---

## Implementation Strategy

### MVP First (Phases 1–3 only)

1. Phase 1 Setup → Phase 2 Foundational (blocking)
2. Phase 3 US1 → **STOP and VALIDATE**: run `us1-signin-survey` e2e against the live stack, capture evidence
3. This alone is a credible demo: sign in → projects → populated board → list → sign out

### Incremental Delivery

- Each story checkpoint ends with its e2e journey + browser evidence before the next
  story begins (Constitution XIII: no "done" without rendered proof)
- Commit per task or logical group (Conventional Commits; never mix stories)
- After US2 the demo gains its wow-moment (drag triage); US3 adds depth; US4 completes
  the lifecycle; US5 makes it bulletproof; Polish certifies SC-001…SC-009

### Notes

- [P] = different files, no incomplete dependencies
- Verify each spec fails for the expected reason before implementing (Principle IV)
- Generated `src/app/platform/api/generated/` is regenerated only via `npm run generate:api` — never edited
- Any UI affordance not present in `contracts/api-consumption.md` is a scope violation (FR-033)
