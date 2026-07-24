# Phase 0 Research: TaskFlow Task Management Backend

**Date**: 2026-07-23 | **Plan**: [plan.md](plan.md)

Every unknown from Technical Context is resolved below. Version-sensitive claims were
verified against live documentation on 2026-07-23 (sources noted inline). Alternatives
rejected here are constitutionally banned, unnecessary for this scope, or strictly
worse for an interview-explainable codebase.

## R1. Runtime & framework — .NET 10 LTS, ASP.NET Core Minimal APIs

- **Decision**: .NET 10 (LTS) with C# 14. HTTP surface built with Minimal APIs
  organized into per-resource route groups (`MapGroup("/api/v1/projects")` etc.),
  thin handlers delegating to application services.
- **Rationale**: User-specified. LTS support window (through Nov 2028) is the right
  story for a public portfolio repo. Minimal APIs are the current platform default,
  have first-class OpenAPI + validation integration in .NET 10, and remove controller
  ceremony that adds nothing at ~24 endpoints.
- **Alternatives considered**: MVC controllers — familiar but more boilerplate
  (attributes, base classes, ModelState) with no capability gain here; FastEndpoints —
  third-party dependency contradicting the simplicity principle.

## R2. Data access — EF Core 10 + Npgsql provider 10.x, migrations committed

- **Decision**: EF Core 10 with `Npgsql.EntityFrameworkCore.PostgreSQL` **10.x**
  (current stable major for .NET 10; the 11.x line is .NET 11 preview — verified via
  Npgsql provider repo docs 2026-07-23). Snake_case schema via
  `EFCore.NamingConventions` (`UseSnakeCaseNamingConvention()`). Migrations are
  committed; a test applies them to an empty PostgreSQL database.
- **Rationale**: Constitution mandates PostgreSQL-verified data access; EF Core
  migrations satisfy the spec's "migrations apply cleanly" requirement. Snake_case is
  idiomatic PostgreSQL and one tiny, well-known package.
- **Alternatives considered**: Dapper — hand-written SQL everywhere hurts the
  migration/testing story and adds no needed performance at this scale; EF default
  PascalCase quoted identifiers — works but reads as un-idiomatic to PostgreSQL
  reviewers.

## R3. Database — PostgreSQL 17, Compose for dev, Testcontainers for tests

- **Decision**: `postgres:17-alpine` pinned in both `docker-compose.yml` (local dev,
  healthcheck, named volume) and Testcontainers configuration, so dev and tests run
  the same engine version. Compose runs only the database; the API runs via
  `dotnet run` for a fast inner loop.
- **Rationale**: One engine version everywhere eliminates "works in dev" drift.
  Containerizing the API in dev slows the edit-run cycle and adds nothing to the
  demo; documented as an easy future addition.
- **Alternatives considered**: Compose service for the API (rejected for inner-loop
  speed); a shared cloud database (contradicts easy-to-run and secrets posture).

## R4. Authentication — JWT bearer + `PasswordHasher<T>`, no ASP.NET Identity

- **Decision**: Hand-rolled auth endpoints (`register`, `login`) storing users in our
  own table. Passwords hashed with the framework's `PasswordHasher<User>`
  (PBKDF2, from `Microsoft.Extensions.Identity.Core` — no Identity schema/UI).
  HS256 JWTs issued by an Infrastructure `JwtTokenService` (`IJwtTokenService` in
  Application); validated with `Microsoft.AspNetCore.Authentication.JwtBearer`.
  Token lifetime 60 minutes (configurable); no refresh tokens. Signing key read from
  configuration (`Jwt:SigningKey`) supplied ONLY via user-secrets/env var; startup
  fails fast if absent or shorter than 32 bytes.
