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
WebSocket driver. Twelve unit/security checks pass. A built frontend passes eight
deep-link scenarios plus theme, keyboard, persistence and mobile layout checks.
The current hash-wasm Argon2 implementation is unavailable in local workerd;
retain Node authentication and Node/Sharp photo processing. This is evidence about
this implementation, not a claim that every Workers authentication option fails.

**No-go for production replacement pending hosted verification.** The separate
Neon `caffeinawa_feasibility_test` database passes the same 23 integration cases.
A restricted login is used for the experiment; normal local databases are unchanged.
The HTTP runner also passes 11 checks through local workerd against remote Neon
(31 requests); this is not deployed edge performance evidence.
Workers Free has been confirmed. Deployment and analytics access are still pending;
no hosted Worker CPU, latency or database wake-up result is claimed.

## Hosted checks

`build:hosted` bundles the isolated `hosted.ts` entry. Its payment provider is
synthetic, returns only `checkout.example.test` URLs and never contacts PayMongo.
The regular entry continues to disable new provider creation by default.

Store synthetic secrets and identical test-only URLs in ignored `.env.hosted`
with owner-only permissions. Set `WORKER_URL` to the restricted feasibility Worker,
then run `pnpm --filter api-worker test:hosted`. This sends signed synthetic events,
checks concurrency/recovery and removes only its owned fixtures while restoring
settings. Results stay in ignored `.hosted-results.json`.

Use an account-scoped Cloudflare token with Workers Scripts Edit and Account
Analytics Read, stored outside the repository. Keep the existing Pages token
separate. Provider analytics, not client request duration, must establish CPU usage.
Do not point the experiment at production or weaken password/image validation.
