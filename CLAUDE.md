# TaskFlow API — Agent Context

Auto-managed by the spec-kit workflow (manually maintained: this scaffold has no
`update-agent-context.sh`). Keep this file lean; deep context lives in the linked docs.

## Governance

- **Constitution**: `.specify/memory/constitution.md` (v1.1.0) — binding. Backend
  highlights: single deployable, TDD non-negotiable (xUnit + FluentAssertions 7 + Moq),
  real PostgreSQL integration tests (Testcontainers, never InMemory), RFC 9457 errors,
  `/api/v1` contract discipline, no committed secrets, Conventional Commits, evidence
  before any "done" claim, no microservices/CQRS-stores/event sourcing/mediator/
  generic repositories.
- **Frontend principles (VIII–XIII, added v1.1.0)** — bind future `src/web` work:
  demonstration layer only (no UI for unsupported backend features), Angular standalone
  + fully strict TS + signals-first (no NgRx-style libraries unless justified), API
  client generated from OpenAPI (no hand-written DTOs), secure JWT handling (interceptor
  + guards, never in URLs/logs), semantic HTML with keyboard nav, visible focus,
  reduced-motion and ~360px-up responsive support, design tokens (no template-style UI,
  no excessive animation), loading/empty/error states everywhere, unit + e2e tests with
  browser-rendered evidence before "done".

## Active Feature: 001-taskflow-backend

- Spec: `specs/001-taskflow-backend/spec.md` (+ 5 clarifications, 2026-07-23)
- Plan: `specs/001-taskflow-backend/plan.md` · Research: `research.md` ·
  Data model: `data-model.md` · Contract: `contracts/rest-api.md` ·
  Quickstart: `quickstart.md`

## Tech Stack (from plan — do not re-derive)

- C# 14 / .NET 10 LTS, ASP.NET Core Minimal APIs (route groups)
- EF Core 10 + Npgsql.EntityFrameworkCore.PostgreSQL 10.x + EFCore.NamingConventions
  (snake_case); migrations committed; PostgreSQL 17 (compose + Testcontainers)
- Auth: JWT bearer (HS256, `Jwt:SigningKey` from user-secrets/env only, fail-fast),
  `PasswordHasher<User>`; NO ASP.NET Identity
- Validation: .NET 10 built-in `AddValidation()` + DataAnnotations (no FluentValidation)
- Errors: `AddProblemDetails` + `IExceptionHandler`; RFC 9457 everywhere
- OpenAPI: built-in `AddOpenApi()`/`MapOpenApi()` + Swagger UI (Development)
- Logging: built-in ILogger + JSON console (no Serilog). Health: `AddDbContextCheck`
  at `/health`
- Tests: xUnit **v3**, FluentAssertions **7.x pinned** (v8 license — see research R11),
  Moq at seams only, Testcontainers.PostgreSql + Testcontainers.XunitV3,
  WebApplicationFactory smoke tests (`Trait Category=Smoke`)
- IDs: Guid v7 (`Guid.CreateVersion7()`); timestamps timestamptz UTC; due dates
  `date`/DateOnly; overdue = dueDate < today(UTC) && status != Done

## Structure

- `src/backend/TaskFlow.{Api,Application,Domain,Infrastructure}` — one deployable;
  deps: Api → Application+Infrastructure; Infrastructure → Application;
  Application → Domain. Only two custom interfaces: `ITaskFlowDbContext`,
  `IJwtTokenService`.
- `tests/TaskFlow.{UnitTests,IntegrationTests}` · `src/web` reserved (NO UI code)
- `docs/` (ARCHITECTURE.md Mermaid, INTERVIEW_GUIDE.md, adr/) · `docker-compose.yml`
  (postgres only) · `.github/workflows/ci.yml`

## Commands

```bash
docker compose up -d                                   # PostgreSQL 17
dotnet run --project src/backend/TaskFlow.Api          # dev: auto-migrate + seed-if-empty
dotnet test tests/TaskFlow.UnitTests                   # fast loop
dotnet test tests/TaskFlow.IntegrationTests            # real PG (Docker)
dotnet format --verify-no-changes && dotnet build -warnaserror && dotnet test  # CI parity
```

## Working Rules

- TDD: failing test first, always. Task updates are PATCH-merge (per-field LWW per
  spec) with activity rows written in the same transaction.
- Never commit secrets; seeded demo credentials are fictional and documented as such.
- Commit style: Conventional Commits, one logical change per commit, never auto-commit.

<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
