<!--
Sync Impact Report
==================
Version change: (template, unversioned) → 1.0.0 (initial ratification)
Modified principles: n/a — initial adoption; all template placeholders filled
Added sections:
  - Core Principles (I–VII)
  - Engineering Standards
  - Development Workflow & Quality Gates
  - Governance
Removed sections: none (template placeholder sections replaced with concrete content)
Templates status:
  - .specify/templates/plan-template.md ✅ compatible — Constitution Check is a generic gate
    filled from this file at plan time; Complexity Tracking table already supports the
    justification flow required by Principle I
  - .specify/templates/spec-template.md ✅ compatible — spec remains technology-agnostic;
    no constitution-specific constraints belong there
  - .specify/templates/tasks-template.md ✅ updated — test tasks changed from OPTIONAL to
    MANDATORY per Principle IV (Test-Driven Implementation)
  - Command definitions (~/.claude/commands/speckit.*.md) ✅ verified — user-level and
    generic; they load this file dynamically, no per-project edits required
Follow-up TODOs:
  - README.md is currently a stub ("# taskflow-api"). Populate it per the Documentation
    standard in Engineering Standards once the solution scaffold exists.
-->

# TaskFlow API Constitution

## Core Principles

### I. Simplicity Over Cleverness (No Overengineering)

The system MUST be a single deployable ASP.NET Core Web API solution. Every architectural
decision MUST be explainable in plain language in under two minutes; if it cannot be, it is
too complex for this project. The following are PROHIBITED unless a concrete, current need
is documented and justified in the plan's Complexity Tracking table: microservices, event
sourcing, CQRS with separate read/write stores, message brokers, custom mediator or bus
layers, generic repository wrappers around EF Core, and any interface or layer with exactly
one implementation that serves no test seam or DI boundary. Start with the simplest design
that works; add structure only when a real requirement forces it (YAGNI).

**Rationale**: This is a public interview project. Reviewers reward clarity and sound
judgment, not architecture theater. Unjustified complexity is treated as a defect.

### II. Backend-First Delivery

Work MUST be sequenced so the backend API is designed, implemented, tested, and documented
before any client or UI work begins. Every feature MUST be demonstrable through the API
alone (HTTP requests plus documented responses) without requiring a frontend. Any UI is a
consumer of the finished API contract, never a driver of mid-implementation changes to it.

**Rationale**: The API is the product being evaluated. A demonstrable, well-tested backend
is the deliverable; anything else is secondary polish.

### III. Clean, Maintainable .NET Code

Code MUST follow standard .NET conventions: PascalCase public members, file-scoped
namespaces, one public type per file, `async`/`await` end-to-end for I/O, and constructor
dependency injection. Projects MUST enable `<Nullable>enable</Nullable>` and
`<TreatWarningsAsErrors>true</TreatWarningsAsErrors>`. Methods stay small and
single-purpose; dead code, commented-out code, and TODO markers without linked issues MUST
NOT be committed. Comments explain *why*, never *what*.

**Rationale**: The codebase is a writing sample. Every file must read as if a senior .NET
engineer wrote it carefully.

### IV. Test-Driven Implementation (NON-NEGOTIABLE)

Every behavior change follows Red–Green–Refactor: write a failing test, watch it fail for
the expected reason, write the minimum code to pass, then refactor. Implementation code
MUST NOT be written before a failing test exists for it. Tests use xUnit with
FluentAssertions; test doubles use Moq only at genuine external boundaries. Test names
MUST describe behavior (`Method_Condition_ExpectedResult` or equivalent). Coverage follows
behavior, not line-count targets; trivial pass-through code needs no dedicated test.

**Rationale**: TDD is the project's proof of correctness discipline and is itself part of
what reviewers evaluate. A skipped test-first cycle is a process violation, not a shortcut.

### V. PostgreSQL Integration Testing

Data access and API behavior MUST be verified against real PostgreSQL — via Testcontainers
(preferred) or a documented Docker Compose setup — not solely against the EF Core InMemory
or SQLite providers. Integration tests MUST cover: EF Core mappings and migrations, query
behavior that depends on PostgreSQL semantics, and full request→database→response flows
for each endpoint. Migrations MUST apply cleanly to an empty PostgreSQL database as part
of the integration suite.

