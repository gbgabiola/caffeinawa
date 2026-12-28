# Configuration

Each application reads its own environment file, copied from the committed
template on first setup. Keep the values private, and set production values in
the hosting dashboards rather than in files.

| Application | Local file            | Template                | Production                 |
| ----------- | --------------------- | ----------------------- | -------------------------- |
| API         | `apps/api/.env`       | `apps/api/.env.example` | Render environment         |
| Storefront  | `apps/web/.env.local` | `apps/web/.env.example` | Cloudflare Pages variables |

## API

The API validates its configuration at startup and refuses to start when a
required value is missing or invalid.

| Variable                      | Required / default                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------ |
| `DATABASE_URL`                | Required PostgreSQL connection URL for the normal application database.              |
| `JWT_SECRET`                  | Required strong, private signing secret.                                             |
| `WEB_URL`                     | Required storefront HTTP(S) origin, without a path, credentials, query, or fragment. |
| `PORT`                        | Optional; `3001`.                                                                    |
| `AUTH_CLIENT_IP_SOURCE`       | Optional; `socket` locally. Use `render-cloudflare` only on the Render service.      |
| `TURNSTILE_ENABLED`           | Optional; `false`. Enable after configuring the widget.                              |
| `TURNSTILE_SITE_KEY`          | Public widget key; required when Turnstile is enabled.                               |
| `TURNSTILE_SECRET_KEY`        | Private verification key; required when Turnstile is enabled.                        |
| `EMAIL_VERIFICATION_ENABLED`  | Optional; `false` during rollout. When enabled, every account requires verification. |
| `BREVO_API_KEY`               | Private standard API key with transactional email access.                            |
| `EMAIL_FROM_NAME`             | Verified sender display name, such as `Caffeinawa`.                                  |
| `EMAIL_FROM_ADDRESS`          | Verified Brevo sender email. Required with the other email settings.                 |
| `ORDER_ALERT_EMAIL`           | Optional; the address emailed about orders and GCash payments. Needs Brevo.          |
| `TEST_DATABASE_URL`           | Required only for database tests; a separate database with `test` in its name.       |
| `PAYMONGO_ENABLED`            | Optional; `false`. Cash, and GCash when an admin offers it, work without it.         |
| `PAYMONGO_MODE`               | `test` or `live`; required when PayMongo is enabled.                                 |
| `PAYMONGO_SECRET_KEY`         | Required when PayMongo is enabled; must match the mode.                              |
| `PAYMONGO_WEBHOOK_SECRET`     | Required when PayMongo is enabled and to receive signed webhook events.              |
| `PAYMONGO_API_URL`            | Optional; `https://api.paymongo.com`. Normally leave unchanged.                      |
| `COFFEE_IMAGE_UPLOAD_ENABLED` | Optional; `false`.                                                                   |
| `CLOUDINARY_CLOUD_NAME`       | Required when photo uploads are enabled; the cloud name, not the API key name.       |
| `CLOUDINARY_API_KEY`          | Required when photo uploads are enabled.                                             |
| `CLOUDINARY_API_SECRET`       | Required when photo uploads are enabled; an API-only secret.                         |

Keep the webhook credentials available while payments are outstanding, even
when new PayMongo checkouts are disabled. Don't trust proxy headers broadly;
`AUTH_CLIENT_IP_SOURCE` decides which client address the rate limits use.

## Storefront

Both settings are read at build time, so rebuild after changing them. Never put
secrets in public variables.

| Variable              | Purpose                                                                         |
| --------------------- | ------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL` | Public API base URL, including `/api`; defaults to `http://localhost:3001/api`. |
| `STATIC_EXPORT`       | Set to `true` for the Cloudflare Pages build; leave `false` locally.            |
