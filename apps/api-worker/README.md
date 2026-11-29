# Worker feasibility experiment

Isolated Hono/Drizzle experiment. Not a production replacement. All endpoints
require `x-lab-access`; customer/admin routes also require the existing HS256 bearer
claims. New provider checkout is disabled. No production bindings or routes.

Use `.env.example` for local configuration. Database operations require identical
`DATABASE_URL` and `TEST_DATABASE_URL` values and a database name containing `test`.
Prisma in `apps/api` remains the sole migration owner. Never run Drizzle schema push.

From the root: `pnpm --filter api-worker typecheck`, `test`, `lint`, `build`.
Use `pnpm --filter api-worker test:db` only with command-scoped test database values.
Runtime and hosted quota evidence are required before a go decision.
