# Repository Structure

TaskFlow keeps production code under `src`, tests under `tests`, and operational
or explanatory material at the repository root. The layout follows the existing
single-host .NET architecture and Angular feature boundaries; it does not add a
second application architecture.

```text
.
├── .config/dotnet-tools.json       # Local dotnet tool manifest
├── .editorconfig
├── .github/workflows/ci.yml        # CI gates
├── .specify/                       # Spec Kit governance, scripts, and templates
├── docs/
│   ├── architecture/REPOSITORY_STRUCTURE.md
│   ├── adr/
│   ├── ARCHITECTURE.md
│   └── INTERVIEW_GUIDE.md
├── specs/                         # Spec Kit artifacts and browser evidence
├── src/
│   ├── backend/
│   │   ├── TaskFlow.Api/
│   │   ├── TaskFlow.Application/
│   │   ├── TaskFlow.Domain/
│   │   └── TaskFlow.Infrastructure/
│   └── web/                       # Angular workspace
├── tests/backend/
│   ├── TaskFlow.UnitTests/
│   └── TaskFlow.IntegrationTests/
├── Directory.Build.props
├── TaskFlow.sln
├── docker-compose.yml
├── global.json
└── README.md
```

There is no empty top-level `scripts` directory. Add one only when the repository
has shared automation that cannot live in an existing package or CI command.

## Backend boundaries

Project references flow in one direction:

```text
TaskFlow.Api ───────────────┐
  ├── TaskFlow.Application │
  └── TaskFlow.Infrastructure ──> TaskFlow.Application ──> TaskFlow.Domain
```

- `TaskFlow.Domain` owns entities, value semantics, and enums. It has no project
  references and must not acquire ASP.NET Core, EF Core, or authentication concerns.
- `TaskFlow.Application` owns capability-oriented use cases, request/response
  contracts, validation, access rules, and the two infrastructure seams. It depends
  on Domain, never Api or Infrastructure.
- `TaskFlow.Infrastructure` owns EF Core persistence, migrations, seeding, and JWT
  implementation. It implements Application abstractions.
- `TaskFlow.Api` is the composition root. It owns HTTP endpoints, authentication and
  OpenAPI setup, exception/Problem Details handling, health checks, and startup.

In Application, add code to the capability it changes (`Auth`, `Projects`, `Tasks`,
`Comments`, `Labels`, `Users`, or `Activity`). In Api, add HTTP handlers to
`Endpoints` and host-wide delivery concerns to `Infrastructure`. Keep Domain types
independent and close to the entities they describe. In Infrastructure, use the
existing `Persistence` and `Security` boundaries. Do not add repository wrappers,
mediator layers, or one-off interfaces to make the folder tree more symmetrical.

## Angular boundaries

The Angular workspace configuration stays in `src/web`; application source stays in
`src/web/src`, with `main.ts` directly under that directory.

```text
src/web/src/app/
├── app.config.ts
├── app.routes.ts
├── design-system/                # Reusable visual primitives only
├── features/
│   ├── auth/
│   ├── projects/
│   └── tasks/
│       └── workspace/
├── platform/
│   ├── api/generated/
│   ├── auth/
│   ├── http/
│   └── state/
├── shell/                        # App frame and route-level fallback
└── testing/                      # Shared test fixtures only
```

- Put a screen, its feature state, template, and co-located unit tests in the owning
  feature. Feature code may use `platform` and `design-system`; it should not import
  another feature's private implementation.
- Put application-wide, non-visual infrastructure in `platform`. A service used by
  one feature remains in that feature.
- Put only reusable visual primitives in `design-system`. Feature-specific components
  remain with their feature.
- Put application layout in `shell`. Route paths and lazy loaders remain declared in
  `app.routes.ts`.
- Avoid catch-all `components`, `services`, `models`, `helpers`, `utils`, or `common`
  folders.

## Generated API client

`src/web/openapi/v1.json` is the committed backend contract snapshot.
`src/web/ng-openapi-gen.json` generates the client into
`src/web/src/app/platform/api/generated`. Never hand-edit files in that generated
directory.

With the backend running on port 5153:

```bash
cd src/web
npm run generate:api
git diff -- openapi/v1.json src/app/platform/api/generated
```

Review both generated-path diffs. Commit them only when the backend contract
intentionally changed and the frontend build and tests pass; key ordering alone is
not a contract change.

## Tests and path-sensitive configuration

- `tests/backend/TaskFlow.UnitTests` contains fast, Docker-free logic tests.
- `tests/backend/TaskFlow.IntegrationTests` contains PostgreSQL Testcontainers,
  migration, API, and smoke tests.
- Angular unit tests stay beside their source as `*.spec.ts`.
- Browser journeys stay in `src/web/e2e`; evidence stays under
  `specs/002-taskflow-web/evidence`.

When moving files, update `TaskFlow.sln`, project references, `.github/workflows/ci.yml`,
Angular route loaders and imports, `ng-openapi-gen.json`, lint/format exclusions, and
documentation paths together. Verify the affected slice before deleting its old
directory.
