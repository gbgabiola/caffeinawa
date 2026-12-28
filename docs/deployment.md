# Deployment

Every service runs on an existing free plan; keep it that way.

| Part         | Host             | URL                          | Configuration                  |
| ------------ | ---------------- | ---------------------------- | ------------------------------ |
| Storefront   | Cloudflare Pages | https://caffeinawa.pages.dev | Cloudflare dashboard           |
| API          | Render           | The Render service URL       | `render.yaml`                  |
| Database     | Neon PostgreSQL  | —                            | `DATABASE_URL` on Render       |
| Drink photos | Cloudinary       | —                            | Cloudinary variables on Render |
| Email        | Brevo            | —                            | Brevo variables on Render      |

An admin opens or closes ordering and turns GCash on or off from the dashboard.
Releases and deploys keep those choices; never change them as part of one
without the owner's approval.

## Storefront on Cloudflare Pages

Cloudflare Pages builds every push to `main`, with `STATIC_EXPORT=true` and the
deployed API URL in `NEXT_PUBLIC_API_URL`, and publishes `apps/web/out`. Pull
requests get a preview deployment. Set the API URL before building; it is
compiled into the storefront. Cloudflare uses the Node.js version in `.nvmrc`
unless the project sets `NODE_VERSION`.

Previews of shared links use the live address set as `metadataBase` in
`apps/web/src/app/layout.tsx`; update it if the domain changes.

## API on Render

The `caffeinawa-api` service in `render.yaml` uses the free plan. Render deploys
a `main` commit by itself once all of its GitHub checks pass, if it changes the
API, the shared types, or the installed packages. The build generates the Prisma
client, builds the shared types, and compiles the API; startup applies committed
migrations with `prisma migrate deploy`.

- Store secrets in Render and keep existing values when redeploying.
- After a deploy, confirm the deployed commit and check
  `/api/health/ready`. Liveness is `/api/health/live`.
- If any check on the commit fails, or only other files changed, Render does not
  deploy. Use **Manual Deploy** in Render when the API needs that commit.
- The storefront goes live before the API, so keep it working with the previous
  API version.
- Before merging a risky migration, back up the database. To hold a deploy, turn
  off **Auto-Deploy** in Render first.
- If the service does not sync from `render.yaml`, set the same **Auto-Deploy**
  and **Build Filters** values in its Render settings.
- Keep ordering closed during incompatible rollouts, and verify deployments
  with read-only checks, never production test orders.

## Rolling out email verification and Turnstile

1. Deploy with `EMAIL_VERIFICATION_ENABLED=false` and the Brevo sender
   configured.
2. From Account, verify the admin email and confirm delivery. Existing
   accounts are never marked verified automatically.
3. Enable `EMAIL_VERIFICATION_ENABLED`.

Enable Turnstile only after the API and the storefront are deployed with
matching configuration.

## Order alerts

Set `ORDER_ALERT_EMAIL` on Render to the address that should hear about new
orders and GCash payments to check. It needs the Brevo variables, and the API
does not start if the address is invalid. Remove it to turn alerts off.

## Database

Preserve the applied migration history. Never apply the baseline over an older
history, or reset production, without a separately reviewed operation and a
verified backup.

- Restore a backup together with its matching migration history and
  application revision, and verify the restore in an isolated database first.
- Keep backups encrypted and stored apart from the database, and the
  encryption keys apart from both.
- `pnpm --filter api db:seed` upserts the catalog from
  `apps/api/prisma/catalog.json`, which also records photo sources and
  Cloudinary references.

## Drink photos

Render does not keep uploaded files, so photos live in Cloudinary. Review
uncertain uploads and replaced assets in Cloudinary before retrying or deleting
them.

## Payments

GCash is off until an admin adds the account under **GCash payments** on the
dashboard and turns it on. Deploy the API before opening ordering, since the
checkout page sends pickup details that older API versions reject. To switch
accounts, first review every payment under **GCash to check**, then save the
new name, number, and QR code; unpaid orders show the new account immediately.

PayMongo checkout is off in production. Use synthetic data and the PayMongo
simulator for payment checks, never real transfers. Webhooks arrive at
`/api/webhooks/paymongo`. `pnpm --filter api webhook:verify` checks signed
webhook handling end to end in PayMongo test mode: `--self-test` signs events
locally, and without it a temporary cloudflared tunnel receives PayMongo test
deliveries. It runs only against a local database whose name contains `test`,
with `DATABASE_URL` equal to `TEST_DATABASE_URL`.
