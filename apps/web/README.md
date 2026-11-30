# Caffeinawa web

Next.js App Router storefront and admin interface. Follow the
[root setup](../../README.md) first. Run commands from the repository root.

## Environment

Copy `.env.example` to `apps/web/.env.local` on first setup.

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | API base URL including `/api`; defaults to `http://localhost:3001/api`. Embedded at build time and public. |
| `STATIC_EXPORT` | Set to `true` for Cloudflare Pages; leave false for development. |

Keep credentials on the API, never in public web variables.

## Commands

```sh
pnpm --filter web dev
pnpm --filter web test
pnpm --filter web lint
pnpm --filter web typecheck
STATIC_EXPORT=true pnpm --filter web build
```

For menu browser regressions, build the static storefront first, then:

```sh
pnpm --filter web exec playwright install chromium
pnpm --filter web test:browser
```

Browser checks use Chromium and Python 3 to serve the export locally. All API
responses use synthetic fixtures; these tests do not access application databases.

Cloudflare Pages builds from `main` and publishes `apps/web/out`. Set the deployed
API URL at build time. Static export uses trailing slashes and unoptimized images;
server routes and server API fetching during builds are unsupported.

## Behavior

Menu cards open a drink customizer with size, temperature, eligible add-ons and
quantity. It appears as a centered dialog on desktop and a bottom sheet on mobile.

The navbar cart and menu shortcut share a drink quantity count. Social icons appear
only for configured profiles. Home Facebook posts are selected manually in Site
details; public post or reel permalinks are required. Their SDK loads after the page, and
direct post links remain available when Facebook is blocked. Menu starts with
browsing controls instead of another hero. Admin Payment checks records manual reviews without
changing payment or refund status.

The sun/moon switch follows the system theme until a manual choice is saved.
Store availability and payment methods come from the API. Payment return URLs do
not prove payment; authenticated order status is authoritative.

Unknown checkout outcomes retain their recovery request in IndexedDB. Check order
history before ordering again after clearing storage or switching devices.
Admin photo limits and payment recovery are covered in the [API README](../api/README.md).
