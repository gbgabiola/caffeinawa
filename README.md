# Caffeinawa

[![Caffeinawa validation](https://github.com/gbgabiola/caffeinawa/actions/workflows/ci.yml/badge.svg)](https://github.com/gbgabiola/caffeinawa/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/gbgabiola/caffeinawa?color=a4521c)](https://github.com/gbgabiola/caffeinawa/releases/latest)
[![Repo Views](https://hits.sh/github.com/gbgabiola/caffeinawa.svg?label=Repo%20Views&color=a4521c)](https://hits.sh/github.com/gbgabiola/caffeinawa/)

Coffee ordering with customer accounts, configurable drinks, cash, GCash,
or PayMongo payments, and admin tools for the catalog, orders, and site details.

[Visit Caffeinawa](https://caffeinawa.pages.dev)

A pnpm and Turborepo monorepo: a static Next.js and React storefront on
Cloudflare Pages, a NestJS API with Prisma on Render, and PostgreSQL on Neon,
sharing TypeScript types. Tested with Vitest, Supertest, and Playwright.

## Quick start

Use the Node.js version in `.nvmrc`, pnpm, and PostgreSQL 17. Copy the
environment templates and set the database first; see
[Development](docs/development.md#setup).

```sh
nvm use
pnpm install --frozen-lockfile
pnpm --filter @caffeinawa/types build
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
pnpm dev
```

## Commands

| Command             | Purpose                                                                                    |
| ------------------- | ------------------------------------------------------------------------------------------ |
| `pnpm dev`          | Start the storefront at `http://localhost:3000` and the API at `http://localhost:3001/api` |
| `pnpm build`        | Build the shared types, the API, and the storefront                                        |
| `pnpm check`        | Check formatting, lint, type checks, and unit tests, then build                            |
| `pnpm test:browser` | Run the Playwright browser tests against the static storefront                             |
| `pnpm test:e2e`     | Run the API end-to-end tests against an isolated database                                  |

See [Development](docs/development.md) for every script and test.

## Documentation

- [Architecture](docs/architecture.md): workspaces, routes, API modules, checkout, and payments
- [Development](docs/development.md): setup, scripts, tests, and configuration files
- [Configuration](docs/configuration.md): API and storefront environment variables
- [Deployment](docs/deployment.md): Cloudflare Pages, Render, Neon, rollouts, and backups
- [Releasing](docs/releasing.md): pull requests, CI, Semantic Versioning, and release-please
- [Changelog](CHANGELOG.md), [Contributing](CONTRIBUTING.md), and [Security](SECURITY.md)

## Workflow

Branch from `main`, open a pull request with a
[Conventional Commits](https://www.conventionalcommits.org) title, and use
**Squash and merge** once the checks pass. release-please turns `fix`, `feat`,
and breaking changes into a release pull request; merging it tags `vX.Y.Z` and
publishes the release. See [Releasing](docs/releasing.md).

## License

[MIT](LICENSE).
