# ADR 0004 — RFC 9457 Problem Details as the only error shape

**Status**: Accepted (2026-07-23)

## Context

The spec demands field-level validation messages and one consistent error
shape across the API (FR-027), with existence concealment for inaccessible
resources (FR-009).

## Decision

Every non-2xx response is `application/problem+json`, produced by exactly
three sources:

1. **Built-in .NET 10 minimal-API validation** (`AddValidation` +
   DataAnnotations) → 400 with an `errors` dictionary. PATCH endpoints opt
   out (`DisableValidation`) because their `Optional<T>` merge bodies are
   validated in services, which produce the same 400 shape.
2. **`ServiceResult` mapping** — services return typed failures
   {Validation, Unauthorized, Forbidden, NotFound, Conflict}; one switch in
   `ResultExtensions` maps them to 400/401/403/404/409. Concealment is a
   NotFound like any other.
3. **`GlobalExceptionHandler`** — unhandled exceptions log fully and answer
   a bare 500 problem with no internal detail.

## Consequences

- Clients (and interviewers) see one error grammar everywhere, including a
  `traceId` for correlation.
- Services stay HTTP-free and unit-testable; status-code policy lives in one
  file.
- Hand-rolled ~50-line `ServiceResult` instead of MediatR/ErrorOr/OneOf —
  the mediator pattern is constitution-banned and the libraries would wrap
  what one switch already does.
