# ADR 0005 — Merge PATCH, last-write-wins, and the transactional audit trail

**Status**: Accepted (2026-07-23)

## Context

The spec fixes concurrency behavior: concurrent task edits resolve
last-write-wins **per field**, with the audit trail recording both writes.
JSON cannot natively distinguish "property omitted" from "property null",
yet clearing a due date must be expressible.

## Decision

- Task/project updates are PATCH with merge semantics implemented via a
  ~30-line `Optional<T>` struct + JSON converter: an absent property stays
  `Unset`; a present property (including explicit `null`) is applied.
  Nullable fields (description, due date, assignee) clear on explicit null.
- No user-facing optimistic-concurrency tokens (`xmin`/ETags): the spec's
  clarified behavior makes them dead weight, and a 412-retry protocol is
  demo-hostile. Real invariants use database uniqueness and single-save
  atomicity instead.
- Every effective change writes one `task_activities` row (actor, field,
  old → new display values) **in the same `SaveChangesAsync`** as the change
  itself — the trail cannot diverge from the data.

## Consequences

- Two editors interleave per field instead of clobbering whole records, and
  the history shows exactly who changed what.
- History rows are immutable and cascade with their task/project.
- If a future client needs conflict *detection*, add an `If-Unmodified-Since`
  or `xmin` check then — the audit substrate already exists.
