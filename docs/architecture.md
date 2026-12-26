# Architecture

Caffeinawa is a pnpm and Turborepo monorepo with a static Next.js storefront, a
NestJS API, and shared TypeScript types. The storefront runs entirely in the
browser and calls the API; the API owns every business rule and the database.

## Directory layout

| Path                       | Contents                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------- |
| `apps/web/`                | Next.js App Router storefront and admin interface                                  |
| `apps/web/src/app/`        | Routes and their tests                                                             |
| `apps/web/src/components/` | UI grouped by area: `admin`, `auth`, `checkout`, `coffee`, `layout`, `theme`, `ui` |
| `apps/web/src/features/`   | Feature modules: payment reconciliation, site details, store                       |
| `apps/web/src/lib/`        | API clients, checkout recovery, and shared helpers                                 |
| `apps/web/e2e/`            | Playwright browser tests                                                           |
| `apps/api/`                | NestJS API                                                                         |
| `apps/api/src/`            | One module per domain, listed below                                                |
| `apps/api/prisma/`         | Schema, migrations, catalog data, and the seed script                              |
| `apps/api/scripts/`        | Local database reset and PayMongo webhook verification                             |
| `apps/api/test/`           | End-to-end tests against an isolated database                                      |
| `packages/types/`          | Shared API types and runtime constants such as cart limits                         |
| `docs/`                    | This documentation                                                                 |

Both applications import `@caffeinawa/types`, so request and response shapes
stay in step. Build it before running either application.

## Web

The storefront is a static export: `STATIC_EXPORT=true` sets Next.js to
`output: 'export'` with trailing slashes, and every page fetches its data from
the API in the browser. Server routes, server-side API fetching during builds,
and Next.js image optimization are not available.

| Route                                              | Purpose                                                                      |
| -------------------------------------------------- | ---------------------------------------------------------------------------- |
| `/`                                                | Home, with editable site details and Facebook posts                          |
| `/menu`                                            | Menu with drink sizes, temperatures, and add-ons                             |
| `/cart`, `/checkout`                               | Cart review and checkout                                                     |
| `/checkout/success`, `/checkout/cancelled`         | PayMongo return pages                                                        |
| `/orders`                                          | Customer order history, loaded a page at a time                              |
| `/login`, `/register`, `/verify-email`, `/account` | Accounts and email verification                                              |
| `/forgot-password`, `/reset-password`              | Choosing a new password from an emailed link                                 |
| `/admin/...`                                       | Dashboard, drinks, orders, payments, reconciliation, customers, and settings |

Admin pages share one TanStack Query client; saving in one list refreshes the
related orders, payments, and customers. The theme follows the system setting
and remembers a manual choice.

## API

Routes use the `/api` prefix. Each folder in `apps/api/src/` is a Nest module:

| Module     | Responsibility                                                                |
| ---------- | ----------------------------------------------------------------------------- |
| `auth`     | Accounts, JWT sessions, rate limits, Turnstile, email checks, password resets |
| `coffee`   | Drinks, their options, and admin photo uploads to Cloudinary                  |
| `menu`     | The public menu                                                               |
| `cart`     | Customer carts with quantity limits and serialized changes                    |
| `order`    | Checkout, order status, and customer and admin order lists                    |
| `payment`  | Cash and GCash payments, PayMongo checkout, webhooks, and reconciliation      |
| `alert`    | Emails to the store about new orders and GCash payments to check              |
| `customer` | Customer profiles and admin customer management                               |
| `store`    | Whether ordering is open, the payment methods offered, and the GCash account  |
| `site`     | Editable homepage and contact details                                         |
| `health`   | Liveness and readiness checks                                                 |
| `database` | The Prisma client                                                             |
| `config`   | Environment validation at startup                                             |

