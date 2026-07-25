# Quickstart: TaskFlow Backend

**Date**: 2026-07-23 | Targets spec SC-001 (fresh checkout → running with data in
<10 min) and SC-007 (3-minute demo). The implemented README.md must keep these steps
current; this file is the design-time source for it.

## Prerequisites

- .NET 10 SDK (`dotnet --version` → 10.x)
- Docker Desktop / Docker Engine (for PostgreSQL and Testcontainers)

## Run it

```bash
# 1. Start PostgreSQL (local-only dev credentials live in docker-compose.yml)
docker compose up -d

# 2. Provide the one required secret (never committed): JWT signing key ≥32 bytes
dotnet user-secrets set "Jwt:SigningKey" "$(openssl rand -base64 48)" \
  --project src/backend/TaskFlow.Api

# 3. Run the API — Development mode auto-applies migrations and seeds demo data
#    (only when the database is empty; re-runs are safe)
dotnet run --project src/backend/TaskFlow.Api
```

Open Swagger UI at the launch URL (`/swagger`). Health: `GET /health`.

## 3-minute demo script (SC-007)

1. `POST /api/v1/auth/login` — `admin@taskflow.local` + the demo password printed in
   the seed section of README (fictional, demo-only).
2. Click **Authorize** in Swagger UI, paste the `accessToken`.
3. `POST /api/v1/projects` — create "Interview Demo".
4. `POST /api/v1/projects/{id}/members` — add `taylor@taskflow.local` by email.
5. `POST /api/v1/projects/{id}/tasks` — title "Walk through architecture",
   priority "High", due tomorrow, assignee Taylor.
6. `PATCH /api/v1/tasks/{taskId}` — `{"status": "Done"}`.
7. `GET /api/v1/tasks/{taskId}/activity` — show the full audited trail.
8. Bonus: `GET /api/v1/projects/{id}/tasks?overdue=true&sortBy=dueDate&sortDir=asc`
   on a seeded project; `GET /api/v1/tasks/assigned-to-me`.

## Test it (constitution Principle IV/V evidence)

```bash
# Unit tests (no Docker needed)
dotnet test tests/backend/TaskFlow.UnitTests

# Integration tests — real PostgreSQL 17 via Testcontainers (Docker required)
dotnet test tests/backend/TaskFlow.IntegrationTests

# Endpoint smoke subset only
dotnet test tests/backend/TaskFlow.IntegrationTests --filter "Category=Smoke"

# Everything, as CI runs it
dotnet format --verify-no-changes && dotnet build -warnaserror && dotnet test
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| Startup fails: "Jwt:SigningKey missing/too short" | Re-run step 2 (fail-fast is intentional — constitution VII) |
| `/health` reports database unhealthy | `docker compose ps` — Postgres must be `healthy`; `docker compose up -d` |
| Integration tests can't start containers | Ensure Docker daemon is running; first run pulls `postgres:17-alpine` |
| Want a fresh demo dataset | `docker compose down -v && docker compose up -d`, then rerun the API (empty DB → reseed) |
