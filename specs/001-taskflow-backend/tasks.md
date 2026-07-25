---

description: "Task list for TaskFlow Task Management Backend (001-taskflow-backend)"
---

# Tasks: TaskFlow Task Management Backend

**Input**: Design documents from `/specs/001-taskflow-backend/`

**Prerequisites**: plan.md, spec.md (5 clarifications), research.md, data-model.md,
contracts/rest-api.md, quickstart.md — all present

**Tests**: MANDATORY (Constitution Principle IV — Test-Driven Implementation). Every
story phase lists its test tasks before its implementation tasks; tests MUST be
written first and observed failing for the expected reason before implementation.
Test split per research R11: pure logic → `tests/backend/TaskFlow.UnitTests`; all data paths
and endpoint behavior → `tests/backend/TaskFlow.IntegrationTests` against real PostgreSQL
(Testcontainers). No InMemory/SQLite anywhere (Principle V).

**Organization**: Tasks grouped by user story (US1–US5 from spec.md) so each story is
independently implementable and testable. Every commit: Conventional Commits, one
logical change, builds green (constitution Workflow gate).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1–US5 (user-story phases only)

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Repository and solution scaffold matching plan.md's structure

- [x] T001 Create solution scaffold: `TaskFlow.sln`; projects
      `src/backend/TaskFlow.Api` (web), `src/backend/TaskFlow.Application`,
      `src/backend/TaskFlow.Domain`, `src/backend/TaskFlow.Infrastructure`
      (classlib, net10.0); test projects `tests/backend/TaskFlow.UnitTests`,
      `tests/backend/TaskFlow.IntegrationTests` (xUnit v3); project references per plan
      (Api→Application+Infrastructure; Infrastructure→Application;
      Application→Domain; tests→Api+Application+Domain+Infrastructure); verify
      existing `.gitignore` covers .NET artifacts and local secret files
