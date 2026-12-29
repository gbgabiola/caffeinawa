# Releasing

The repository follows [GitHub Flow](https://docs.github.com/en/get-started/using-github/github-flow)
and [Semantic Versioning](https://semver.org). Versions are set by
[release-please](https://github.com/googleapis/release-please) from pull
request titles; nothing is versioned by hand.

## Pull requests

1. Branch from `main` with a short, descriptive name such as
   `fix/cart-revision` or `docs/deployment-guide`.
2. Open a pull request to `main` with a
   [Conventional Commits](https://www.conventionalcommits.org) title, such as
   `fix(checkout): keep the cart revision on retry`. The **Pull request**
   workflow rejects other titles.
3. Review the Cloudflare Pages preview and wait for the required `validate`,
   `api-e2e`, and `title` checks.
4. Merge with **Squash and merge**. The pull request title and description
   become the single commit on `main`, and GitHub deletes the branch.

The `Protect main` ruleset enforces this on the default branch, with no bypass:
changes reach `main` only through a pull request, squash merging is the only
allowed method, history stays linear, the `validate`, `api-e2e`, and `title`
checks must pass, and force pushes and deletion are blocked. Branches don't
need to be up to date with `main` before merging.

## Continuous integration

The **Caffeinawa validation** workflow (`ci.yml`) runs on every pull request and
push to `main` in two jobs:

- `validate` installs dependencies, then runs lint, unit tests, the builds,
  type checks, the static storefront export with a route check, and the
  browser tests.
- `api-e2e` starts PostgreSQL 17, checks that the test database is separate,
  applies the migrations, and runs the API end-to-end tests and the webhook
  self-test.

## Versions

The squash commit title decides the next version:

| Title                                                                         | Release           | Example         |
| ----------------------------------------------------------------------------- | ----------------- | --------------- |
| `fix:` or `perf:`                                                             | Patch             | 0.13.0 → 0.13.1 |
| `feat:`                                                                       | Minor             | 0.13.0 → 0.14.0 |
| `!` after the type, or a `BREAKING CHANGE:` footer                            | Major             | 0.13.0 → 1.0.0  |
| `docs:`, `chore:`, `ci:`, `build:`, `refactor:`, `test:`, `style:`, `revert:` | None on their own | —               |

Use `fix(deps): …` for dependency updates that patch a vulnerability, so they
ship in a release.

## Release flow

1. After each merge to `main`, the **Release** workflow runs release-please.
   When there are releasable changes, it opens or updates a pull request titled
   `chore(main): release X.Y.Z`, which bumps the root `package.json` and
   `.release-please-manifest.json` and adds the entries to `CHANGELOG.md`.
2. release-please acts as the **gbgabiola-release** GitHub App, so the release
   pull request is opened by `gbgabiola-release[bot]` and runs the required
   checks like any other pull request. Pull requests opened with the default
   workflow token wouldn't trigger them.
3. Review the release pull request and merge it with **Squash and merge**.
4. release-please tags the merge commit `vX.Y.Z` and publishes a GitHub
   release with the same notes.
5. Merging a release deploys nothing new. Cloudflare Pages and Render already
   deployed each change when it reached `main`; see
   [Deployment](deployment.md#api-on-render).

The App's credentials are the `RELEASE_APP_CLIENT_ID` and
`RELEASE_APP_PRIVATE_KEY` repository secrets. A private key belongs to the App,
not to one repository: any of its keys can create tokens for every repository
the App is installed on. Keep it only in these secrets, and if it leaks, delete
it in the App settings and replace the secret with a new key.

Don't edit versions, `CHANGELOG.md`, the manifest, or tags by hand. For a
deliberate version jump, merge a pull request titled `chore: release X.Y.Z` whose
description ends with a `Release-As: X.Y.Z` line, separated by a blank line.

## Release files

| File                            | Role                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------- |
| `.github/workflows/release.yml` | Runs release-please with the release App token                               |
| `release-please-config.json`    | Release type `node`, tags without a component, and the history start point   |
| `.release-please-manifest.json` | The last released version; release-please reads and updates it               |
| `CHANGELOG.md`                  | Release notes; entries before 0.13.0 come from the earlier tags and releases |

Only the root `package.json` carries the project version. The workspace
packages are private and unversioned.

## Dependencies

Dependabot opens one grouped pull request a month for npm and one for GitHub
Actions, with minor and patch updates only. Major updates are done by hand in
their own pull requests. Third-party actions are pinned to a full commit SHA.

`overrides` in `pnpm-workspace.yaml` raises `cross-spawn`, `effect` (through
`@prisma/config`), `fast-uri`, and `mysql2` (through `prisma`) to patched
versions. Remove each override once its upstream dependency requires the patched
version.
