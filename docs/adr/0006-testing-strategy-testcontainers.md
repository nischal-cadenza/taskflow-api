# ADR 0006 — Testing strategy: real PostgreSQL, tests-first, no fakes

**Status**: Accepted (2026-07-23)

## Context

The constitution makes TDD non-negotiable and bans InMemory/SQLite test
doubles for data paths: providers diverge from PostgreSQL semantics (case
sensitivity, constraints, SQL translation), so tests against them prove
little.

## Decision

- **xUnit v3** with **FluentAssertions pinned to 7.x** (Apache-2.0 forever;
  v8 moved to a commercial license — a public repo stays unambiguous) and
  Moq only at genuine seams.
- **Unit tests** cover pure logic: JWT issuance/validation, result→HTTP
  mapping, `Optional<T>` JSON semantics.
- **Integration tests** carry the behavioral load: one
  `postgres:17-alpine` Testcontainer per test run, one **database per test
  class** (created via `CREATE DATABASE`, migrated by the real migrations),
  the actual host booted by `WebApplicationFactory` with configuration
  overrides. Suites cover each user story's acceptance scenarios, the full
  authorization matrix, migrations-against-empty-database, the seeder
  profile, and a `Category=Smoke` demo journey.
- Tests were written first and observed failing throughout (red → green per
  story), which caught real defects during development — e.g. an EF version
  unification bug that silently emptied migration discovery, and a
  validation-filter crash on `Optional<T>` PATCH bodies.

## Consequences

- The suite is slower than in-memory fakes (~seconds, one container reused)
  but every green run is evidence about production behavior.
- CI (`ubuntu-latest`) runs the same containers — no second code path.
- Mocking `DbSet` is explicitly a non-goal; service logic that touches data
  is tested through the API against the real engine.
