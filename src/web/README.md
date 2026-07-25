# TaskFlow Web Client

Angular 22 demonstration client for the TaskFlow API (feature `002-taskflow-web`).
Standalone components, zoneless change detection, fully strict TypeScript, signals-first
state in plain services — no NgRx-style store, no UI component library. All visuals come
from one Tailwind v4 `@theme` design-token set in [`src/styles.css`](src/styles.css).

## Prerequisites

- Node.js 22 LTS + npm
- The backend stack running (see the repository README): `docker compose up -d` and
  `dotnet run --project src/backend/TaskFlow.Api` (serves `http://localhost:5153`)

## Scripts

```bash
npm start             # dev server on :4200 — proxies /api and /openapi to :5153
npm test              # Vitest unit suite (append -- --watch=false for one-shot)
npm run e2e           # Playwright journeys vs the REAL API + PostgreSQL (stack must be up)
npm run lint          # angular-eslint
npm run format:check  # Prettier verification (npm run format to fix)
npm run build         # production build, fully strict
npm run generate:api  # refresh openapi/v1.json + regenerate src/app/platform/api/generated
```

## Generated API client — never hand-edit

`src/app/platform/api/generated/` is **generated** by ng-openapi-gen from the committed snapshot
[`openapi/v1.json`](openapi/v1.json) (Constitution X). When the backend contract
changes: run `npm run generate:api` and commit the snapshot and the regenerated output
together in the same change. The folder is excluded from lint/format.

## Session storage trade-off (Constitution X documentation)

The session envelope (JWT, expiry, user) lives in `sessionStorage`: it survives a
reload inside the tab (spec FR-003) yet vanishes when the tab closes and is invisible
to other tabs. Any JS-readable storage is XSS-exposed; accepted here because the app
ships zero third-party runtime scripts, Angular sanitizes bindings, and the deployment
target is a local interview demo. Tokens are attached by one functional interceptor
and never appear in URLs or logs; expiry is handled reactively (60-minute tokens, no
refresh endpoint — signing in again is the only recovery).

## Layout

- `src/app/platform/` — session store, auth interceptor + guards, RFC 9457 problem mapper,
  AsyncState/PagedState helpers
- `src/app/platform/api/generated/` — generated client (see above)
- `src/app/shell/` — application frame and route-level not-available screen
- `src/app/design-system/` — token-styled primitives (button, badge, skeleton, empty
  state, confirm dialog, toasts)
- `src/app/features/` — auth, projects, and tasks (workspace, board/list/filters,
  detail, comments, activity, form)
- `e2e/` — Playwright journeys per user story plus keyboard, reduced-motion, and
  performance evidence suites (desktop + 360 px projects)

Demo accounts are the documented fictional seeds (see the repository README);
`admin@taskflow.local` sees every project.
