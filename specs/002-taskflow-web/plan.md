# Implementation Plan: TaskFlow Web Client

**Branch**: `002-taskflow-web` | **Date**: 2026-07-24 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/002-taskflow-web/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command. See `.specify/templates/plan-template.md` for the execution workflow.

## Summary

A polished, demonstration-focused Angular web client at `src/web` for the existing
TaskFlow API: sign-in, projects overview, a project workspace with a Kanban board
(swipeable single column on mobile) and sortable list view, single-select combinable
search/filters, drag-and-keyboard status moves, a task detail panel with comments and
audit history, task create/edit/delete with validation and confirmations, and complete
loading/empty/error/expired-session states. Technical approach: Angular 22 standalone +
zoneless + fully strict, signals-first state in plain services, an ng-openapi-gen client
generated from the backend's OpenAPI document, Tailwind v4 `@theme` design tokens with
custom components (no component library), Angular CDK headless primitives for drag and
dialogs, Vitest unit tests (TDD) and Playwright e2e against the real API + PostgreSQL.
The backend is not modified in any way.

## Technical Context

**Language/Version**: TypeScript (Angular 22 toolchain; `strict: true` +
`strictTemplates`); Node 22 LTS

**Primary Dependencies**: Angular 22 (standalone, zoneless, signals), @angular/cdk
(drag-drop, dialog, a11y), Tailwind CSS v4 (`@theme` tokens), ng-openapi-gen (dev-time
client generation), typed Reactive Forms

**Storage**: None owned by the client — the API is the single source of truth;
`sessionStorage` holds only the session envelope (token, expiry, user) per research R5

**Testing**: Vitest unit tests (test-first per Constitution IV), Playwright e2e driving
the five user-story journeys against the real API + PostgreSQL 17 (compose) with the
deterministic seed

**Target Platform**: Current evergreen desktop and mobile browsers, viewports ~360 px
and up; no runtime CDN or external requests

**Project Type**: Web SPA added to the existing repository at `src/web`; zero backend
changes

**Performance Goals**: Spec SC-001/003/009 — populated board ≤3 interactions with ≤2 s
waits; search/filter/view-switch/status-move reflected <1 s at ~250-task demo volume;
reload-to-restored-view <2 s

**Constraints**: Constitution v1.1.0 Principles VIII–XIII (demonstration layer only, no
unsupported-capability UI, generated client, secure token handling, accessibility,
design tokens, browser-verified evidence); single-select filter dimensions; reactive-only
session expiry (60-minute tokens, no refresh); Angular dev proxy — no CORS/config edits
to the backend

**Scale/Scope**: 5 user stories; 4 routed screens (sign-in, projects, workspace, task
detail overlay route) + not-available screen; ~240 seeded tasks across 4 projects; one
demo user at a time

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Verdict | Evidence |
|---|-----------|---------|----------|
| I | Simplicity over cleverness | ✅ PASS | No state library, no wrapper layers; only headless CDK primitives justified in research R7; every dependency traceable to a spec FR |
| II | Backend-first delivery | ✅ PASS | Backend feature 001 is merged, tested, documented; this client consumes the finished `/api/v1` contract and drives no changes to it (research R10: dev proxy, zero backend edits) |
| III | Clean, maintainable .NET code | ✅ PASS (n/a) | No .NET code is touched by this feature |
| IV | Test-driven implementation | ✅ PASS | Vitest red-green-refactor for every behavior; tasks phase must order failing tests before implementation (research R8) |
| V | PostgreSQL integration testing | ✅ PASS | E2E journeys run against the real API + real PostgreSQL with the deterministic seed — never mocks (research R9) |
| VI | Consistent API contracts & errors | ✅ PASS | Client is generated from the OpenAPI document; RFC 9457 problem responses are mapped to field-level and screen-level states (contracts/api-consumption.md) |
| VII | No committed secrets | ✅ PASS | Frontend holds no secrets; seeded demo credentials remain fictional and documented; nothing sensitive in committed config |
| VIII | Frontend as demonstration layer | ✅ PASS | Scope = spec's five stories; Out of Scope list enforced; consumption matrix is the zero-unsupported-affordances audit artifact (SC-008) |
| IX | Modern Angular discipline | ✅ PASS | Angular 22 standalone-only, zoneless, fully strict TS + templates, signals-first services, no NgRx-style libraries (research R1–R3) |
| X | Generated contracts & secure auth | ✅ PASS | ng-openapi-gen client committed with source snapshot; single functional interceptor + guards; `sessionStorage` trade-off documented; tokens never in URLs/logs (research R4–R5) |
| XI | Accessible & responsive by default | ✅ PASS | Semantic HTML + CDK a11y (focus trap, LiveAnnouncer); keyboard parity for every pointer interaction incl. drag; visible focus; reduced-motion token; 360 px swipeable single-column board (spec FR-030/031) |
| XII | Intentional UI — tokens & states | ✅ PASS | Single Tailwind `@theme` token source; no component library (no template-style UI); loading/empty/error designed for every data-bearing screen (spec FR-029, SC-006) |
| XIII | Frontend testing & browser evidence | ✅ PASS | Vitest unit + Playwright e2e vs real stack; traces/screenshots are the completion evidence (research R8–R9) |
| — | Engineering standards (frontend parity) | ✅ PASS | Prettier + angular-eslint committed at `src/web`; CI frontend job (lint, format check, strict build, unit tests) alongside backend gates (research R12) |

