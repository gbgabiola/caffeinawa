# Caffeinawa

[![README views](https://hits.sh/github.com/gbgabiola/caffeinawa.svg?label=README%20views&color=a4521c)](https://hits.sh/github.com/gbgabiola/caffeinawa/)

Coffee ordering with customer accounts, configurable drinks, cash or PayMongo
payments, and admin tools for the catalog, orders and site details.

[Visit Caffeinawa](https://caffeinawa.pages.dev/)

## Setup

Requires Node.js 24, pnpm 12.4.1 and PostgreSQL 17. From the repository root:

```sh
pnpm install --frozen-lockfile
cp -i apps/api/.env.example apps/api/.env
cp -i apps/web/.env.example apps/web/.env.local
```

Copy templates only on first setup. Set `DATABASE_URL`, `JWT_SECRET` and `WEB_URL`
in `apps/api/.env`, and `NEXT_PUBLIC_API_URL` (including `/api`) in
`apps/web/.env.local`. Never commit credentials or local environment files.

```sh
pnpm --filter @caffeinawa/types build
pnpm --filter api exec prisma generate
pnpm --filter api exec prisma migrate deploy
pnpm dev
```

Confirm the target development database before applying migrations.
Web: `http://localhost:3000`. API: `http://localhost:3001/api`.

## Workspace

- [Web](apps/web/README.md): Next.js/React storefront and admin interface.
- [API](apps/api/README.md): NestJS, Prisma/PostgreSQL and integration configuration.
- `packages/types`: shared API types and runtime constants.

## Checks and releases

```sh
pnpm version:check
pnpm lint
pnpm test
pnpm build
pnpm typecheck
STATIC_EXPORT=true pnpm --filter web build
```

See the application READMEs for browser and isolated database tests.
Use Conventional Commits and PR titles. Merge with history preserved.
Annotated `v*` tags publish GitHub Releases after CI passes; their message supplies
the title and notes. All workspace versions must match.

## Hosting

Cloudflare Pages hosts the static web application; Render hosts the API with Neon
PostgreSQL. Cloudinary stores photos. Use existing free plans.

## License

[MIT](LICENSE).
