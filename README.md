# Caffeinawa

[![Repo Views](https://hits.sh/github.com/gbgabiola/caffeinawa.svg?label=Repo%20Views&color=a4521c)](https://hits.sh/github.com/gbgabiola/caffeinawa/)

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

## Checks

```sh
pnpm version:check
pnpm lint
pnpm test
pnpm build
pnpm typecheck
STATIC_EXPORT=true pnpm --filter web build
```

See the application READMEs for browser and isolated database tests.

## Versioning

Releases follow [Semantic Versioning](https://semver.org) and are tagged
`vX.Y.Z`. Pull requests are squash-merged, so each title becomes one commit on
`main` and must follow [Conventional Commits](https://www.conventionalcommits.org),
for example `fix(checkout): keep the cart revision on retry`. A check rejects
other titles.

After each merge, [release-please](https://github.com/googleapis/release-please)
updates a release pull request with the next version and `CHANGELOG.md` entries:
`fix` and `perf` bump the patch version, `feat` the minor version, and a `!`
after the type or a `BREAKING CHANGE:` footer the major version. Other types
don't start a release on their own and are left out of the changelog. Merge the
release pull request to tag the release and publish it on GitHub. It sets the
same version in every workspace `package.json`. Pull requests opened by the
workflow don't trigger the checks; they change only the version files.

## Hosting

Cloudflare Pages hosts the static web application; Render hosts the API with Neon
PostgreSQL. Cloudinary stores photos. Use existing free plans.

## License

[MIT](LICENSE).
