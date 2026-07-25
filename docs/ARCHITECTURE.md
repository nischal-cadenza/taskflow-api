# TaskFlow Architecture

One deployable, four compile-time layers, two custom abstractions. Everything
else is the platform. Decisions with alternatives live in [adr/](adr/).

## Container view

```mermaid
flowchart LR
    Browser[Browser] --> Web[Angular web client]
    Web -->|"JWT bearer · /api/v1 via dev proxy"| Api
    Client[API client / Swagger UI] -->|"JWT bearer · /api/v1"| Api

    subgraph Host["TaskFlow.Api (single deployable)"]
        Api[Endpoints + ProblemDetails + OpenAPI] --> App[TaskFlow.Application\nservices · DTOs · access guard]
        App --> Domain[TaskFlow.Domain\nentities · enums]
        Infra[TaskFlow.Infrastructure\nEF Core · migrations · JWT · seeder] -->|implements| App
    end

    Infra -->|Npgsql| PG[(PostgreSQL 17)]
    Api -->|/health| PG
```

Dependency rule: `Api → Application + Infrastructure`,
`Infrastructure → Application`, `Application → Domain`, `Domain → nothing`.
The only custom seams are `ITaskFlowDbContext` (EF context behind an
interface) and `IJwtTokenService` (token issuance). Time is the framework
`TimeProvider`; password hashing is the framework `PasswordHasher<User>`.
Repository and Angular placement rules live in
[architecture/REPOSITORY_STRUCTURE.md](architecture/REPOSITORY_STRUCTURE.md).

## Request flow — PATCH a task

```mermaid
sequenceDiagram
    participant C as Client
    participant E as TaskEndpoints
    participant G as ProjectAccessGuard
    participant S as TaskService
    participant DB as PostgreSQL

    C->>E: PATCH /api/v1/tasks/{id} (merge body)
    E->>S: UpdateAsync(callerId from JWT "sub", Optional<T> fields)
    S->>G: ForTaskAsync(callerId, taskId)
    G->>DB: load task · role · membership (role read per request)
    G-->>S: TaskAccess (or null → 404 concealment)
    S->>S: validate set fields (400 lists allowed values)
    S->>DB: apply per-field changes + one TaskActivity row per change
    Note over S,DB: single SaveChanges = one transaction (FR-024)
    S-->>E: ServiceResult<TaskDto>
    E-->>C: 200 TaskDto | RFC 9457 problem
```

Key properties:

- **Authorization is data, not claims** — the JWT contributes only identity
  (`sub`); role and membership come from the database on every request, so a
  demotion applies to the very next call (spec US2-S3).
- **Concealment** — any project/task the caller cannot view answers `404`
  without confirming existence.
- **Merge PATCH** — `Optional<T>` distinguishes "omitted" from "null":
  omitted fields stay untouched, explicit null clears. Concurrent editors
  interleave per field (the spec's last-write-wins), and the audit trail
  records both writes.

## Entity model

```mermaid
erDiagram
    users ||--o{ projects : owns
    users ||--o{ project_members : "belongs via"
    projects ||--o{ project_members : has
    projects ||--o{ tasks : contains
    projects ||--o{ labels : defines
    users |o--o{ tasks : "assigned to"
    tasks ||--o{ comments : has
    users ||--o{ comments : authors
    tasks ||--o{ task_labels : tagged
    labels ||--o{ task_labels : applied
    tasks ||--o{ task_activities : logs
    users ||--o{ task_activities : acted
```

Schema notes: snake_case naming; `uuid` v7 primary keys; enums stored as
text; `due_date` is a `date` (overdue ≡ past date ∧ not Done, computed in
UTC); label uniqueness is case-insensitive via a normalized column; deleting
a project cascades to everything it contains.

## Error contract

Every non-2xx response is RFC 9457 `application/problem+json` from one of
three sources: built-in validation (400 with field `errors`), the
`ServiceResult` mapper (401/403/404/409 from one switch in
`ResultExtensions`), or the global exception handler (500, no internals).

## Testing shape

- **Unit** (no Docker): JWT issuance/validation rules, result mapping,
  `Optional<T>` JSON semantics.
- **Integration** (Testcontainers PostgreSQL 17, one container per run, one
  database per test class): endpoint behavior story by story, the full
  authorization matrix, migrations-apply-to-empty-database, seeder profile
  and idempotency, and a `Category=Smoke` demo-journey suite.