**Rationale**: InMemory providers silently diverge from PostgreSQL semantics (case
sensitivity, transactions, constraints). Tests that never touch the real engine prove
nothing about production behavior.

### VI. Consistent API Contracts & Error Handling

All endpoints MUST follow one uniform REST convention: predictable resource routes
(`/api/v1/...`), correct HTTP verbs and status codes, and consistent JSON casing
(camelCase). All error responses MUST use RFC 9457 Problem Details (`ProblemDetails`) —
no ad-hoc error shapes, no leaked stack traces or internal exception text. Validation
failures return 400 with field-level detail; missing resources return 404; conflicts
return 409. The OpenAPI document MUST stay accurate: every endpoint, request, response,
and error shape is described, and contract changes update it in the same commit.

**Rationale**: Contract consistency is the most visible signal of API craftsmanship and
makes the API self-explanatory to reviewers.

### VII. Secure Configuration — No Committed Secrets

Secrets (connection strings with credentials, API keys, tokens, passwords) MUST NEVER be
committed to the repository — including in `appsettings*.json`, compose files, scripts,
tests, or documentation. Local development uses .NET user-secrets or environment
variables; committed configuration files contain only non-sensitive defaults and
placeholders. `.gitignore` MUST cover local secret files, and any accidentally committed
secret MUST be rotated and purged from history immediately. Configuration MUST be
environment-driven (`IConfiguration`), never hard-coded.

**Rationale**: This repository is public. A single committed credential is an immediate,
disqualifying professional failure.

## Engineering Standards

- **Automated formatting**: `dotnet format` (with `.editorconfig` committed at the repo
  root) is the single source of style truth. Code MUST be formatted before every commit;
  formatting disputes are settled by the tool, not by preference.
- **Automated builds**: `dotnet build` MUST succeed with zero warnings and `dotnet test`
  MUST pass on every commit that reaches `main`. A CI workflow (GitHub Actions) MUST run
  restore, format verification (`dotnet format --verify-no-changes`), build, and the full
  test suite on every push and pull request.
- **Documentation completeness**: `README.md` MUST let a stranger clone, configure, run,
  and test the project from scratch: prerequisites, PostgreSQL setup, secret/environment
  configuration, run commands, test commands, and a short architecture overview with the
  reasoning behind key decisions. Endpoint documentation lives in the OpenAPI document;
  the README links to it rather than duplicating it. Documentation updates ship in the
  same change as the behavior they describe.

## Development Workflow & Quality Gates

- **Small logical commits**: Each commit represents exactly one logical change, builds
  successfully, and passes the test suite. Commit messages follow Conventional Commits
  (`feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`) with an imperative subject
  line ≤ 72 characters. Unrelated changes MUST NOT be mixed in one commit; generated noise
  and drive-by edits are split out or dropped.
- **Evidence-based verification before completion**: No task, feature, or fix is declared
  complete without fresh command evidence: the relevant `dotnet build` and `dotnet test`
  output (and, where applicable, an actual HTTP request/response transcript) produced
  after the final code change. "It should work", stale results, and untested claims are
  treated as incomplete work. If verification fails, the work returns to in-progress —
  the failure is reported as-is, never papered over.
- **Constitution gate in planning**: Every implementation plan MUST pass the Constitution
  Check against these principles before design work proceeds. Any violation requires a
  written justification in Complexity Tracking naming the simpler alternative and why it
  is insufficient; absent that, the plan MUST be revised toward the simpler design.

## Governance

This constitution supersedes all other practices, templates, and habits for this
repository. Where guidance conflicts, this document wins.

- **Amendments**: Any change to this file is proposed as a commit that updates the
  version line, the Sync Impact Report, and every dependent template affected by the
  change. Amendments MUST state their rationale in the commit message.
- **Versioning policy** (semantic): MAJOR — removing or redefining a principle in a
  backward-incompatible way; MINOR — adding a principle or section, or materially
  expanding guidance; PATCH — clarifications and wording fixes that change no
  requirement.
- **Compliance review**: Every plan (`/speckit.plan`) re-checks these principles as a
  hard gate; every implementation (`/speckit.implement`) inherits them as acceptance
  criteria. Reviews of any pull request MUST verify Principles IV (test-first), VI
  (contract consistency), and VII (no secrets) explicitly before merge.

**Version**: 1.0.0 | **Ratified**: 2026-07-23 | **Last Amended**: 2026-07-23
