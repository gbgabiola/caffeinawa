# Frontend feasibility experiment

React/Vite shell for the rebuild. Not connected to production or able to order.
Reuses current branding, favicon and system-default sun/moon theme behavior.

From the root: `pnpm --filter web-next dev:lab` or `build`. The static output is
`apps/web-next/dist`. Its `_redirects` file provides SPA deep-link fallback on Pages.
Do not change the existing production Pages project during this milestone.