- **Rationale**: Full ASP.NET Core Identity drags in schema, claims plumbing, and
  feature surface (2FA, external logins, lockout) the spec explicitly excludes — this
  is the textbook overengineering the constitution bans. Framework password hashing
  avoids DIY crypto. Spec FR-002 requires expiring proof of identity; 60 min suits a
  demo. Refresh tokens add state and flows with no spec requirement (documented in
  README as a known simplification).
- **Alternatives considered**: ASP.NET Core Identity (rejected above); Auth0/external
  IdP (external dependency, kills easy-to-run); cookie sessions (poor fit for a
  frontend-ready API and Swagger-driven demos).

## R5. Input validation — .NET 10 built-in minimal-API validation

- **Decision**: `builder.Services.AddValidation()` with DataAnnotations on request
  records (`[Required]`, `[StringLength]`, `[RegularExpression]`, `[Range]`, custom
  attributes where needed). Automatic 400 validation ProblemDetails on failure.
  Cross-entity rules (assignee must be member, unique label name, last-admin) are
  application-service logic returning typed results — not input validation.
- **Rationale**: Built into .NET 10 (verified via ASP.NET Core docs 2026-07-23:
  `AddValidation` discovers handler parameter types and returns 400 automatically) —
  zero dependencies, integrates with ProblemDetails, and keeps the two validation
  tiers (shape vs. business rules) cleanly separated — an easy interview explanation.
- **Alternatives considered**: FluentValidation — expressive but an extra dependency
  duplicating what the platform now does; manual `if` checks in handlers — scatters
  rules and bypasses the standard 400 shape.

## R6. Error contract — RFC 9457 ProblemDetails everywhere

- **Decision**: `AddProblemDetails()` + a global `IExceptionHandler` (unhandled →
  500 ProblemDetails without internals) + built-in validation problem details (400) +
  services returning typed errors mapped to: 401 (unauthenticated), 403 (role/authz
  refusal where existence is public), 404 (missing OR concealed per FR-009), 409
  (duplicate label, duplicate member, last-admin, owner removal). Error taxonomy
  documented in `contracts/rest-api.md`.
- **Rationale**: Constitution Principle VI mandates RFC 9457 with no leaked
  internals; platform support makes this nearly free.
- **Alternatives considered**: Custom error envelope (violates Principle VI);
  exception-driven control flow for business rules (hides the authz matrix, hurts
  testability).

## R7. Service result shape — hand-rolled typed results, no MediatR/ErrorOr

- **Decision**: A ~50-line `ServiceResult<T>` (Success | Failure(kind, message,
  details)) with kinds {Validation, NotFound, Forbidden, Conflict, Unauthorized}
  plus one shared endpoint helper mapping kinds → ProblemDetails responses.
- **Rationale**: Gives services an HTTP-free, unit-testable contract and a single
  mapping point, without adopting a library. Directly explainable in interview.
- **Alternatives considered**: MediatR (constitution-banned mediator layer); ErrorOr/
  OneOf packages (fine libraries, but a dependency for 50 lines of code);
  exceptions-as-flow (rejected in R6).

## R8. Concurrency — spec-mandated last-write-wins; no user-facing tokens

- **Decision**: Task updates are PATCH with merge semantics (only provided fields
  applied; explicit `null` clears nullable fields) — concurrent editors naturally
  interleave per field, honoring the spec's clarified last-write-wins decision.
  Activity entries are written in the same transaction as the change. Invariants use
  database uniqueness (email, label-per-project, membership pair) and transactional
  guards (last-admin check, owner-removal check). No `xmin`/rowversion tokens on any
  user-editable resource.
- **Rationale**: The user's stack wishlist said "optimistic concurrency where
  useful"; the spec (authoritative for behavior) fixed last-write-wins with audit
  compensation. Research conclusion: user-facing optimistic concurrency is *not
  useful anywhere* in this feature — DB constraints + transactions cover all real
  invariants. Recorded so the decision is deliberate, not an omission.
