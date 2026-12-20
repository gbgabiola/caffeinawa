# Contributing

Caffeinawa is maintained by G, so most changes come from G. Reports of bugs,
accessibility problems, or confusing behavior are welcome as
[issues](https://github.com/gbgabiola/caffeinawa/issues).

To propose a change:

1. Follow [Development](docs/development.md) to set up the project.
2. Branch from `main` and keep the change focused.
3. Run `pnpm check`, `pnpm test:browser` for storefront changes, and
   `pnpm test:e2e` against an isolated test database for API changes.
4. Open a pull request with a
   [Conventional Commits](https://www.conventionalcommits.org) title, such as
   `fix(checkout): keep the cart revision on retry`. The title sets the next
   version; see [Releasing](docs/releasing.md).

Use synthetic data in tests, never start real payments, and never commit
credentials or environment files.

Report security problems privately as described in [SECURITY.md](SECURITY.md).
