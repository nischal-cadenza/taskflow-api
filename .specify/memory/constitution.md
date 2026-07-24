<!--
Sync Impact Report
==================
Version change: 1.0.0 → 1.1.0 (MINOR — new frontend principles and standards added;
no existing principle removed, redefined, or weakened)
Modified principles: none — Principles I–VII retained verbatim
Added sections:
  - Core Principles VIII–XIII (frontend): Frontend as a Focused Demonstration Layer;
    Modern Angular Discipline (Standalone, Strict, Signals-First); Generated API
    Contracts & Secure Authentication Handling; Accessible & Responsive by Default;
    Intentional UI — Design Tokens & Complete States; Frontend Testing &
    Browser-Verified Evidence
  - Engineering Standards: "Frontend tooling parity" bullet (lint/format/build/test
    gates for src/web, CI-enforced)
  - Governance → Compliance review: frontend review gates (X, XI, XIII) for pull
    requests touching src/web
Removed sections: none
Templates status:
  - .specify/templates/plan-template.md ✅ compatible — Constitution Check remains a
    generic gate filled from this file at plan time; web-app structure option already
    exists; Complexity Tracking supports the justification flow Principles IX/X require
  - .specify/templates/spec-template.md ✅ compatible — specs stay technology-agnostic;
    no constitution-specific constraints belong there
  - .specify/templates/tasks-template.md ✅ updated — mandatory-tests note now also
    cites Principle XIII for frontend user stories
  - .specify/templates/checklist-template.md ✅ compatible — generic scaffold, no
    principle references
  - Command definitions (~/.claude/commands/speckit.*.md) ✅ verified — generic; they
    load this file dynamically, no per-project edits required
  - CLAUDE.md ✅ updated — governance reference bumped to v1.1.0 with frontend
    highlights
Follow-up TODOs:
  - v1.0.0 follow-up resolved: README.md is populated.
  - Principles VIII–XIII govern the future `src/web` frontend. No frontend code exists
    yet (src/web stays reserved), so no retrofit work is required; the first frontend
    feature plan MUST pass the expanded Constitution Check.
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

### VIII. Frontend as a Focused Demonstration Layer

The frontend is an Angular single-page application in `src/web` whose sole purpose is to
demonstrate the finished TaskFlow API. It MUST consume the published `/api/v1` contract
exactly as documented and MUST NOT drive changes to it (Principle II). UI MUST NOT be
built for capabilities the backend does not expose: no speculative screens, no client-side
simulation of missing server behavior, and no controls that dead-end in "not supported".
Frontend scope stays small and polished — a focused demonstration, not a second product.
Backend Principles I–VII apply unchanged; nothing in Principles VIII–XIII relaxes,
overrides, or renumbers them.

**Rationale**: The API remains the product under evaluation. The frontend exists to make
that quality visible; every unit of unsupported or speculative UI dilutes both layers.

### IX. Modern Angular Discipline (Standalone, Strict, Signals-First)

All Angular code MUST use standalone components, directives, and pipes; NgModules are
PROHIBITED except where a third-party dependency forces one, justified in Complexity
Tracking. TypeScript MUST be fully strict (`strict: true` plus Angular strict template
checking); `any`, `@ts-ignore`/`@ts-expect-error` without a linked issue, and relaxing
strict compiler flags are PROHIBITED. State management is signals-first: `signal`,
`computed`, and `effect` with plain injectable services; state stays component-local
unless sharing is demonstrably required. External state-management libraries (NgRx,
NgXs, Akita, or similar) are PROHIBITED unless a concrete, current need is documented in
Complexity Tracking — this project's scope does not justify them.

**Rationale**: Principle I applied to the frontend. Modern idiomatic Angular with strict
typing is the frontend writing sample; a state framework bolted onto a demo app is
architecture theater.

### X. Generated API Contracts & Secure Authentication Handling

Frontend API types and client services MUST be generated from the backend's OpenAPI
document; hand-written request/response interfaces or duplicated DTOs are PROHIBITED.
When the contract changes, the client is regenerated in the same change — drift between
generated code and the live document is a defect. Authentication handling MUST be secure:
the JWT is attached by a single HTTP interceptor; tokens MUST NEVER appear in URLs, query
strings, or logs; the token storage choice is documented with its trade-offs; protected
routes are enforced by guards; a 401 clears session state and returns the user to login.
Frontend configuration and environment files MUST contain no secrets (Principle VII
applies in full).

**Rationale**: Generated contracts keep the OpenAPI document provably accurate end to
end, and sloppy token handling in a public repository would undo the backend's security
discipline in one commit.

