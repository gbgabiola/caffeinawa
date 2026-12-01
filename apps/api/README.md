# Caffeinawa API

NestJS API with Prisma/PostgreSQL. Follow the [root setup](../../README.md) first.
Run commands from the repository root. Routes use the `/api` prefix.

## Environment

Copy `.env.example` to `apps/api/.env` on first setup. Keep values private.

| Variable | Required / default |
| --- | --- |
| `DATABASE_URL` | Required PostgreSQL connection URL for the normal application database. |
| `JWT_SECRET` | Required strong, private signing secret. |
| `WEB_URL` | Required storefront HTTP(S) origin, without a path, credentials, query or fragment. |
| `PORT` | Optional; `3001`. |
| `AUTH_CLIENT_IP_SOURCE` | Optional; `socket` locally. Use `render-cloudflare` only on the configured Render web service. |
| `TURNSTILE_ENABLED` | Optional; `false`. Enable after configuring the widget. |
| `TURNSTILE_SITE_KEY` | Public widget key; required when Turnstile is enabled. |
| `TURNSTILE_SECRET_KEY` | Private verification key; required when Turnstile is enabled. |
| `EMAIL_VERIFICATION_ENABLED` | Optional; `false` during rollout. When enabled, all accounts require verification. |
| `BREVO_API_KEY` | Private standard API key with transactional-email sending access. |
| `EMAIL_FROM_NAME` | Verified sender display name, such as `Caffeinawa`. |
| `EMAIL_FROM_ADDRESS` | Verified Brevo sender email. Required with the other email settings. |
| `TEST_DATABASE_URL` | Required only for database tests; separate database with `test` in its name. |
| `PAYMONGO_ENABLED` | Optional; `false` for cash-only new checkout. |
| `PAYMONGO_MODE` | `test` or `live`; required when PayMongo is enabled. |
| `PAYMONGO_SECRET_KEY` | Required when PayMongo is enabled; match the selected mode. |
| `PAYMONGO_WEBHOOK_SECRET` | Required when PayMongo is enabled and for receiving signed webhook events. |
| `PAYMONGO_API_URL` | Optional; `https://api.paymongo.com`. Normally leave unchanged. |
| `COFFEE_IMAGE_UPLOAD_ENABLED` | Optional; `false`. |
| `CLOUDINARY_CLOUD_NAME` | Required when photo uploads are enabled; cloud name, not API key name. |
| `CLOUDINARY_API_KEY` | Required when photo uploads are enabled. |
| `CLOUDINARY_API_SECRET` | Required when photo uploads are enabled; API-only secret. |

Startup validates configuration. Keep webhook credentials available for outstanding
payments even when new PayMongo checkout is disabled. Do not broadly trust proxy
headers. Turnstile accepts only the `WEB_URL` hostname and matching login/register
actions. The web application reads its public widget configuration from `/api/auth/security`.
Authentication rate limits are in memory and reset on restart.

## Commands

```sh
pnpm --filter api dev
pnpm --filter api test
pnpm --filter api lint
pnpm --filter api typecheck
pnpm --filter api build
```

## Tests

Export `TEST_DATABASE_URL` securely for an isolated PostgreSQL database, then:

```sh
DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter api exec prisma migrate deploy
DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter api test:e2e
```

The test runner requires exact URL equality and a database name containing `test`.
Never permanently replace the normal `DATABASE_URL` or run these against production.

## Payments and recovery

Checkout uses an owner-bound `idempotencyKey` and reviewed `cartRevision`.
Recover unknown outcomes with the same request; never generate a new key to retry
or prune checkout keys independently of orders.

PayMongo calls happen outside database transactions. Ambiguous session creation
requires provider review; it must not trigger another creation attempt. Signed
webhooks at `/api/webhooks/paymongo` validate mode, amount and currency before
idempotent settlement. Paid cancellation does not automatically refund.
Use synthetic data and the provider simulator for payment checks, never real transfers.

## Email verification rollout

Deploy with `EMAIL_VERIFICATION_ENABLED=false` and the Brevo sender configured.
From Account, verify the existing admin email and confirm delivery before enabling
enforcement. No existing account is automatically marked verified. Enable Turnstile
only after the API and frontend are deployed with their matching configuration.

Links expire in 30 minutes and are confirmed explicitly. Resends are limited to one
per minute and five per hour per account. A new address replaces the old one only
after password confirmation and email verification. Delivery failures are not retried
automatically; check the inbox before requesting another link.

## Coffee photos

Admin uploads accept non-animated JPEG, PNG or WebP up to 3 MB and 8 megapixels.
The API re-encodes to WebP, stores photos in Cloudinary and references them in Neon.
External image URLs are also supported. Render does not store uploaded files.

Photo upload follows saving coffee details. Failed uploads retain the saved coffee
and current photo. Review uncertain uploads and superseded assets in Cloudinary
before retrying or deleting; provider assets are not deleted automatically.

## Deployment

Use the existing free Render service and `render.yaml`. Its build generates Prisma,
builds shared types and compiles the API; startup applies committed migrations.
Store secrets in Render, preserve existing values and verify the deployed commit
and `/api/health/ready`. Liveness is `/api/health/live`.

Keep ordering closed during incompatible rollouts. Verify deployments with read-only
checks, without production test orders.

## Catalog and database

`pnpm --filter api db:seed` upserts the catalog with stable IDs from
`prisma/catalog.json`, which also records photo sources and Cloudinary references.

Preserve applied migration history. Never apply the baseline over an older history
or reset production without a separately reviewed operation and verified backup.
Restore backups with their matching migration history and application revision.
Keep encrypted backups independently of the database and encryption keys separately.
Verify restores in an isolated database.
