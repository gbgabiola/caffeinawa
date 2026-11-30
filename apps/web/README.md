# Caffeinawa web

Next.js App Router storefront and admin interface. Follow the
[root setup](../../README.md); run commands from the repository root.

## Environment

Use `apps/web/.env.local` locally. Both settings are build-time configuration.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Public API base URL including `/api`; defaults to `http://localhost:3001/api`. |
| `STATIC_EXPORT` | Set to `true` for Cloudflare Pages. |

Never put secrets in public web variables.

## Commands

```sh
pnpm --filter web dev
pnpm --filter web test
pnpm --filter web lint
pnpm --filter web typecheck
STATIC_EXPORT=true pnpm --filter web build
pnpm --filter web exec playwright install chromium
pnpm --filter web test:browser
```

Browser tests require Chromium, Python 3 and the static build. They use synthetic
API responses and do not access application databases.

## Deployment

Cloudflare Pages builds `main` and publishes `apps/web/out`. Configure the deployed
API URL before building. Static export uses trailing slashes and unoptimized images;
server routes and server API fetching during builds are unsupported.

## Payment recovery

The API is authoritative for ordering availability, payment methods and order status.
A payment return URL does not prove payment. Unknown checkout outcomes retain a
recovery request in IndexedDB. After clearing storage or switching devices, check
order history before ordering again.
