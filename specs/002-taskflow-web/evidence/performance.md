# Performance evidence (SC-001 / SC-003 / SC-009)

Measured 2026-07-25T01:57:21.649Z on the seeded dataset (~240 tasks), dev server, desktop viewport.

| Interaction | Measured | Spec ceiling |
|---|---|---|
| Sign-in → projects visible | 98 ms | 2000 ms (SC-001) |
| Open project → board cards visible | 98 ms | 2000 ms (SC-001) |
| Search term → filtered board (incl. 300 ms debounce) | 801 ms | 1300 ms (SC-003 + debounce) |
| Full reload → restored signed-in view | 101 ms | 2000 ms (SC-009) |

Produced by `e2e/perf.spec.ts` against the real API + PostgreSQL.