**Post-design re-check (after Phase 1 artifacts)**: ✅ PASS — data model introduces no
hand-written DTOs (server types come from the generated client; client-owned state is
UI-only), the consumption matrix maps every affordance to a documented endpoint and
lists deliberately unconsumed endpoints, and no design element requires a backend
change. No Complexity Tracking entries needed.

## Project Structure

### Documentation (this feature)

```text
specs/002-taskflow-web/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/           # Phase 1 output (/speckit-plan command)
│   └── api-consumption.md
├── checklists/
│   └── requirements.md  # Spec quality checklist (passed)
└── tasks.md             # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/web/                         # Angular 22 workspace (this feature; backend untouched)
├── angular.json
├── package.json                 # scripts: start, build, test, e2e, lint, format:check, generate:api
├── tsconfig.json                # strict + strictTemplates
├── proxy.conf.json              # /api + /openapi → http://localhost:5153 (dev only)
├── eslint.config.js             # angular-eslint
├── .prettierrc
├── openapi/
│   └── v1.json                  # committed snapshot of the backend OpenAPI document
├── src/
│   ├── index.html
│   ├── main.ts
│   ├── styles.css               # Tailwind v4 + @theme design tokens (single token source)
│   └── app/
│       ├── app.config.ts        # zoneless, router, http(withInterceptors), provideAnimations-free
│       ├── app.routes.ts        # /sign-in, /projects, /projects/:projectId,
│       │                        #   /projects/:projectId/tasks/:taskId, ** → not-available
│       ├── app.ts               # shell: header (user identity, sign-out), router outlet
│       ├── platform/
│       │   ├── api/generated/   # GENERATED by ng-openapi-gen — committed, never hand-edited
│       │   ├── auth/            # session store (signals + sessionStorage), interceptor, guards
│       │   ├── http/            # problem-details error mapping (RFC 9457 → UI states)
│       │   └── state/           # AsyncState<T> helpers
│       ├── features/
│       │   ├── sign-in/
│       │   ├── projects/        # overview list
│       │   ├── workspace/       # board (columns, cards, drag), list view, filter bar,
│       │   │                    #   view toggle, per-column paging
│       │   └── task/            # detail panel (comments, activity), create/edit form,
│       │                        #   delete + discard confirmations
│       └── shared/ui/           # button, badge, dialog shell, empty-state, skeleton,
│                                #   toast/announcer, form field — custom, token-styled
└── e2e/                         # Playwright: one spec per user story + states sweep
```

**Structure Decision**: Frontend-only addition inside the existing repository — the
"web application" layout with `src/backend` (existing, untouched) and `src/web` (new
Angular workspace). Unit tests are co-located `*.spec.ts` files per Angular convention;
e2e lives in `src/web/e2e`. This matches Constitution VIII's designated `src/web` home
and the repo structure CLAUDE.md documents.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

No violations — table intentionally empty.
