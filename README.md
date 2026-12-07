# Learnify — Multi-Tenant E-learning SaaS Demo

Learnify is a React and TypeScript single-page application demonstrating the
admin and instructor experience for a multi-tenant e-learning SaaS. It manages
learning content and platform operations through a REST API for identity,
content, payments, and reporting.

## Documentation

- [Architecture](docs/architecture.md): application layers, request flows, and
  deployment topology.
- [Security](docs/security.md): cookie sessions, CSRF, browser storage, and
  deployment requirements.
- [Deployment](docs/deployment.md): Docker, ECS, and GitHub Actions setup.

## Requirements and local development

Use Node.js 22 and Yarn 1. Run `nvm use` to select the version in `.nvmrc`, then
install dependencies and configure the API origin:

```sh
yarn install --frozen-lockfile
cp .env.example .env
yarn dev
```

Set `VITE_API_ROOT_URL` in `.env` to the backend origin (for example,
`http://localhost:8000`) without an API path. `VITE_API_URL` is also supported
and takes precedence. Leave both empty for a same-origin API. These values are
embedded at build time; never put secrets in Vite variables.

Useful commands: `yarn build`, `yarn type-check`, `yarn lint`,
`yarn format:check`, and `yarn test`. Browser tests require
`yarn playwright install chromium`, then run with `yarn test:e2e`.

## Build and deploy

Build the static application with `yarn build`; serve `dist/` with SPA fallback
to `index.html` for frontend routes. Route `/api/` to the backend when using a
same-origin API. The production Docker image uses non-root Nginx on port 8080;
its `/healthz` endpoint checks the frontend container only.

```sh
docker build --build-arg VITE_API_ROOT_URL=https://api.example.com \
  -t e-learning-admin:production .
```

For ECS deployment, GitHub Actions setup, and production routing requirements,
see [Deployment](docs/deployment.md). The CI workflow deploys only from `main`
when the repository variable `DEPLOY_ENABLED=true` and all required jobs pass.
It deploys to an existing ECS service; it does not create AWS infrastructure.

## Current application areas

The app includes dashboards, profile, users, courses and course review,
sections, lectures and multipart media uploads, categories, localizations,
ratings, coupons, orders, enrollments, wallet and bank account management,
transactions, and an admin-only audit log of sign-ins, user administration,
moderation, content, and money changes. Visible routes and role-specific
navigation are defined in `src/App.tsx` and `src/config/navigation.ts`. Backend authorization remains
authoritative; frontend route guards only control the interface.

## Important implementation notes

- API paths and URL builders live in `src/api/endpoints/index.ts`; typed
  requests live in `src/api/services/`.
- Axios attaches cookie credentials and CSRF headers. Protected 401 responses
  share a refresh and retry once; see [Security](docs/security.md).
- Course writes and lecture writes, including multipart upload session creation,
  send an `Idempotency-Key` and retry once only when the request times out.
  The backend must implement matching idempotency semantics for duplicate
  protection; the client alone cannot guarantee it.
- TanStack Query owns server state and its cache; form drafts and UI state stay
  local to their pages.
