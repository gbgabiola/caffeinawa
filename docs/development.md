# Development

## Setup

Use the Node.js version in `.nvmrc`; `package.json` accepts any Node.js 24
release. You also need pnpm (the version in `packageManager`, which Corepack
provides) and PostgreSQL 17. Run every command from the repository root.

```sh
nvm use
pnpm install --frozen-lockfile
cp -i apps/api/.env.example apps/api/.env
cp -i apps/web/.env.example apps/web/.env.local
```

Copy the templates only on first setup. Set `DATABASE_URL`, `JWT_SECRET`, and
`WEB_URL` in `apps/api/.env`, and `NEXT_PUBLIC_API_URL` (including `/api`) in
`apps/web/.env.local`. See [Configuration](configuration.md) for every
variable. Never commit credentials or local environment files.

Confirm `DATABASE_URL` points at your development database, then:

```sh
pnpm --filter @caffeinawa/types build
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
pnpm dev
```

The storefront runs at `http://localhost:3000` and the API at
`http://localhost:3001/api`. To load the menu, run `pnpm --filter api db:seed`,
which upserts the catalog with stable IDs from `apps/api/prisma/catalog.json`.

## Scripts

| Script              | Purpose                                                         |
| ------------------- | --------------------------------------------------------------- |
| `pnpm dev`          | Start the storefront and the API in watch mode                  |
| `pnpm build`        | Build the shared types, the API, and the storefront             |
| `pnpm check`        | Check formatting, lint, type checks, and unit tests, then build |
| `pnpm lint`         | Lint the storefront with ESLint and the API with oxlint         |
| `pnpm format`       | Format the repository with Prettier                             |
| `pnpm format:check` | Check formatting without changing files                         |
| `pnpm typecheck`    | Type-check every workspace                                      |
| `pnpm test`         | Run the Vitest unit and component tests                         |
| `pnpm test:browser` | Run the Playwright tests against the static storefront          |
| `pnpm test:e2e`     | Run the API end-to-end tests against an isolated database       |
| `pnpm clean`        | Remove the shared types build output                            |

Run a script in one workspace with `pnpm --filter web <script>` or
`pnpm --filter api <script>`. The API also has `test:watch`, `test:cov`, `db:seed`, `db:reset:local`, and `webhook:verify`.

## Testing

CI runs the checks below on every pull request; see
[Releasing](releasing.md#continuous-integration). Tests use synthetic data and
never start real payments.

- **Unit and component tests** use Vitest: `*.test.ts(x)` files in the
  storefront run in jsdom with Testing Library, and `*.spec.ts` files in the
  API test services and controllers with mocked dependencies.
- **Browser tests** (`apps/web/e2e/`) run in Chromium at desktop and mobile
  sizes in light and dark themes, with synthetic API responses. They need
  Python 3 and the static build, and never touch an application database:

  ```sh
  pnpm --filter web exec playwright install chromium
  STATIC_EXPORT=true pnpm --filter web build
  pnpm test:browser
  ```

- **API end-to-end tests** (`apps/api/test/`) use Supertest against a separate
  PostgreSQL database. Export `TEST_DATABASE_URL` without printing it, then
  pass it as `DATABASE_URL` for the command only:

  ```sh
  DATABASE_URL="$TEST_DATABASE_URL" pnpm --filter api exec prisma migrate deploy
  DATABASE_URL="$TEST_DATABASE_URL" pnpm test:e2e
  ```

  The tests run one file at a time and refuse to start unless both URLs are
  identical and the database name contains `test`. Never replace the normal
  `DATABASE_URL` or run them against production.

## Formatting and linting

Prettier formats the whole repository with single quotes; CI runs
`pnpm format:check`. `.prettierignore` skips the lockfile and the files
release-please writes, and Prettier also skips everything in `.gitignore`. The
storefront is linted with ESLint and the Next.js rules, and the API with
oxlint.

## Configuration files

| File                             | Purpose                                                           |
| -------------------------------- | ----------------------------------------------------------------- |
| `.nvmrc`                         | Node.js version for local work, CI, and Cloudflare Pages          |
| `package.json`                   | Project version, Node.js range, pnpm version, and root scripts    |
| `.prettierrc.json`               | Formatting rules                                                  |
| `.prettierignore`                | Files Prettier leaves alone                                       |
| `pnpm-workspace.yaml`            | Workspace packages, allowed build scripts, and security overrides |
| `turbo.json`                     | Task order and caching across workspaces                          |
| `render.yaml`                    | Render service for the API                                        |
| `apps/web/next.config.ts`        | Static export and trailing slashes                                |
| `apps/web/tsconfig.json`         | Strict TypeScript settings and the `@/` alias                     |
| `apps/web/eslint.config.mjs`     | Storefront lint rules                                             |
| `apps/web/postcss.config.mjs`    | Tailwind CSS through PostCSS                                      |
| `apps/web/vitest.config.mts`     | Storefront unit tests, jsdom, and timeouts                        |
| `apps/web/playwright.config.ts`  | Browser projects and the static test server                       |
| `apps/api/nest-cli.json`         | Nest build source and output cleanup                              |
| `apps/api/tsconfig.json`         | Strict TypeScript settings for the API                            |
| `apps/api/tsconfig.build.json`   | Production build, without tests                                   |
| `apps/api/tsconfig.scripts.json` | Type checks for Prisma and maintenance scripts                    |
| `apps/api/prisma.config.ts`      | Prisma schema, migrations, and database URL                       |
| `apps/api/oxlint.json`           | API lint rules                                                    |
| `apps/api/vitest.config.ts`      | API unit tests                                                    |
| `apps/api/vitest.config.e2e.ts`  | API end-to-end tests and the database guard                       |
| `packages/types/tsconfig.json`   | Shared types build                                                |
| `release-please-config.json`     | How release-please versions and tags releases                     |
| `.release-please-manifest.json`  | The current released version, updated by release-please           |
| `.github/dependabot.yml`         | Monthly npm and GitHub Actions update pull requests               |
| `.github/workflows/`             | CI, pull request title, and release workflows                     |
