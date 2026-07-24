# src/web — reserved

This directory is reserved for a future small web client (spec FR-031).

No UI code is part of feature `001-taskflow-backend`. The backend under
`src/backend` is fully usable and demonstrable without any frontend: see the
repository README for how to run it and explore the API via Swagger UI.

When a frontend is added here it will consume the versioned API contract
(`/api/v1`, documented at `/openapi/v1.json`) and the CORS allowlist configured
via `Cors:AllowedOrigins`.
