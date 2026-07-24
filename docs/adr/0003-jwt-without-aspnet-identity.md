# ADR 0003 — JWT auth without ASP.NET Core Identity; roles read per request

**Status**: Accepted (2026-07-23)

## Context

The spec needs registration, login, expiring tokens, and two roles — nothing
more. ASP.NET Core Identity brings schema, claims plumbing, 2FA, lockout,
and external-login surface the spec excludes. Separately, the spec requires
role changes to take effect on the user's *next action* (US2-S3), which
claim-embedded roles cannot honor within a token's lifetime.

## Decision

- Own `users` table; hashing via the framework `PasswordHasher<User>`
  (PBKDF2) — no DIY crypto.
- HS256 JWTs issued by `JwtTokenService` (60-minute default, configurable);
  validated by the standard JwtBearer middleware. The signing key comes only
  from user-secrets/environment and startup fails fast if it is missing or
  under 32 bytes.
- **The token carries identity only.** The `role` claim is informational;
  every authorization decision loads role and membership from the database
  via `ProjectAccessGuard`, so promotions/demotions apply immediately.
- No refresh tokens: a demo instance doesn't need session continuity, and
  the omission is documented rather than half-implemented.

## Consequences

- One cheap indexed lookup per request buys immediate role effect and a
  simple mental model ("the database is the authority").
- Login/registration code is small enough to read in one sitting — an
  interview asset.
- Revisit triggers: public hosting (add throttling per the spec's out-of-
  scope note), or a real client needing silent re-auth (add refresh tokens).
