# Worker feasibility experiment

Isolated Hono/Drizzle experiment. Not a production replacement. All endpoints
require `x-lab-access`; customer/admin routes also require the existing HS256 bearer
claims. New provider checkout is disabled. No production bindings or routes.

Use `.env.example` for local configuration. Database operations require identical
`DATABASE_URL` and `TEST_DATABASE_URL` values and a database name containing `test`.
Prisma in `apps/api` remains the sole migration owner. Never run Drizzle schema push.

From the root: `pnpm --filter api-worker typecheck`, `test`, `lint`, `build`.
Run database checks with `DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter api-worker test:db`.
The loopback WebSocket bridge in the suite is test-only; hosted tests must use
Neon's real endpoint. The suite restores settings and removes its owned fixtures.

Build the existing API before `pnpm --filter api-worker test:runtime`. It verifies
synthetic Argon2 parameters in local workerd and runs the actual Node/Sharp photo
service with mocked Cloudinary. It never uses customer hashes or real payments.

## Feasibility result

Local schema mapping and 23 commerce integration scenarios pass over the Neon
WebSocket driver. Ten unit/security checks pass. A built frontend passes eight
deep-link scenarios plus theme, keyboard, persistence and mobile layout checks.
The current hash-wasm Argon2 implementation is unavailable in local workerd;
retain Node authentication and Node/Sharp photo processing. This is evidence about
this implementation, not a claim that every Workers authentication option fails.

**No-go for production replacement pending hosted verification.** The configured
test database is local. A synthetic-only Neon test database, confirmed Workers
Free plan, restricted deployment, hosted CPU/latency and database wake-up evidence
are still required. The current token cannot read account subscriptions. Local
wall-clock timings are not Cloudflare CPU measurements. No hosted pass is claimed.
Do not point this experiment at the production database or enable provider creation.