- **Alternatives considered**: `xmin` concurrency token + 412/409 flow (contradicts
  the spec's clarified behavior; adds a client retry protocol nobody demos).

## R9. Logging — built-in `ILogger` + JSON console formatter

- **Decision**: `Microsoft.Extensions.Logging` with `AddJsonConsole()` (structured,
  scoped, machine-parseable), request logging via the built-in HTTP logging
  middleware at a conservative level, no third-party sink.
- **Rationale**: "Structured logging" is satisfied by the platform; Serilog adds a
  dependency and configuration surface without a requirement pulling for it. The ADR
  documents the one-line swap path if a real deployment ever needs sinks.
- **Alternatives considered**: Serilog + console sink (industry favorite, but pure
  dependency weight here); OpenTelemetry logs (observability platform out of scope).

## R10. Health & docs — built-in health checks; built-in OpenAPI + Swagger UI

- **Decision**: `AddHealthChecks().AddDbContextCheck<TaskFlowDbContext>()` mapped at
  `GET /health` with a JSON writer listing component status (spec FR-030, anonymous).
  OpenAPI via built-in `AddOpenApi()`/`MapOpenApi()` (document at
  `/openapi/v1.json`) with Swagger UI served against that document at `/swagger`
  (Development only). XML-doc summaries + typed results keep the document accurate
  from code (FR-029, SC-002).
- **Rationale**: Both are platform-native since .NET 8/9 and fully current in .NET
  10; Swashbuckle's generator is redundant next to built-in generation, while
  Swagger UI keeps the term-of-art the user asked for.
- **Alternatives considered**: Full Swashbuckle generation (legacy path); Scalar UI
  (nice, but "Swagger" was requested and familiarity wins for interviews); NSwag
  (client-gen features unneeded).

## R11. Testing stack — xUnit v3, FluentAssertions 7 (pinned), Testcontainers

- **Decision**: xUnit **v3** (current mainstream; `Testcontainers.XunitV3` provides
  fixture integration — verified via xunit.net and dotnet.testcontainers.org
  2026-07-23). **FluentAssertions pinned to 7.x**: v8+ moved to a commercial license
  (free only for non-commercial/OSS; verified via InfoQ/devclass coverage of the
  Xceed partnership), while v7 remains Apache-2.0 indefinitely — pinning 7.x keeps
  this public repo license-unambiguous for anyone who clones it, including
  commercial evaluators. Moq only at genuine seams (`IJwtTokenService`,
  `TimeProvider` — via its built-in fake). Integration tests: one shared
  `postgres:17-alpine` container per assembly (assembly fixture), per-class
  database/respawn strategy for isolation; includes a migrations-apply-to-empty-DB
  test (Principle V) and `[Trait("Category","Smoke")]` WebApplicationFactory
  end-to-end checks standing in for the requested endpoint smoke tests.
- **Rationale**: Constitution fixes xUnit + FluentAssertions + Moq; version choices
  above are the current, license-safe interpretations. One container per assembly
  keeps the suite fast enough for TDD loops.
- **Alternatives considered**: FluentAssertions 8 under non-commercial terms
  (license ambiguity for viewers — rejected); AwesomeAssertions fork (needless
  divergence from the constitution's named tool); xUnit v2 (previous generation);
  EF InMemory/SQLite for tests (banned by Principle V); NSubstitute (Moq is
  constitution-named).

## R12. Seed data — deterministic in-code generator, Development-only startup seed

- **Decision**: On startup in Development: apply migrations, then seed **only if the
  database is empty** (safe to re-run per FR-028). Deterministic generator (fixed
  seed, curated word/name lists — no faker dependency) producing: 1 Admin +
  7 Members (fictional emails like `admin@taskflow.local`, documented demo-only
  passwords), 4 projects, ~240 tasks spread across statuses/priorities/due dates
  (including overdue), 12–16 labels, ~150 comments, and generated activity history.
- **Rationale**: Deterministic data makes demos and SC-004/SC-007 measurements
  repeatable; curated titles read far more "realistic" (spec FR-028) than
  lorem-faker output; if-empty check is the simplest idempotency that satisfies
  "safe to re-run".
- **Alternatives considered**: Bogus/faker package (extra dependency, worse prose);
  SQL seed scripts (bypass EF model, drift risk); seeding in Production mode
  (dangerous default — excluded).

## R13. CORS, versioning, pagination conventions

- **Decision**: CORS: one named policy reading `Cors:AllowedOrigins` (string array)
  from configuration; empty by default (Swagger UI is same-origin); documented for
  the future `src/web` client. Versioning: fixed `/api/v1` route prefix only.
  Pagination: `page` (1-based, default 1) + `pageSize` (default 20, max 100),
  envelope `{ items, page, pageSize, totalCount, totalPages }` on every list.
- **Rationale**: Each satisfies its FR with the least machinery; `Asp.Versioning`
  adds negotiation surface for a v1-only API.
- **Alternatives considered**: `Asp.Versioning` package (rejected — one version);
  cursor pagination (better at scale, harder to demo; page/size matches spec
  wording); permissive default CORS (`*`) (needless exposure — rejected).

## R14. Identifiers & time

- **Decision**: Primary keys are `Guid` created with `Guid.CreateVersion7()`
  (time-ordered, index-friendly, .NET-native). All timestamps stored as
  `timestamptz` UTC (`DateTime` UTC-kind via Npgsql convention). `DueDate` is
  PostgreSQL `date` (`DateOnly`) — resolves the clarify-deferred granularity
  question; **overdue** ≡ `due_date < today(UTC) AND status != Done`.
- **Rationale**: Matches the spec's plain-opaque-ID clarification (no counters
  needed); v7 GUIDs avoid random-GUID index fragmentation; date-only due dates match
  how humans set deadlines in task tools and make overdue semantics unambiguous.
- **Alternatives considered**: `bigint` identity PKs (fine, but GUIDs avoid
  cross-table id guessing and demo well); `timestamptz` due dates (forces timezone
  conversations the product doesn't need).

## R15. CI & repo hygiene

- **Decision**: One GitHub Actions workflow (`ci.yml`) on push/PR:
  `dotnet restore` → `dotnet format --verify-no-changes` → `dotnet build
  -warnaserror` → `dotnet test` (unit, then integration; Docker is available on
  `ubuntu-latest` for Testcontainers). `Directory.Build.props` centralizes
  `Nullable`, `TreatWarningsAsErrors`, `LangVersion`, analyzers. `.editorconfig` is
  the single style authority. Conventional Commits enforced by review discipline
  (no commit-lint tooling — kept human per constitution simplicity).
- **Rationale**: Exactly the constitution's Engineering Standards gate, nothing
  more.
- **Alternatives considered**: Separate lint/build/test workflows (slower, more
  YAML); commit-lint bots (process tooling beyond an interview project's needs).

## Sources

- Npgsql EF Core provider versioning — provider repository docs via Context7
  (`/npgsql/efcore.pg`), checked 2026-07-23
- .NET 10 minimal-API built-in validation (`AddValidation`, automatic 400 problem
  details) — ASP.NET Core docs via Context7 (`/dotnet/aspnetcore.docs`), checked
  2026-07-23
- xUnit v3 current status & Testcontainers integration —
  [xunit.net getting started](https://xunit.net/docs/getting-started/v3/getting-started),
  [Testcontainers for .NET — xUnit.net](https://dotnet.testcontainers.org/test_frameworks/xunit_net/)
- FluentAssertions v8 licensing —
  [InfoQ: Fluent Assertions Library v8 Abandons Apache Licensing](https://www.infoq.com/news/2025/01/fluent-assertions-v8-license/),
  [devclass: Fluent Assertions shifts to restrictive license](https://devclass.com/2025/01/16/another-open-source-project-shifts-to-restrictive-license-fluent-assertions-following-xceed-partnership/)
