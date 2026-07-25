# Implementation Plan: TaskFlow Task Management Backend

**Branch**: `001-taskflow-backend` | **Date**: 2026-07-23 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-taskflow-backend/spec.md`

## Summary

Build the TaskFlow backend as a single deployable ASP.NET Core (.NET 10) Web API in a
pragmatic four-project modular monolith (`Api`, `Application`, `Domain`,
`Infrastructure`) under `src/backend`. PostgreSQL is the only data store, accessed
through EF Core 10 with the Npgsql provider and committed migrations. Authentication is
JWT bearer with framework password hashing; authorization implements the spec's
Admin-full-participant / membership model inside application services. Errors follow
RFC 9457 Problem Details everywhere; every list is paginated; task updates use partial
(merge) semantics to honor the spec's per-field last-write-wins decision, with every
change written to the task activity log in the same transaction. Development runs
against Docker Compose PostgreSQL with automatic migrate-and-seed; tests are xUnit v3
with real-PostgreSQL integration tests via Testcontainers plus WebApplicationFactory
smoke tests; CI is a single GitHub Actions workflow (format → build → test). Docs
include a polished README, Mermaid architecture diagrams, ADRs, and
`docs/INTERVIEW_GUIDE.md`. No UI is built; `src/web` stays reserved.

## Technical Context

**Language/Version**: C# 14 on .NET 10 (LTS, supported through Nov 2028)

**Primary Dependencies**: ASP.NET Core Minimal APIs (route groups); EF Core 10 +
`Npgsql.EntityFrameworkCore.PostgreSQL` 10.x; `EFCore.NamingConventions` (snake_case);
`Microsoft.AspNetCore.Authentication.JwtBearer`; built-in OpenAPI
(`Microsoft.AspNetCore.OpenApi`) + Swagger UI; .NET 10 built-in minimal-API validation
(`AddValidation`, DataAnnotations); `Microsoft.Extensions.Identity.Core`
(`PasswordHasher<T>` only)

**Storage**: PostgreSQL 17 (Docker Compose locally; Testcontainers `postgres:17-alpine`
in tests; EF Core migrations committed and applied to empty databases in tests)

**Testing**: xUnit v3 + FluentAssertions 7.x (pinned; see research) + Moq (external
seams only); `Testcontainers.PostgreSql` + `Testcontainers.XunitV3` for integration
tests; WebApplicationFactory endpoint smoke tests (trait `Smoke`) sharing one
containerized PostgreSQL per test assembly

**Target Platform**: Cross-platform local dev (macOS/Windows/Linux); CI on
`ubuntu-latest` (Docker available for Testcontainers)

**Project Type**: Web service (backend only; frontend explicitly out of scope)

**Performance Goals**: Any list/search/filter request over the seeded dataset
(≥200 tasks) answers in <1s (spec SC-004); full demo journey <3min (SC-007)

**Constraints**: Constitution v1.0.0 (no microservices/CQRS stores/event
sourcing/mediator/generic repositories); no committed secrets — JWT signing key only
via user-secrets/environment with fail-fast validation; per-field last-write-wins on
task updates (spec) → PATCH merge semantics, no user-facing concurrency tokens;
English-only messages; RFC 9457 for every error

**Scale/Scope**: Interview-demo scale — seeded ≥200 tasks / 4 projects / 8 users;
~24 endpoints; 8 database tables; no multi-tenancy

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Gate evaluation | Pre-design | Post-design |
|---|-----------|-----------------|------------|-------------|
| I | Simplicity Over Cleverness | One deployable (the `Api` host). Four projects are a compile-time layering of one monolith, explicitly requested by the user, and each exists as a test seam (Domain: pure rules; Application: HTTP-free use-case tests). No microservices, no event sourcing, no CQRS stores, no broker, no mediator, no generic repository — services use `ITaskFlowDbContext` directly (single interface, real DI boundary). Rejected extras logged in research.md (Serilog, FluentValidation, MediatR, Asp.Versioning, Bogus, repository layer). | PASS | PASS |
| II | Backend-First Delivery | No UI code anywhere in the plan; every capability demonstrable via Swagger UI/curl; `src/web` reserved but empty. | PASS | PASS |
| III | Clean, Maintainable .NET Code | `Directory.Build.props` enforces `<Nullable>enable</Nullable>`, `<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`, implicit usings, file-scoped namespaces via `.editorconfig`. Async end-to-end with `CancellationToken` on every request path. | PASS | PASS |
| IV | Test-Driven Implementation | Task generation will order failing tests before implementation for every behavior (unit for domain/services where mockable at real seams, integration for data/API behavior). xUnit v3 + FluentAssertions 7 + Moq per constitution. | PASS | PASS |
| V | PostgreSQL Integration Testing | Testcontainers PostgreSQL 17 for all data-path tests; a dedicated test applies migrations to an empty database; no InMemory/SQLite providers anywhere. | PASS | PASS |
| VI | Consistent API Contracts & Error Handling | Fixed `/api/v1` prefix, camelCase JSON, enums as strings, RFC 9457 ProblemDetails via `AddProblemDetails` + `IExceptionHandler` + built-in validation problem details; OpenAPI generated from code so it cannot drift; contract catalog in `contracts/rest-api.md`. | PASS | PASS |
| VII | Secure Configuration — No Committed Secrets | JWT signing key: user-secrets (dev) / env var (CI, never needed for unit tests), fail-fast if missing/short. Compose PostgreSQL uses a non-sensitive local-only default documented as such. Seeded demo credentials are fictional sample data, clearly labeled demo-only. `.gitignore` covers local env files. | PASS | PASS |
| — | Engineering Standards | `.editorconfig` + `dotnet format` (CI verifies `--verify-no-changes`); GitHub Actions: restore → format → build (0 warnings) → unit + integration tests. README per Documentation standard; OpenAPI is the endpoint reference. | PASS | PASS |
| — | Workflow & Quality Gates | Conventional Commits; small logical commits per task; evidence-based completion (fresh `dotnet build`/`dotnet test` output required before any done-claim). | PASS | PASS |

**Result**: PASS (initial evaluation and post-Phase-1 re-check). No violations to
justify — Complexity Tracking is intentionally empty.

## Project Structure

### Documentation (this feature)

```text
specs/001-taskflow-backend/
├── plan.md              # This file
├── research.md          # Phase 0 output — decisions, rationale, alternatives
├── data-model.md        # Phase 1 output — entities, constraints, ER diagram
├── quickstart.md        # Phase 1 output — run/demo/test instructions
├── contracts/
│   └── rest-api.md      # Phase 1 output — endpoint catalog + conventions
└── tasks.md             # Phase 2 output (/speckit.tasks — NOT created by /speckit.plan)
```

### Source Code (repository root)

```text
src/
├── backend/
│   ├── TaskFlow.Api/                  # Host: Program.cs, endpoint groups, middleware,
│   │   ├── Endpoints/                 #   auth wiring, ProblemDetails, OpenAPI, health
│   │   ├── Infrastructure/            #   (host-level: exception handler, extensions)
│   │   └── appsettings*.json          #   non-sensitive config only
│   ├── TaskFlow.Application/          # Use-case services, DTOs, request validation
│   │   ├── Common/                    #   ServiceResult, PagedResult, mapping
│   │   ├── Abstractions/              #   ITaskFlowDbContext, IJwtTokenService
│   │   └── <Feature>/                 #   Auth/, Users/, Projects/, Tasks/, Comments/,
│   │                                  #   Labels/, Activity/ (service + DTOs each)
│   ├── TaskFlow.Domain/               # Entities, enums, domain rules; zero dependencies
│   └── TaskFlow.Infrastructure/       # TaskFlowDbContext, EF configurations,
│       ├── Persistence/               #   migrations, seeding
│       └── Security/                  #   JWT issuance, password hashing wiring
└── web/                               # Reserved for future frontend — README stub only