### XI. Accessible & Responsive by Default

The UI MUST be built on semantic HTML: native elements (`button`, `a`, `nav`, `main`,
`form`, ordered headings) before ARIA, with ARIA only filling genuine gaps. Every
interactive element MUST be keyboard-operable with a logical tab order and the expected
key behaviors (Enter/Space to activate, Escape to dismiss). Every focusable element MUST
show a visible focus state; suppressing focus outlines without an equivalent visible
replacement is PROHIBITED. All animation and transitions MUST respect
`prefers-reduced-motion`. Layouts MUST be responsive and fully usable from small-phone
widths (~360 px) through desktop, with no horizontal scrolling or broken interactions at
any supported width.

**Rationale**: Accessibility and responsiveness are baseline engineering competence, not
enhancements; their absence is one of the first things a reviewer notices.

### XII. Intentional UI — Design Tokens & Complete States

Visual design MUST flow from one set of design tokens (color, typography, spacing,
radius, elevation) defined once and referenced everywhere; scattering ad-hoc hex values
and magic pixel numbers through component styles is PROHIBITED. Generic template-style
UI — default scaffold aesthetics, stock admin-dashboard chrome, or unstyled
component-library defaults — is PROHIBITED: the UI MUST look deliberately designed for
TaskFlow. Motion MUST be purposeful, brief, and communicative; decorative or excessive
animation is PROHIBITED (and all motion obeys Principle XI's reduced-motion rule). Every
asynchronous view MUST implement all three states as first-class UI: a meaningful loading
state, a designed empty state, and an error state that surfaces the API's RFC 9457
problem details in plain language — raw spinners-forever, blank screens, and alert-box
errors are defects.

**Rationale**: Coherent tokens and complete states are what separate a crafted
demonstration from a scaffold; they are also the frontend mirror of Principle VI's
contract discipline.

### XIII. Frontend Testing & Browser-Verified Evidence

Frontend behavior MUST be tested at two levels: unit tests for components, services, and
signal logic, and end-to-end tests covering the critical user journeys the demonstration
exists to show (authentication and the core task flows) against the real backend API.
The evidence rule of this constitution extends to the frontend: no frontend task,
feature, or fix is complete without fresh, browser-based verification — passing unit and
e2e output plus a real rendered check (screenshot or e2e artifact) produced after the
final change. "It compiles" and stale screenshots are not evidence.

**Rationale**: Principle IV's discipline would be hollow if the UI layer were exempt;
browser evidence is the frontend equivalent of the backend's HTTP transcript.

## Engineering Standards

- **Automated formatting**: `dotnet format` (with `.editorconfig` committed at the repo
  root) is the single source of style truth. Code MUST be formatted before every commit;
  formatting disputes are settled by the tool, not by preference.
- **Automated builds**: `dotnet build` MUST succeed with zero warnings and `dotnet test`
  MUST pass on every commit that reaches `main`. A CI workflow (GitHub Actions) MUST run
  restore, format verification (`dotnet format --verify-no-changes`), build, and the full
  test suite on every push and pull request.
- **Frontend tooling parity** *(binding once `src/web` contains code)*: Prettier and
  angular-eslint, with configuration committed at the frontend root, are the single
  source of frontend style truth. `ng build` MUST succeed with zero errors under fully
  strict compilation, and unit and e2e suites MUST pass. CI MUST run frontend lint,
  format verification, build, and tests on every push and pull request touching
  `src/web`, alongside — never instead of — the existing backend gates.
- **Documentation completeness**: `README.md` MUST let a stranger clone, configure, run,
  and test the project from scratch: prerequisites, PostgreSQL setup, secret/environment
  configuration, run commands, test commands, and a short architecture overview with the
  reasoning behind key decisions. Endpoint documentation lives in the OpenAPI document;
  the README links to it rather than duplicating it. Documentation updates ship in the
  same change as the behavior they describe. Once the frontend exists, the same standard
  covers it: setup, run, test, and API-client regeneration instructions.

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
  the failure is reported as-is, never papered over. For frontend work, Principle XIII
  defines the equivalent evidence: passing unit/e2e output plus browser-rendered proof.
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
  (contract consistency), and VII (no secrets) explicitly before merge. Pull requests
  touching `src/web` MUST additionally verify Principles X (generated contracts, secure
  auth handling), XI (accessibility), and XIII (browser-verified evidence) explicitly
  before merge.

**Version**: 1.1.0 | **Ratified**: 2026-07-23 | **Last Amended**: 2026-07-23
