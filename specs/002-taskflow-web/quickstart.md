# Quickstart: TaskFlow Web Client

**Date**: 2026-07-24 | **Plan**: [plan.md](plan.md)

Run the full stack locally and exercise every quality gate. The backend is used
exactly as shipped by feature 001 — no configuration or code changes.

## Prerequisites

- Docker (for PostgreSQL 17 via the repo's `docker-compose.yml`)
- .NET 10 SDK (backend)
- Node.js 22 LTS + npm (frontend; Angular 22 toolchain)

## 1. Start the backend stack

```bash
docker compose up -d
```

```bash
dotnet run --project src/backend/TaskFlow.Api
```

Development mode auto-applies migrations and seeds the deterministic demo dataset
(8 users, 4 projects, ~240 tasks) into an empty database. API listens on
`http://localhost:5153`; Swagger UI at `/swagger`; OpenAPI at `/openapi/v1.json`.
Demo credentials are the documented fictional accounts in the repository README.

## 2. Run the web client (dev)

```bash
cd src/web && npm ci && npm start
```

`npm start` serves on `http://localhost:4200` with the committed dev proxy
(`proxy.conf.json`) forwarding `/api` and `/openapi` to `localhost:5153` — same-origin
in the browser, zero CORS configuration, backend untouched. Sign in with a seeded
account and you should reach a populated board in three interactions (spec SC-001).

## 3. Quality gates (mirror CI)

```bash
cd src/web && npm run lint && npm run format:check && npm run build && npm test
```

- `npm test` — Vitest unit suite (written test-first per Constitution IV)
- `npm run build` — production build under fully strict compilation

## 4. End-to-end journeys (real API + real PostgreSQL)

```bash
cd src/web && npm run e2e
```

Requires steps 1–2's stack running. Playwright drives the five user-story journeys
with seeded credentials and saves traces/screenshots — the browser-rendered evidence
Constitution XIII requires before any "done" claim.

## 5. Regenerate the API client (only when the backend contract changes)

```bash
cd src/web && npm run generate:api
```

Fetches `/openapi/v1.json` from the running backend, refreshes the committed snapshot
(`src/web/openapi/v1.json`), and regenerates `src/app/platform/api/generated/` via ng-openapi-gen. Commit
the snapshot and generated output together in the same change (Constitution X). Never
hand-edit generated files.

## 10-minute demo path (spec SC-002)

Sign in → projects overview → open project (board) → search + stack a filter → clear →
drag a task To Do → In Review (point out the keyboard alternative) → open its detail:
fields, labels, comments (add one), audit trail → create a task (show validation) →
edit it → delete it (confirmation) → resize to ~360 px for the swipeable single-column
board → sign out.
