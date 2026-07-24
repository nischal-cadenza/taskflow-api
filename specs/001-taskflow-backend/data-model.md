# Data Model: TaskFlow Task Management Backend

**Date**: 2026-07-23 | **Plan**: [plan.md](plan.md) | **Spec**: [spec.md](spec.md)

Conventions (from research): snake_case schema; `uuid` PKs generated as GUID v7 in
code; `timestamptz` UTC audit timestamps (`created_at_utc`, `updated_at_utc`) on every
user-visible entity (FR-026); enums stored as `text` via EF value conversion; all FKs
`uuid`. EF Core 10 + Npgsql; migrations committed.

## Entity Relationship Diagram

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

## Entities

### users

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| email | varchar(254) | NOT NULL; stored lowercase-normalized; UNIQUE index |
| display_name | varchar(100) | NOT NULL |
| password_hash | text | NOT NULL (framework `PasswordHasher<User>` output; never exposed — FR-006) |
| role | text | NOT NULL; `Admin` \| `Member`; default `Member` (FR-004) |
| created_at_utc / updated_at_utc | timestamptz | NOT NULL |

Rules: email uniqueness is case-insensitive via lowercase normalization at the
application boundary (FR-001). Role changes guarded by the last-admin transaction
check (FR-005). Users are never deleted (out of scope).

### projects

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| name | varchar(100) | NOT NULL (not unique — spec assumption) |
| description | varchar(1000) | NULL |
| owner_id | uuid | NOT NULL; FK → users; owner is permanent (spec assumption) |
| created_at_utc / updated_at_utc | timestamptz | NOT NULL |

Rules: creating a project also inserts the owner's `project_members` row in the same
transaction (FR-007). Deleting a project cascades to tasks, labels, memberships (and
transitively comments, task_labels, task_activities) — spec Edge Cases. Owner's
membership row cannot be removed (409).

### project_members

| Column | Type | Constraints |
|---|---|---|
| project_id | uuid | PK part; FK → projects ON DELETE CASCADE |
| user_id | uuid | PK part; FK → users |
| added_at_utc | timestamptz | NOT NULL |

Rules: composite PK prevents duplicate membership (Edge Cases: 409 on re-add).
Removing a row unassigns that user's tasks in the project in the same transaction
(FR-010); comments and activity attribution remain.

### tasks

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK (plain opaque id — clarification) |
| project_id | uuid | NOT NULL; FK → projects ON DELETE CASCADE |
| title | varchar(200) | NOT NULL |
| description | varchar(4000) | NULL |
| status | text | NOT NULL; `ToDo` \| `InProgress` \| `InReview` \| `Done`; default `ToDo` (FR-012) |
| priority | text | NOT NULL; `Low` \| `Medium` \| `High` \| `Critical`; default `Medium` (FR-013) |
| due_date | date | NULL; past values allowed (Edge Cases); DateOnly in code |
| assignee_id | uuid | NULL; FK → users; must be a member of project_id at write time (FR-014, service-enforced) |
| created_at_utc / updated_at_utc | timestamptz | NOT NULL |

Indexes: `(project_id)`, `(assignee_id)`, `(project_id, due_date)` — sized for the
seeded dataset (SC-004); search uses `ILIKE` over title/description (adequate at
demo scale; documented tradeoff).

State transitions: any status → any status (FR-012); every change logged to
task_activities in the same transaction (FR-024). API values are the display strings
("To Do", "In Progress", "In Review", "Done") mapped to the storage names above.

### labels

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| project_id | uuid | NOT NULL; FK → projects ON DELETE CASCADE |
| name | varchar(50) | NOT NULL; UNIQUE per project, case-insensitive: unique index on `(project_id, lower(name))` (FR-018) |
| color | char(7) | NULL; `#RRGGBB` pattern |
| created_at_utc / updated_at_utc | timestamptz | NOT NULL |

### task_labels