tests/
└── backend/
    ├── TaskFlow.UnitTests/            # Domain rules, service logic at real seams,
    │                                  #   validation, result mapping
    └── TaskFlow.IntegrationTests/     # Testcontainers PostgreSQL: data paths,
                                       #   migrations-apply-clean, full request flows,
                                       #   authz matrix, and [Trait("Category","Smoke")]
                                       #   endpoint smoke tests via WebApplicationFactory

docs/
├── ARCHITECTURE.md                    # Mermaid: container view, request flow, ER
├── INTERVIEW_GUIDE.md                 # Demo script, talking points, design Q&A
└── adr/                               # 0001-modular-monolith.md, 0002-no-repository-
                                       #   layer.md, 0003-jwt-without-identity.md,
                                       #   0004-problem-details.md, 0005-lww-and-audit.md,
                                       #   0006-testing-strategy.md

.github/workflows/ci.yml               # restore → format verify → build → test
docker-compose.yml                     # postgres:17-alpine + healthcheck + volume
Directory.Build.props                  # Nullable, TreatWarningsAsErrors, LangVersion
.editorconfig                          # style source of truth for dotnet format
TaskFlow.sln
README.md
```

**Structure Decision**: Single web-service monolith, compile-time layered into four
projects under `src/backend` exactly as the user specified. Dependency direction:
`Api → Application + Infrastructure`; `Infrastructure → Application` (implements its
abstractions); `Application → Domain`; `Domain → nothing`. Application owns exactly two
custom interfaces — `ITaskFlowDbContext` (implemented by Infrastructure's EF context)
and `IJwtTokenService` (implemented in Infrastructure/Security) — both genuine DI
boundaries; time uses the framework `TimeProvider`, password hashing uses the framework
`PasswordHasher<T>`. Tests live outside `src` in two projects: pure unit tests, and one
integration project holding all Testcontainers-backed tests including the `Smoke`
trait. `src/web` exists as a stub directory satisfying FR-031 without any UI code.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No constitutional violations — table intentionally empty.
