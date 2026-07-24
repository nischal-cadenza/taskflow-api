# ADR 0002 — No repository layer over EF Core

**Status**: Accepted (2026-07-23)

## Context

A common .NET reflex is wrapping EF Core in `IRepository<T>` +
`IUnitOfWork`. The constitution explicitly bans generic repository wrappers
and single-implementation indirection without a seam.

## Decision

Application services depend on `ITaskFlowDbContext` — one interface exposing
the `DbSet`s and `SaveChangesAsync`, implemented by the EF Core context.
Queries are written where they are used; every use case is one
`SaveChangesAsync`, which is atomic (invariants like the last-admin guard and
member-removal unassignment ride the same save).

## Consequences

- EF Core *is* the repository/unit-of-work; we don't re-abstract it.
- LINQ stays visible and reviewable in services — no leaky
  `GetByIdWithIncludes` zoo.
- Data-path correctness is proven by integration tests against real
  PostgreSQL rather than by mocking `DbSet`, which the testing strategy
  (ADR 0006) treats as a non-goal.
- Swapping databases would require touching services — an accepted cost; the
  product commitment is PostgreSQL.
