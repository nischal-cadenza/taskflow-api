# TaskFlow API

A simplified, Jira-style task-management backend built as a professional
portfolio project — designed to be **easy to run, test, demonstrate, and
explain in a technical interview**.

**Stack**: .NET 10 · ASP.NET Core Minimal APIs · PostgreSQL 17 · EF Core 10
(Npgsql) · JWT auth · RFC 9457 Problem Details · OpenAPI + Swagger UI ·
xUnit v3 + Testcontainers · GitHub Actions

## What it does

- **Auth & roles** — register/login with JWT bearer tokens; `Admin` and
  `Member` roles. Authorization reads roles from the database per request, so
  role changes take effect immediately.
- **Projects & membership** — owners manage details and members (added by
  exact email); non-members can't even confirm a project exists (404
  concealment).
- **Tasks** — status (`To Do` → `Done`), priority, due dates, assignment
  (members only), PATCH with merge semantics (omitted fields untouched,
  explicit `null` clears).
- **Collaboration** — comments (author-only edit; author/owner/Admin delete)
  and per-project labels (case-insensitive uniqueness, cascade detach).
- **Finding work** — free-text search, combinable filters (status, priority,
  assignee, label, due-date range, overdue), rank-aware sorting, pagination
  everywhere, plus a cross-project "assigned to me" view.
- **Audit trail** — every task change is recorded (actor, field, old → new)
  in the same transaction and served as chronological history.
- **Operational surface** — `/health` (with database component),
  `/openapi/v1.json` (generated from code), Swagger UI in Development.

## Quickstart (~5 minutes)

Prerequisites: [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0)
and Docker.

```bash
# 1. Start PostgreSQL (local-only dev credentials, see docker-compose.yml)
docker compose up -d

# 2. Provide the one required secret — never committed (constitution rule)
dotnet user-secrets set "Jwt:SigningKey" "$(openssl rand -base64 48)" \
  --project src/backend/TaskFlow.Api

# 3. Run — Development mode migrates and seeds demo data automatically
dotnet run --project src/backend/TaskFlow.Api
```

Open **`/swagger`** on the printed localhost URL.

### Demo credentials (fictional, local-only)

| Account | Password |
|---|---|
| `admin@taskflow.local` (Admin) | `TaskFlow!Demo2026` |
| `taylor@taskflow.local` … `avery@taskflow.local` (Members) | `TaskFlow!Demo2026` |

The seeded dataset: 4 projects, 8 users, ~240 tasks (statuses, priorities,
overdue mix), 16 labels, ~150 comments, and a full audit history — enough to
make search, filtering, and pagination worth demonstrating.

### 3-minute demo script

1. `POST /api/v1/auth/login` as the admin → **Authorize** in Swagger UI.
2. `POST /api/v1/projects` → create "Interview Demo".
3. `POST /api/v1/projects/{id}/members` → add `taylor@taskflow.local`.
4. `POST /api/v1/projects/{id}/tasks` → title, priority `High`, assignee.
5. `PATCH /api/v1/tasks/{taskId}` → `{"status": "Done"}`.
6. `GET /api/v1/tasks/{taskId}/activity` → the full audited trail.
7. Bonus: `GET /api/v1/projects/{id}/tasks?overdue=true&sortBy=dueDate`.

## Web client

A polished Angular 22 demonstration UI lives in [`src/web`](src/web) (feature
`002-taskflow-web`): sign-in, projects, a Kanban board with drag + keyboard status
moves (swipeable single column at phone widths), search and single-select filters,
a task detail panel with comments and the audit trail, and full
loading/empty/error/expired-session states.

```bash
cd src/web && npm ci && npm start     # http://localhost:4200 — backend must be running
```

The dev server proxies `/api` to `localhost:5153`, so no CORS or backend changes are
needed. Sign in with a demo account above. Details, scripts, and the API-client
regeneration workflow: [src/web/README.md](src/web/README.md) · full run/test guide:
[specs/002-taskflow-web/quickstart.md](specs/002-taskflow-web/quickstart.md).

## Tests

```bash
dotnet test tests/backend/TaskFlow.UnitTests          # pure logic — no Docker needed
dotnet test tests/backend/TaskFlow.IntegrationTests   # real PostgreSQL 17 via Testcontainers
dotnet test tests/backend/TaskFlow.IntegrationTests --filter "Category=Smoke"   # demo journey only

# Everything, exactly as CI runs it:
dotnet format --verify-no-changes && dotnet build -warnaserror && dotnet test

# Frontend gates (CI parity) and e2e journeys against the live stack:
cd src/web && npm run lint && npm run format:check && npm run build && npm test -- --watch=false
cd src/web && npm run e2e
```

Testing philosophy: **no in-memory database anywhere**. Every data path is
verified against real PostgreSQL (Testcontainers spins one container per test
run; each test class gets its own database). Migrations are themselves under
test: one test applies them to an empty database and checks the schema.

## Architecture in one paragraph

One deployable ASP.NET Core host, compile-time layered into four projects
under `src/backend`: **Domain** (entities + enums, zero dependencies) ←
**Application** (use-case services, DTOs, the authorization guard) ←
**Infrastructure** (EF Core + Npgsql, migrations, JWT issuance, seeding) ←
**Api** (endpoints, ProblemDetails, OpenAPI, composition root). Exactly two
custom abstractions exist — `ITaskFlowDbContext` and `IJwtTokenService` —
each a genuine DI/test seam. No microservices, no CQRS libraries, no event
sourcing, no repository layer: every "why not X?" is answered in
[docs/adr](docs/adr) and the diagrams live in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Interview walkthrough:
[docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md). Folder boundaries and placement
rules: [docs/architecture/REPOSITORY_STRUCTURE.md](docs/architecture/REPOSITORY_STRUCTURE.md).

## Configuration & secrets

| Setting | Source | Notes |
|---|---|---|
| `ConnectionStrings:taskflow` | appsettings / env | Committed default targets the local compose database only |
| `Jwt:SigningKey` | **user-secrets / env only** | Required, ≥32 bytes; startup fails fast without it; never committed |
| `Jwt:AccessTokenMinutes` | appsettings | Token lifetime (default 60) |
| `Cors:AllowedOrigins` | appsettings / env | Empty by default; the dev web client uses a same-origin proxy; set only for a separately hosted origin |

Known, deliberate simplifications (documented for interviews): no refresh
tokens, no sign-in throttling/lockout (local demo instance — revisit before
any public hosting), last-write-wins concurrency with the audit trail as the
accountability mechanism.

FluentAssertions is pinned to **7.x** (Apache-2.0 forever); v8 moved to a
commercial license, and a public repo should stay license-unambiguous for
anyone who clones it.

## Repository layout

```text
src/backend/TaskFlow.{Api,Application,Domain,Infrastructure}
src/web/                  # Angular 22 web client (feature 002) — see src/web/README.md
tests/backend/TaskFlow.{UnitTests,IntegrationTests}
docs/                     # architecture guides · interview guide · ADRs
specs/                    # spec-kit artifacts: spec, plan, research, tasks
global.json               # compatible .NET 10 SDK selection
Directory.Build.props     # shared .NET compiler and analyzer settings
```
