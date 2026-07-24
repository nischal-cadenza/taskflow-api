# ADR 0001 — Modular monolith, four projects, one deployable

**Status**: Accepted (2026-07-23)

## Context

TaskFlow is a public interview project. The constitution demands a single
deployable and prohibits unjustified architectural machinery; the feature set
(auth, projects, tasks, comments, labels, audit) is one cohesive domain.

## Decision

One ASP.NET Core host, compile-time layered into `Domain`, `Application`,
`Infrastructure`, and `Api` under `src/backend`. Dependency direction:
`Api → Application + Infrastructure`, `Infrastructure → Application`,
`Application → Domain`, `Domain → nothing`. Exactly two custom abstractions
(`ITaskFlowDbContext`, `IJwtTokenService`) — each a real DI/test seam.

Naming note: the task entity is `TaskItem` and its status enum
`TaskItemStatus`, deliberately avoiding collisions with
`System.Threading.Tasks.Task`/`TaskStatus` that implicit usings import
everywhere.

## Consequences

- Every layer is unit- or integration-testable without ceremony; the domain
  compiles with zero dependencies.
- Microservices, message brokers, and event sourcing are rejected: no
  scaling requirement exists, and each would multiply operational surface
  without adding a demonstrable capability.
- If real service boundaries ever emerge, the feature-folder layout inside
  `Application` is the seam to split along.