- [x] T002 [P] Add root `Directory.Build.props` (`<Nullable>enable</Nullable>`,
      `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, `<LangVersion>14`,
      `ImplicitUsings`) and `.editorconfig` (file-scoped namespaces, .NET
      conventions) — constitution Principle III
- [x] T003 [P] Add `docker-compose.yml`: `postgres:17-alpine`, healthcheck, named
      volume, local-only credentials documented as non-sensitive (research R3)
- [x] T004 Add NuGet references — Api: `Microsoft.AspNetCore.OpenApi`,
      `Swashbuckle.AspNetCore.SwaggerUI`,
      `Microsoft.AspNetCore.Authentication.JwtBearer`; Infrastructure:
      `Npgsql.EntityFrameworkCore.PostgreSQL` 10.x, `EFCore.NamingConventions`,
      `Microsoft.EntityFrameworkCore.Design`, `Microsoft.Extensions.Identity.Core`;
      Application: `Microsoft.EntityFrameworkCore` (abstractions for DbSet);
      UnitTests: xUnit v3, `FluentAssertions` **7.x pinned**, `Moq`;
      IntegrationTests: those plus `Testcontainers.PostgreSql`,
      `Testcontainers.XunitV3`, `Microsoft.AspNetCore.Mvc.Testing` (research R11)
- [x] T005 [P] Add `.github/workflows/ci.yml`: on push/PR — restore → `dotnet format
      --verify-no-changes` → `dotnet build -warnaserror` → `dotnet test` (unit then
      integration) on ubuntu-latest (research R15)
- [x] T006 [P] Add `src/web/README.md` stub reserving the future frontend location
      (FR-031); no UI code

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Domain model, persistence, auth plumbing, host composition, and test
harness that every story builds on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T007 Create Domain entities and enums per data-model.md in
      `src/backend/TaskFlow.Domain/`: `User`, `Project`, `ProjectMember`, `TaskItem`,
      `Label`, `TaskLabel`, `Comment`, `TaskActivity`; enums `UserRole`,
      `TaskStatus` (ToDo/InProgress/InReview/Done), `TaskPriority`
      (Low/Medium/High/Critical), `ActivityType`, `ActivityField`; Guid v7 ids
      (`Guid.CreateVersion7()`), UTC timestamp properties
- [x] T008 Create Application common + abstractions in
      `src/backend/TaskFlow.Application/`: `Common/ServiceResult.cs` (Success |
      Failure{Validation, Unauthorized, Forbidden, NotFound, Conflict}, ~50 lines per
      research R7), `Common/PagedResult.cs` + `Common/PagingParameters.cs` (page ≥1
      default 1, pageSize 1–100 default 20 — FR-023),
      `Abstractions/ITaskFlowDbContext.cs` (DbSets + SaveChangesAsync),
      `Abstractions/IJwtTokenService.cs`
- [x] T009 Create `src/backend/TaskFlow.Infrastructure/Persistence/TaskFlowDbContext.cs`
      implementing `ITaskFlowDbContext` + per-entity `IEntityTypeConfiguration` files
      under `Persistence/Configurations/`: snake_case naming convention, enum→text
      conversions, unique indexes (users lowercase email; labels
      `(project_id, lower(name))`), composite PKs (project_members, task_labels),
      cascades and `date`/DateOnly due_date per data-model.md; plus
      `Persistence/DesignTimeDbContextFactory.cs`
- [x] T010 Build integration test harness in `tests/backend/TaskFlow.IntegrationTests/`:
      Testcontainers `postgres:17-alpine` assembly fixture (one container per
      assembly), `TaskFlowWebApplicationFactory` (WebApplicationFactory with
      connection-string + test JWT signing key overrides via configuration),
      per-test-class database reset strategy, auth helper to register/login test
      users (research R11)
- [x] T011 Write failing integration test `tests/backend/TaskFlow.IntegrationTests/
      Persistence/MigrationTests.cs`: applying all EF migrations to an empty
      PostgreSQL database succeeds and creates the 8 expected tables (Principle V) —
      observe it fail (no migration exists yet)
- [x] T012 Create initial EF Core migration in
      `src/backend/TaskFlow.Infrastructure/Persistence/Migrations/` (`dotnet ef
      migrations add InitialSchema`); run T011 test and show it green
- [x] T013 [P] Write failing unit tests `tests/backend/TaskFlow.UnitTests/Security/
      JwtTokenServiceTests.cs`: token carries user id/email/role claims and expiry;
      startup options validation rejects missing/short (<32 bytes) signing key
- [x] T014 Implement `src/backend/TaskFlow.Infrastructure/Security/JwtTokenService.cs`
      + `JwtSettings` (60-min default lifetime, fail-fast validation per research R4)
      and register `PasswordHasher<User>` in
      `src/backend/TaskFlow.Infrastructure/DependencyInjection.cs`; T013 green
- [x] T015 [P] Write failing unit tests `tests/backend/TaskFlow.UnitTests/Api/
      ResultMappingTests.cs`: each ServiceResult failure kind maps to the correct
      RFC 9457 response (400/401/403/404/409) with no internal details
- [x] T016 Compose the host in `src/backend/TaskFlow.Api/Program.cs` +
      `src/backend/TaskFlow.Api/Infrastructure/`: `AddValidation()` (built-in .NET 10,
      research R5), `AddProblemDetails` + `GlobalExceptionHandler.cs`
      (IExceptionHandler, research R6), JwtBearer authentication + `Admin` policy,
      camelCase JSON + string enums, built-in OpenAPI (`AddOpenApi`/`MapOpenApi`) +
      Swagger UI at `/swagger` (Development), health checks with
      `AddDbContextCheck` mapped at `/health` with JSON component writer (FR-030),
      JSON console logging (research R9), CORS policy from `Cors:AllowedOrigins`
      (research R13), route-group scaffolding `/api/v1`
- [x] T017 Implement `src/backend/TaskFlow.Api/Infrastructure/CurrentUser.cs`
      (claims accessor: id, role, IsAdmin) and
      `src/backend/TaskFlow.Api/Infrastructure/ResultExtensions.cs` (ServiceResult →
      Results mapping); T015 green

**Checkpoint**: Foundation ready — `dotnet build -warnaserror` clean; migration and
JWT/mapping tests green; user story phases can begin

---

## Phase 3: User Story 1 — Manage Projects and Tasks End-to-End (Priority: P1) 🎯 MVP

**Goal**: Register/sign in, create projects, manage members by email, create/assign
tasks, move them through statuses — the interview centerpiece (spec US1)

**Independent Test**: Register user → create project with second member → create task
→ assign → patch status/priority/due date → read back all changes; unauthenticated
calls refused (spec US1 acceptance scenarios 1–7)

### Tests for User Story 1 (MANDATORY — write first, per Constitution Principle IV) ⚠️

> Write these, observe them fail (404s — endpoints don't exist), then implement

- [x] T018 [P] [US1] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Auth/AuthEndpointTests.cs`: register 201 (Member role, no password echo —
      FR-006), duplicate email 409, invalid payloads 400 with field-level `errors`
      (email format, password 8–128, displayName ≤100), login 200 with
      token+expiry+user, wrong credentials 401, `GET /api/v1/users/me` 200 with
      token / 401 without (contract Auth section)
- [x] T019 [P] [US1] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Projects/ProjectEndpointTests.cs`: create 201 → creator is owner AND member
      (FR-007), list shows only caller's projects (FR-009), get 200 for member /
      404 for non-member (concealment), patch/delete by owner 200/204 with cascade,
      name validation 400; members: list 200 with names+emails, add-by-email 201 /
      unknown email 404 / duplicate 409 (Edge Cases), remove 204 → removed user's
      tasks unassigned (FR-010), owner removal 409
- [x] T020 [P] [US1] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Tasks/TaskCrudEndpointTests.cs`: create with title only → ToDo/Medium/no
      assignee/no due date defaults (US1-S4), create full 201, non-member assignee
      400 (FR-014), get 200/404-concealment, PATCH merge semantics — only provided
      fields change, explicit nulls clear description/dueDate/assigneeId, LWW
      per-field (research R8), status/priority accept display strings and reject
      unknown values 400 listing allowed (Edge Cases), past due date accepted,
      delete 204 (FR-015), unauthenticated 401 on every route (US1-S7); assert
      activity rows (Created + one FieldChanged per changed field) exist in the
      database after mutations, written in the same transaction (FR-024)

### Implementation for User Story 1

- [x] T021 [US1] Implement `src/backend/TaskFlow.Application/Auth/`: request/response
      DTOs with DataAnnotations (email ≤254 + pattern, password 8–128, displayName
      1–100 per data-model.md), `AuthService` (register: normalize lowercase email,
      unique check, hash via `PasswordHasher<User>`; login: verify + issue token via
      `IJwtTokenService`; me)
- [x] T022 [US1] Map auth endpoints in
      `src/backend/TaskFlow.Api/Endpoints/AuthEndpoints.cs`
      (`/api/v1/auth/register|login`, `/api/v1/users/me`); T018 green
- [x] T023 [US1] Implement `src/backend/TaskFlow.Application/Projects/`: DTOs +
      `ProjectService` — create (owner + membership row, one transaction), paged
      list (member-scoped; Admin-all path ready per FR-004), get with 404
      concealment, update, delete; membership ops — add by exact email (404/409),
      remove (unassign member's tasks in-transaction, owner 409), paged member list
- [x] T024 [US1] Map project + member endpoints in
      `src/backend/TaskFlow.Api/Endpoints/ProjectEndpoints.cs` per contract; T019
      green
- [x] T025 [US1] Implement `src/backend/TaskFlow.Application/Tasks/`: DTOs
      (TaskDto with computed `isOverdue` per research R14) + `TaskService` core —
      create (defaults, member+assignee validation), get, PATCH-merge update
      (per-field apply, assignee membership check, `TaskActivity` rows Created/
      FieldChanged with old/new display values in the same SaveChanges — FR-024),
      delete; activity recording helper `Tasks/ActivityRecorder.cs`
- [x] T026 [US1] Map task CRUD endpoints in
      `src/backend/TaskFlow.Api/Endpoints/TaskEndpoints.cs`
      (`POST/GET /api/v1/projects/{projectId}/tasks` create only for now,
      `GET/PATCH/DELETE /api/v1/tasks/{taskId:guid}`); T020 green
- [x] T027 [US1] Story verification (constitution evidence gate): fresh
      `dotnet build -warnaserror` + `dotnet test` output all green; manual Swagger
      walkthrough of US1 scenarios 1–7 per quickstart.md; record evidence in the
      task-completion notes

**Checkpoint**: US1 fully functional and independently demonstrable — the MVP

---

## Phase 4: User Story 2 — Role-Based Access Control (Priority: P2)

**Goal**: Admin full-participant bypass, user/role administration with last-admin
guard, and the complete refusal matrix (spec US2, clarifications 2 & 3)

**Independent Test**: Seed Admin + two Members; Member B cannot see/modify Member A's
project (404), Admin can view/modify/author without membership; role changes take
effect; last Admin demotion refused (spec US2 scenarios)

### Tests for User Story 2 (MANDATORY — write first, per Constitution Principle IV) ⚠️

- [x] T028 [P] [US2] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Authorization/AuthorizationMatrixTests.cs` implementing the contract's
      authorization matrix row-by-row: anon 401 everywhere; non-member 404
      concealment on every project-scoped route; plain member 403 on project
      edit/membership/delete (US2-S5); Admin succeeds on view + modify + author
      (create task, comment once US3 lands — task authoring now) in a project they
      don't belong to (US2-S2, FR-004)
- [x] T029 [P] [US2] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Users/UserAdminEndpointTests.cs`: `GET /api/v1/users` Admin-only paged list
      (403 for Member — US2-S6), `PUT /api/v1/users/{id}/role` promote/demote 200
      taking effect on next request (US2-S3), unknown user 404, last-admin demotion
      409 (US2-S4, FR-005)

### Implementation for User Story 2

- [x] T030 [US2] Implement `src/backend/TaskFlow.Application/Users/`: DTOs +
      `UserService` — paged list, role change with transactional last-admin guard
      (FR-005)
- [x] T031 [US2] Map user admin endpoints in
      `src/backend/TaskFlow.Api/Endpoints/UserEndpoints.cs` under the `Admin`
      policy; T029 green
- [x] T032 [US2] Admin-bypass sweep: audit every membership/owner check in
      `ProjectService`/`TaskService` (and `AuthService.me`) to honor
      `CurrentUser.IsAdmin` per FR-004 full-participant clarification; extract a
      single `ProjectAccessGuard` helper in
      `src/backend/TaskFlow.Application/Common/ProjectAccessGuard.cs` so the rule
      lives in one place; T028 green
- [x] T033 [US2] Story verification: fresh build+test evidence; Swagger demo of the
      matrix (Member refusals + Admin bypass + last-admin 409)

**Checkpoint**: US1 + US2 — authorization matrix (SC-005) enforced and proven

---

## Phase 5: User Story 3 — Collaborate with Comments and Labels (Priority: P3)

**Goal**: Task comments with author/owner/Admin permission rules; per-project labels
with case-insensitive uniqueness, attach/detach with activity entries (spec US3)

**Independent Test**: Two members comment; author edits (isEdited) and deletes own;
owner/Admin delete but cannot edit others'; labels create/409-dup/attach/detach;
label deletion detaches everywhere (spec US3 scenarios)

### Tests for User Story 3 (MANDATORY — write first, per Constitution Principle IV) ⚠️

- [x] T034 [P] [US3] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Comments/CommentEndpointTests.cs`: post 201, list oldest-first paged
      (FR-016), body validation 1–2000 400, author edit 200 sets `isEdited`
      (US3-S2), non-author edit 403 including owner and Admin (FR-017 edit is
      author-only), delete matrix author/owner/Admin 204 vs plain member 403,
      non-member 404
- [x] T035 [P] [US3] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Labels/LabelEndpointTests.cs`: create 201 with color pattern validation,
      case-insensitive duplicate 409 (US3-S6), paged list, attach 204 idempotent +
      `LabelAdded` activity once, cross-project attach 400 (Edge Cases), detach 204
      + `LabelRemoved` activity, label delete 204 detaches from all tasks
      (US3-S5, FR-019), create-task with `labelIds` attaches at creation (contract)

### Implementation for User Story 3

- [x] T036 [US3] Implement `src/backend/TaskFlow.Application/Comments/`: DTOs +
      `CommentService` (add, paged oldest-first list, author-only edit with
      isEdited, author/owner/Admin delete)
- [x] T037 [US3] Map comment endpoints in
      `src/backend/TaskFlow.Api/Endpoints/CommentEndpoints.cs`; T034 green
- [x] T038 [US3] Implement `src/backend/TaskFlow.Application/Labels/`: DTOs +
      `LabelService` (create with case-insensitive per-project uniqueness, paged
      list, delete, attach/detach with same-project guard + activity rows via
      `ActivityRecorder`); extend `TaskService.Create` to accept `labelIds`
- [x] T039 [US3] Map label endpoints in
      `src/backend/TaskFlow.Api/Endpoints/LabelEndpoints.cs` (project labels +
      task attach/detach routes); T035 green
- [x] T040 [US3] Story verification: fresh build+test evidence; Swagger demo of
      comment permission matrix and label lifecycle

**Checkpoint**: US1–US3 independently functional

---

## Phase 6: User Story 4 — Find Work: Search, Filter, Sort, Paginate (Priority: P4)

**Goal**: Per-project task queries (search/filters/sort/pagination) plus the
cross-project "assigned to me" view (spec US4 + clarification 1)

**Independent Test**: Against arranged data — each filter alone and combined,
case-insensitive search, due-date sort with nulls last, page 2 correctness,
beyond-last-page empty, assigned-to-me spans projects without leaking inaccessible
ones (spec US4 scenarios 1–7)

### Tests for User Story 4 (MANDATORY — write first, per Constitution Principle IV) ⚠️

- [x] T041 [P] [US4] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Tasks/TaskQueryEndpointTests.cs`: filter by status, priority, assigneeId,
      labelId, dueFrom/dueTo, overdue (dueDate < today UTC && status != Done —
      research R14) individually and combined (FR-020); case-insensitive search
      over title+description (FR-021); sort by createdAt/dueDate/priority/title
      asc+desc, default newest-first, priority ordered by rank not alphabet,
      null due dates last (FR-022); pagination envelope
      items/page/pageSize/totalCount/totalPages, pageSize cap 100, beyond-last-page
      → empty items + real metadata (FR-023, Edge Cases); unknown status/priority/
      sortBy 400 listing allowed values
- [x] T042 [P] [US4] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Tasks/AssignedToMeEndpointTests.cs`: `GET /api/v1/tasks/assigned-to-me`
      returns caller's assigned tasks across their projects with `project {id,name}`
      per item, honors the same filters/sort/paging minus assigneeId, never
      includes projects the caller cannot access, Admin sees own assignments not
      everything (US4-S7 + contract)

### Implementation for User Story 4

- [x] T043 [US4] Implement query pipeline in
      `src/backend/TaskFlow.Application/Tasks/TaskQueryService.cs` (+
      `TaskQueryParameters.cs` DTO): composable IQueryable filters, ILIKE search,
      sort map with priority-rank ordering and nulls-last due date, shared
      pagination; extend `GET /api/v1/projects/{projectId}/tasks` in
      `src/backend/TaskFlow.Api/Endpoints/TaskEndpoints.cs`; T041 green
- [x] T044 [US4] Implement assigned-to-me in `TaskQueryService` (assignee = caller,
      membership-scoped project join) + route in
      `src/backend/TaskFlow.Api/Endpoints/TaskEndpoints.cs`; T042 green
- [x] T045 [US4] Story verification: fresh build+test evidence; Swagger demo of
      combined filters + assigned-to-me; spot-check SC-004 (<1s) against arranged
      volume

**Checkpoint**: US1–US4 independently functional

---

## Phase 7: User Story 5 — View Audit Information (Priority: P5)

**Goal**: Chronological, paginated task history endpoint exposing the activity trail
recorded since US1 (spec US5)

**Independent Test**: Perform a known change sequence → history lists creation +
every field change with actor, timestamp, old/new values, in order; non-member 404
(spec US5 scenarios)

### Tests for User Story 5 (MANDATORY — write first, per Constitution Principle IV) ⚠️

- [x] T046 [P] [US5] Failing integration tests `tests/backend/TaskFlow.IntegrationTests/
      Activity/ActivityEndpointTests.cs`: `GET /api/v1/tasks/{taskId}/activity`
      chronological + paginated (FR-025); Created entry present (US5-S1); one entry
      per changed field with actor, occurredAtUtc, field, old/new display values —
      assignee changes show display names (US5-S2, data-model); label add/remove
      entries present; completeness sweep: every mutation type from US1/US3
      produces its entries (SC-006); non-member 404 (US5-S4); every entity exposes
      createdAtUtc/updatedAtUtc (US5-S3 spot-check via existing DTOs)

### Implementation for User Story 5

- [x] T047 [US5] Implement `src/backend/TaskFlow.Application/Activity/`: ActivityDto
      + `ActivityService` (paged chronological read with access guard) and map
      endpoint in `src/backend/TaskFlow.Api/Endpoints/ActivityEndpoints.cs`; T046
      green
- [x] T048 [US5] Story verification: fresh build+test evidence; Swagger demo — edit
      a task then show its full trail (SC-006)

**Checkpoint**: All five user stories independently functional

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Seed data, smoke suite, documentation, and final evidence — the
"clone → run → demo" experience (SC-001, SC-002, SC-007)

- [x] T049 [P] Failing-first integration test `tests/backend/TaskFlow.IntegrationTests/
      Seeding/SeedTests.cs` (idempotent: seeds when empty, no-ops when data exists;
      volumes match data-model profile) → implement deterministic seeder in
      `src/backend/TaskFlow.Infrastructure/Persistence/Seeding/DemoDataSeeder.cs`
      (fixed seed, curated titles; 8 users incl. `admin@taskflow.local`, 4 projects,
      ~240 tasks with ~15% overdue, 12–16 labels, ~150 comments, generated activity
      — research R12) + Development-only startup migrate+seed hook in
      `src/backend/TaskFlow.Api/Program.cs` (FR-028)
- [x] T050 [P] Add smoke suite `tests/backend/TaskFlow.IntegrationTests/Smoke/
      DemoJourneyTests.cs` with `[Trait("Category","Smoke")]`: full SC-007 journey
      (login → project → member → task → Done → activity) through the HTTP surface,
      plus `/health` 200 with database component and `/openapi/v1.json` reachable
      (FR-029/FR-030)
- [x] T051 [P] Write polished `README.md` per constitution Documentation standard:
      badges, feature overview, prerequisites, quickstart (mirror quickstart.md),
      demo credentials clearly marked fictional, test commands, architecture
      summary + link to docs, secrets posture, license note re FluentAssertions 7
      pin
- [x] T052 [P] Write `docs/ARCHITECTURE.md` with Mermaid diagrams: container/project
      view, request flow (endpoint → service → DbContext → activity write), ER
      diagram (reuse data-model.md), decision summaries linking ADRs
- [x] T053 [P] Write ADRs in `docs/adr/`: `0001-modular-monolith.md`,
      `0002-no-repository-layer.md`, `0003-jwt-without-aspnet-identity.md`,
      `0004-rfc9457-problem-details.md`, `0005-lww-patch-and-audit-trail.md`,
      `0006-testing-strategy-testcontainers.md` (content from research.md
      decisions/alternatives)
- [x] T054 [P] Write `docs/INTERVIEW_GUIDE.md`: 3-minute demo script (quickstart §3),
      per-principle talking points, "why NOT X" answers (Identity, Serilog,
      MediatR, repositories, microservices), known simplifications (no refresh
      tokens, no rate limiting, LWW) with revisit triggers
- [x] T055 Final sweep: run `git grep` secret patterns to confirm no committed
      secrets (Principle VII); verify appsettings contain placeholders only;
      confirm CORS defaults empty; delete any dead code/TODOs (Principle III)
- [x] T056 Final evidence run (constitution completion gate): `dotnet format
      --verify-no-changes` && `dotnet build -warnaserror` && `dotnet test`
      (full suite incl. Smoke) all green with fresh output captured; execute
      quickstart.md start-to-finish from a clean clone + `docker compose down -v`
      to validate SC-001 (<10 min) and SC-007 (<3 min); CI green on the branch

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — start immediately
- **Foundational (Phase 2)**: Depends on Setup — BLOCKS all user stories
- **US1 (Phase 3)**: Depends on Foundational — nothing else; **the MVP**
- **US2 (Phase 4)**: Depends on US1 (extends its services with admin bypass + uses
  its endpoints as matrix targets)
- **US3 (Phase 5)**: Depends on US1 (comments/labels hang off tasks); independent
  of US2 (its permission tests exercise owner/Admin paths but Admin plumbing exists
  from Foundational/US2 — run after US2 in priority order)
- **US4 (Phase 6)**: Depends on US1 (tasks) and US3 (labelId filter); independent
  of US5
- **US5 (Phase 7)**: Depends on US1 + US3 (reads activity types they record)
- **Polish (Phase 8)**: Depends on all stories (seed + smoke exercise everything)

### Within Each User Story

- Tests MUST be written and FAIL before implementation (Constitution Principle IV)
- DTOs/services before endpoints; endpoints before story verification
- Story verification task last — fresh build+test evidence required

### Parallel Opportunities

- Setup: T002, T003, T005, T006 in parallel after T001 (T004 needs T001)
- Foundational: T013+T015 in parallel after T008; T011 parallel with T013 after T010
- Every story's test tasks marked [P] can be written in parallel (different files)
- Polish: T049–T054 all parallel (different files); T055–T056 sequential last
- Different stories can proceed in parallel after their dependency story completes
  (e.g., US3 and US4's test authoring once US1 is done)

---

## Parallel Example: User Story 1

```bash
# Write all three failing endpoint test suites concurrently (different files):
Task: "Failing integration tests in tests/backend/TaskFlow.IntegrationTests/Auth/AuthEndpointTests.cs"
Task: "Failing integration tests in tests/backend/TaskFlow.IntegrationTests/Projects/ProjectEndpointTests.cs"
Task: "Failing integration tests in tests/backend/TaskFlow.IntegrationTests/Tasks/TaskCrudEndpointTests.cs"

# Then implement sequentially (shared Program.cs/route wiring): T021→T022→T023→T024→T025→T026
```

---

## Implementation Strategy

### MVP First (US1 only)

1. Phase 1 Setup → Phase 2 Foundational (CRITICAL: blocks everything)
2. Phase 3 US1 → **STOP and VALIDATE**: independent test criteria + Swagger demo
3. This alone is a demonstrable auth+projects+tasks API — the interview MVP

### Incremental Delivery

- Each story phase ends with a verification task producing fresh build/test
  evidence (constitution gate) — commit history shows story-by-story increments
- Priority order P1→P5 matches spec value: core CRUD → security story → collaboration
  → retrieval power → audit polish
- Suggested commit granularity: one commit per task (Conventional Commits), e.g.
  `test: add failing US1 auth endpoint tests (T018)` then
  `feat: implement auth service and endpoints (T021-T022)`

---

## Notes

- Total: **56 tasks** — Setup 6, Foundational 11, US1 10, US2 6, US3 7, US4 5,
  US5 3, Polish 8
- [P] = different files, no incomplete dependencies
- Every task references exact file paths; test tasks name the behaviors to assert
- Verify tests fail for the expected reason before implementing (red → green)
- No task is complete without the constitution's evidence rule: fresh command output
