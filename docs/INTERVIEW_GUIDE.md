# TaskFlow Interview Guide

How to demo this project in three minutes, and how to answer the questions
that usually follow. The deep dives live in [ARCHITECTURE.md](ARCHITECTURE.md)
and [adr/](adr/).

## The 3-minute demo

Prep (once): `docker compose up -d` → set the JWT secret (README step 2) →
`dotnet run --project src/backend/TaskFlow.Api` → open `/swagger`.

1. **Login** — `POST /api/v1/auth/login` with `admin@taskflow.local` /
   `TaskFlow!Demo2026` → paste the token into **Authorize**.
2. **Create** — `POST /api/v1/projects` "Interview Demo" → note the response
   shape: camelCase, timestamps, owner embedded.
3. **Collaborate** — add `taylor@taskflow.local` by email; create a task with
   priority `High`, tomorrow's due date, assigned to Taylor.
4. **Work it** — `PATCH /api/v1/tasks/{id}` with `{"status": "Done"}` — point
   out merge semantics: one field sent, nothing else touched.
5. **Prove it** — `GET /api/v1/tasks/{id}/activity` — creation and every
   change with actor and old → new values, written in the same transaction.
6. **Scale it** — on a seeded project:
   `GET .../tasks?overdue=true&sortBy=dueDate&sortDir=asc`, then
   `?search=cache&status=In%20Progress`, then `pageSize=5&page=2` for the
   envelope. Finish with `GET /api/v1/tasks/assigned-to-me`.
7. **Break it (on purpose)** — send `{"status": "Bogus"}` → a 400 problem
   listing the allowed values; call a project you don't belong to as a
   Member → 404 concealment; demote-the-last-admin → 409.

## Talking points by principle

- **Simplicity**: one deployable, four projects, two custom interfaces.
  Everything else is the platform. Count the NuGet dependencies — each one
  is defensible aloud.
- **Test-first**: every story phase began with failing integration tests
  against real PostgreSQL. 87 tests; zero use of InMemory providers.
- **Security posture**: DB-resolved roles (demotion bites on the next
  request), 404 concealment, one generic login error, hashed passwords via
  the framework, fail-fast secret validation, nothing sensitive committed.
- **Contract discipline**: `/api/v1`, RFC 9457 everywhere, OpenAPI generated
  from code so it can't drift.

## "Why not X?" answers

| Question | Answer (ADR) |
|---|---|
| Microservices? | One domain, one team, no independent scaling need — a monolith with clean layers is the honest architecture (0001). |
| Repository pattern? | EF Core already is repository + unit of work; one `ITaskFlowDbContext` interface gives the seam without the zoo (0002). |
| ASP.NET Identity? | Brings 2FA/lockout/external-login schema the spec excludes; we need users, hashes, and a token (0003). |
| MediatR / CQRS libraries? | A 50-line `ServiceResult` and direct service calls do the same job legibly; the mediator adds indirection, not capability (0004). |
| Optimistic concurrency? | The spec chose per-field last-write-wins with a full audit trail; version tokens would add a retry protocol nobody asked for (0005). |
| Serilog? | Built-in JSON console logging is structured already; the swap is one line if a sink is ever needed (research R9). |
| Why FluentAssertions 7? | v8 went commercial; 7.x is Apache-2.0 forever — a public repo should be license-unambiguous (0006). |

## Known simplifications (say them before they're asked)

- No refresh tokens — 60-minute access tokens suit a demo; re-login is fine.
- No sign-in throttling/rate limiting — the instance is local; the spec
  records this as out of scope with a revisit-before-hosting note.
- Last-admin check is check-then-write inside one save — a concurrent-demotion
  race is theoretically possible and consciously accepted at this scale.
- Search is `LOWER LIKE`, not full-text — right-sized for ~240 rows; the
  upgrade path (PostgreSQL `tsvector`) is a good conversation.

## Where things live (fast navigation)

- Authorization in one place: `Application/Common/ProjectAccessGuard.cs`
- Error policy in one place: `Api/Infrastructure/ResultExtensions.cs`
- Merge-PATCH mechanics: `Application/Common/Optional.cs` + `TaskService.UpdateAsync`
- Audit writes: `Application/Tasks/ActivityRecorder.cs`
- The whole HTTP surface: `Api/Endpoints/*.cs` (one file per resource)
- Demo data: `Infrastructure/Persistence/Seeding/DemoDataSeeder.cs`