The database is PostgreSQL through Prisma. The main models are `Coffee`,
`Customer`, `Cart`, `Order`, `Payment`, `CheckoutRequest`,
`PayMongoCheckoutAttempt`, `PaymentReconciliationIssue`, `StoreSettings`,
`GcashSettings`, `SiteSettings`, `EmailVerification`, and `PasswordReset`.

## Checkout and payments

The API is authoritative for ordering availability, payment methods, and order
status; a payment return URL does not prove payment.

- Checkout uses an owner-bound `idempotencyKey` and the reviewed
  `cartRevision`. Unknown outcomes are recovered by repeating the same request;
  never generate a new key to retry, or prune checkout keys apart from orders.
- The storefront keeps a recovery request in IndexedDB when a checkout outcome
  is unknown. After clearing storage or switching devices, check order history
  before ordering again.
- PayMongo calls happen outside database transactions. An ambiguous session
  creation needs provider review and never triggers another attempt.
- Signed webhooks at `/api/webhooks/paymongo` validate the mode, amount, and
  currency before settling idempotently.
- Marking a cash payment as paid also confirms its pending order. Cancelling a
  paid order does not refund it automatically.

### GCash payments

GCash orders are paid by a direct transfer that the store checks by hand; the
API never contacts GCash. Every order is for pickup, and GCash orders need a
Philippine mobile number.

1. Checkout creates a pending order. The customer sees the account and sends
   the reference number from their receipt.
2. An admin finds the transfer in the GCash app and confirms it, which also
   confirms the order, or marks it not found so another number can be sent.

- A reference number works for one order only and cannot change while it is
  being checked. Reviews name the number they checked, so an outdated page
  cannot approve a newer one.
- Orders without a reference number are cancelled after 30 minutes. This runs
  when orders or payments are read, because the free API sleeps when idle. An
  order with a sent or rejected number is never cancelled automatically.
- The account name, number, and QR code are set on the admin dashboard and
  stored in the database, not in Cloudinary. Only the customer of an unpaid
  GCash order and admins can read them; `/api/store/ordering` reveals only
  that GCash is offered.

### Store alerts

The API emails `ORDER_ALERT_EMAIL` when an order is placed and when a customer
sends a GCash reference number. Alerts are sent in the background after the
change is saved, so a failed email never affects an order; failures are logged
and not retried, and the admin remains the full record. They leave out the
customer's name, phone number, and note.

At most 200 alerts are sent in 24 hours, so a flood of orders cannot use up
Brevo's free daily emails and block account emails. The count is kept in memory
and resets when the API restarts.

## Accounts

Authentication rate limits are kept in memory and reset when the API restarts.
Turnstile accepts only the `WEB_URL` hostname and the matching login,
register, and password reset actions; the storefront reads its public widget
settings from `/api/auth/security`.

Emails are saved and matched in lowercase, so capitals never create a second
account or block a sign-in. The API converts them on input, and a check on
`Customer.email` rejects anything else.

Email verification links expire in 30 minutes and are confirmed explicitly.
Resends are limited to one a minute and five an hour per account. A new address
replaces the old one only after password confirmation and verification.
Failed deliveries are not retried automatically.

Password reset links follow the same expiry and limits, work once, and need
Brevo configured; `passwordResetAvailable` in `/api/auth/security` controls
whether the storefront offers them. The request answers the same way for every
address and sends the email in the background, so neither the response nor its
timing reveals who has an account. A reset verifies the address, cancels a
pending email change, and rejects sessions issued before it. Without
`EMAIL_VERIFICATION_ENABLED`, sessions are not checked against the account, so
older ones last until they expire, within 15 minutes.

## Drink photos

Admin uploads accept non-animated JPEG, PNG, or WebP files up to 3 MB and
8 megapixels. The API re-encodes them to WebP, stores them in Cloudinary, and
keeps the reference in the database; external image URLs also work. Uploading
follows saving the drink, so a failed upload keeps the saved drink and its
current photo. Cloudinary assets are never deleted automatically.
