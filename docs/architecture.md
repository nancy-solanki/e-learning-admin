# Architecture

## Runtime overview

```mermaid
flowchart LR
  person[Staff or instructor] --> browser[Browser]
  subgraph frontend[Learninfy Admin SPA]
    router[React Router and role-aware routes]
    pages[Page and UI components]
    state[TanStack Query and session state]
    services[Typed API services]
    transport[Axios: credentials, CSRF, refresh]
    router --> pages --> state --> services --> transport
  end
  browser --> frontend
  transport -->|HTTPS /api/v1| api[Learninfy REST API]
  api --> data[(Backend data and identity)]
  transport -. presigned URLs .-> storage[Object storage]
  storage -. multipart bytes / ETag .-> browser
```

The browser application is a static React 19, TypeScript, and Vite bundle. The
backend owns all durable data, authentication, authorization, validation, and
business rules. API response types in this repository describe the client
contract; they are not a substitute for backend schema documentation.

## Frontend layers

- `src/App.tsx` sets up React Router, restores the current profile at startup,
  and applies authenticated and role-aware route gates.
- `src/pages/` composes feature screens. `src/components/` contains shared UI,
  layout, and content-specific components.
- `src/api/endpoints/index.ts` centralizes API paths. Domain modules in
  `src/api/services/` define typed requests and response shapes.
- `src/api/axios.ts` configures credentials, CSRF initialization, coordinated
  refresh and one-time retry behavior. File bodies use multipart encoding when
  needed.
- `src/state/` contains TanStack Query configuration and feature hooks. Query
  keys include relevant filters; successful mutations invalidate affected
  server data. Session identity itself is held in memory.
- `src/lib/` holds shared validation, permissions, money formatting, and other
  domain-independent helpers.

## Session and request flow

```mermaid
sequenceDiagram
  participant UI as Page
  participant Q as Query cache
  participant A as Axios client
  participant API as Backend
  UI->>Q: Read or mutate domain data
  Q->>A: Call typed service
  A->>API: Request with cookies
  opt Unsafe method
    A->>API: Initialize CSRF token if needed
    A->>API: Send X-CSRFToken
  end
  API-->>A: Data, or 401
  opt Protected request returns 401
    A->>API: Refresh under shared lock
    A->>API: Retry original request once
  end
  A-->>Q: Typed result or parsed error
  Q-->>UI: Update screen and cache
```

On startup, the app requests `/api/v1/users/me/`. A successful response
restores the profile and primes notifications. A 401 means there is no session;
a network/server error leaves a retry action visible. Mutations use the shared
CSRF path and errors are presented through shared error helpers.

For course and lecture management writes, the service generates one UUID
idempotency key and reuses it for one retry after a client timeout. Multipart
lecture media uses the API to start a session and obtain presigned part URLs,
uploads raw parts directly to object storage, then asks the API to complete or
abort the upload.

## Deployment topology

```mermaid
flowchart TB
  user[Browser] -->|HTTPS| alb[Application Load Balancer]
  alb -->|frontend routes| nginx[Non-root Nginx container :8080]
  alb -->|/api/* same-origin option| backend[Backend service]
  nginx -->|SPA fallback| app[index.html and hashed assets]
  nginx -. health check /healthz .-> health[HTTP 200]
  app -->|API origin configured at build time| backend
  app -->|presigned PUT| s3[Multipart object storage]
```

`VITE_API_ROOT_URL` (or the higher-precedence `VITE_API_URL`) is embedded at
build time. For a same-origin deployment, omit it and route `/api/` to the
backend before the frontend default rule. Nginx returns 404 for API paths that
reach the frontend container. Deep frontend paths must return `index.html`;
hashed static assets use long-lived caching while HTML is revalidated.

The Docker image listens on port 8080 and provides `/healthz`; that endpoint
does not check backend availability. The GitHub Actions deploy job builds and
pushes an image and updates an existing ECS service after CI, when deployment
is enabled. It does not provision AWS resources. See `.github/workflows/ci.yml`
and `README.md` for the current workflow summary.
