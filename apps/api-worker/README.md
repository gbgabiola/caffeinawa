# Worker feasibility experiment

Isolated Hono/Drizzle experiment. Not a production replacement. All endpoints
require `x-lab-access`; customer/admin routes also require the existing HS256 bearer
claims. The regular entry disables new provider checkout; the hosted entry uses
only a synthetic provider. No production bindings or routes.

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

**No-go for this commerce implementation on Workers Free.** The separate Neon
`caffeinawa_feasibility_test` database passes 23 integration cases. The restricted
Worker passes 11 functional checks over 31 deployed requests with zero platform
errors. Client-observed request latency was p50 290 ms and p95 776 ms across this
small mixed-workload sample; these are not production capacity guarantees.

Cloudflare analytics measured CPU p50 5.981 ms and p99 16.795 ms, above the nominal
10 ms Free budget at p99. Infrequent overruns can succeed using platform tolerance;
do not rely on that tolerance for checkout reliability. Keep the existing API and
Node authentication/image processing. Do not weaken safeguards or upgrade a plan
to turn this feasibility result into a pass.

The test database uses a restricted login; local databases and production data are
unchanged. Neon naturally suspended; readiness then took 843 ms cold and 218 ms warm, both
HTTP 200. These two observations are not latency guarantees. No suspension was
forced. The experiment public route is disabled after verification; the deployed
script is retained for review. No production cutover or paid upgrade occurred.

## Hosted checks

`build:hosted` bundles the isolated `hosted.ts` entry. Its payment provider is
synthetic, returns only `checkout.example.test` URLs and never contacts PayMongo.
The regular entry continues to disable new provider creation by default.

Store synthetic secrets and identical test-only URLs in ignored `.env.hosted`
with owner-only permissions. Set `WORKER_URL` to the restricted feasibility Worker,
then run `pnpm --filter api-worker test:hosted`. This sends signed synthetic events,
checks concurrency/recovery and removes only its owned fixtures while restoring
settings. Results stay in ignored `.hosted-results.json`.

Run `pnpm --filter api-worker test:metrics` after hosted checks to read provider
CPU analytics. It verifies microsecond units before conversion, refuses local-run
evidence and exits nonzero when the Free CPU gate fails. Metrics are saved only in
ignored `.hosted-metrics.json`.

Use an account-scoped Cloudflare token with Workers Scripts Edit and Account
Analytics Read, stored outside the repository. Keep the existing Pages token
separate. Provider analytics, not client request duration, must establish CPU usage.
Do not point the experiment at production or weaken password/image validation.