| Column | Type | Constraints |
|---|---|---|
| task_id | uuid | PK part; FK → tasks ON DELETE CASCADE |
| label_id | uuid | PK part; FK → labels ON DELETE CASCADE |

Rules: label and task must share the same project (service-enforced; Edge Cases).
Label deletion detaches everywhere via cascade (FR-019). Attach is idempotent.

### comments

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| task_id | uuid | NOT NULL; FK → tasks ON DELETE CASCADE |
| author_id | uuid | NOT NULL; FK → users |
| body | varchar(2000) | NOT NULL |
| is_edited | boolean | NOT NULL default false (US3: edited marker) |
| created_at_utc / updated_at_utc | timestamptz | NOT NULL |

Rules: edit → author only, sets `is_edited`; delete → author, project owner, or
Admin (FR-017). Listed oldest-first (FR-016). Not mirrored into task_activities
(spec US5 scope).

### task_activities

| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK |
| task_id | uuid | NOT NULL; FK → tasks ON DELETE CASCADE |
| actor_id | uuid | NOT NULL; FK → users |
| type | text | NOT NULL; `Created` \| `FieldChanged` \| `LabelAdded` \| `LabelRemoved` |
| field | text | NULL; for FieldChanged: `Title` \| `Description` \| `Status` \| `Priority` \| `DueDate` \| `Assignee` |
| old_value | text | NULL; human-readable representation (e.g., assignee display name, "In Progress") |
| new_value | text | NULL; same representation rules |
| occurred_at_utc | timestamptz | NOT NULL |

Index: `(task_id, occurred_at_utc)`. Rows are immutable (FR-024); written in the same
transaction as the change they record; chronological reads (FR-025). Rows survive
member removal (attribution preserved) and die with the task/project (cascade).

## Validation Rules (input tier — resolves clarify-deferred field limits)

| Field | Rule |
|---|---|
| email | required; ≤254 chars; must match a pragmatic email pattern; normalized lowercase |
| password | required; 8–128 chars (FR-001); never logged or echoed |
| display_name | required; 1–100 chars |
| project.name | required; 1–100 chars |
| project.description | optional; ≤1000 chars |
| task.title | required; 1–200 chars |
| task.description | optional; ≤4000 chars |
| task.status / priority / sort fields | must be a documented allowed value; violations list allowed values (Edge Cases) |
| due_date | optional; ISO `YYYY-MM-DD`; past allowed |
| comment.body | required; 1–2000 chars |
| label.name | required; 1–50 chars |
| label.color | optional; regex `^#[0-9A-Fa-f]{6}$` |
| page / pageSize | page ≥1 (default 1); pageSize 1–100 (default 20) (FR-023) |

Business rules (service tier, ProblemDetails on refusal): assignee must be project
member (400/422→ documented as 400 domain refusal); label/task same project;
duplicate label name → 409; duplicate member → 409; member-add email unknown → 404;
last-admin demotion → 409; owner membership removal → 409; non-member access → 404
concealment (FR-009).

## Seed Dataset Profile (FR-028, deterministic — fixed seed)

| What | Volume |
|---|---|
| Users | 8: 1 Admin (`admin@taskflow.local`) + 7 Members (`*.@taskflow.local`), documented demo-only passwords |
| Projects | 4 (varied team sizes 3–6, realistic names/descriptions) |
| Labels | 12–16 across projects (e.g., `bug`, `feature`, `docs`, colored) |
| Tasks | ~240 total; all four statuses & priorities represented; ~15% overdue; ~20% unassigned; due dates spread ±45 days around today |
| Comments | ~150 across ~40% of tasks |
| Activities | Generated per task from simulated edit sequences (creation + 0–5 changes each) |

Seeding runs on startup in Development only, after migrations, only when the database
is empty (safe re-run). Demo credentials are fictional sample data, clearly labeled —
not secrets (constitution VII note in plan).
