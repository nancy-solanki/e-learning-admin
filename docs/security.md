# Security

This document describes browser-side controls and deployment expectations in
this repository. The backend must independently enforce identity, permissions,
input validation, and business rules.

## Authentication and session handling

- The frontend is built for a cookie-based session: it sends credentials and
  never reads or persists JWTs. The backend must set JWT cookies with
  `HttpOnly` (and appropriate `Secure`, `SameSite`, and path/domain attributes).
  Frontend code cannot make a cookie HttpOnly, and this repository cannot prove
  the deployed backend's cookie flags.
- Every Axios API request uses `withCredentials`. The profile is kept in memory
  and restored from `/api/v1/users/me/` on page load.
- At startup, the app removes the legacy `learninfy.auth` key from both
  `localStorage` and `sessionStorage`; users with old stored credentials must
  sign in again. The app does not otherwise store session credentials there.
- Protected 401 responses share one refresh operation and retry once. Auth
  endpoints and 403 responses do not trigger refresh. Repeated unauthorized
  responses clear the in-memory session.
- Web Locks serialize refresh and authentication changes across tabs when
  supported. Without Web Locks, refresh deduplication is limited to one tab.
  BroadcastChannel asks other tabs to reload after sign-in or sign-out; it
  carries no token or profile data.
- The frontend route guard and role-aware navigation are user-interface
  controls, not an authorization boundary. The backend must authorize every
  protected read and write.

## CSRF and cookies

Unsafe methods initialize a CSRF token through `/api/v1/auth/csrf/` and send it
as `X-CSRFToken`. The client also uses `SameSite=Lax` when it needs to retain a
same-host CSRF cookie. Use the same hostname for local frontend and backend
(for example, `localhost` for both; do not mix with `127.0.0.1`). Example
development backend settings:

```dotenv
CORS_ALLOWED_ORIGINS=http://localhost:5173
CSRF_TRUSTED_ORIGINS=http://localhost:5173
CORS_ALLOW_ALL_ORIGINS=False
CORS_ALLOW_CREDENTIALS=True
AUTH_COOKIE_SECURE=False
AUTH_COOKIE_SAMESITE=Lax
```

Production must use HTTPS, `AUTH_COOKIE_SECURE=True`, credentialed CORS, and
exact trusted frontend origins including scheme and port, without URL paths.
Prefer same-site frontend and API hosts with `SameSite=Lax`. Cross-site cookies
require `SameSite=None; Secure` and can still be blocked by browser
third-party-cookie policy; a same-site API hostname or reverse proxy is more
reliable. Configure access and refresh lifetimes on the backend with
`JWT_ACCESS_TOKEN_MINUTES` and `JWT_REFRESH_TOKEN_DAYS`.

For a Django backend using the configured blacklist behavior, run
`python manage.py migrate` so JWT blacklist tables exist. Confirm cookie
creation, refresh rotation, and logout revocation in staging.

## API and upload protections

- Treat backend authorization as the source of truth, including for user
  management, course review, finance, and instructor-scoped data.
- Course and lecture write services retry a timed-out request once with the
  same `Idempotency-Key`. The backend must scope and persist idempotency results
  correctly; a client header by itself does not prevent duplicate writes.
- Multipart uploads send each raw part to a presigned object-storage URL using
  a separate transport. Limit presigned URL lifetime and scope on the server.
  The storage bucket CORS policy must allow browser `PUT` from the production
  frontend origin and expose the `ETag` response header. Never log or expose
  presigned URLs beyond their intended use.
- Never put API secrets, cloud credentials, or other private values in
  `VITE_*` settings or Docker build arguments. Vite variables are public in the
  generated JavaScript bundle.

## Hosting and deployment

- Terminate TLS at the load balancer or trusted edge. Restrict backend,
  container, and storage network access to required sources.
- Configure production static-host security headers (including a reviewed
  Content Security Policy) and SPA fallback. Route `/api/` to the backend;
  do not let API failures fall through to `index.html`.
- The ECS task should accept container traffic only from the ALB security
  group. Use task roles with least privilege for ECR, logs, and deployment
  operations. GitHub deployment uses OIDC; scope trust to the repository's
  production environment and grant only the required ECS/ECR/PassRole actions.
- The Nginx container runs as non-root on port 8080. `/healthz` only checks the
  frontend server, not the backend. If the ECS task uses a read-only root file
  system, provide writable storage for `/tmp`.

## Staging verification checklist

Verify these against the actual backend and production-like hostnames:

1. Staff sign-in returns no JWT in JSON and sets appropriately scoped HttpOnly
   cookies; reload restores the profile.
2. A missing/invalid CSRF token rejects unsafe requests. A protected request
   with an expired access cookie refreshes and retries; refresh rotates the
   refresh cookie and rejects reuse according to backend policy.
3. Sign-out removes the cookies and revokes the refresh session, including
   when the access cookie has expired. Note that copied access JWTs may remain
   valid until expiry unless the backend implements additional revocation.
4. Requests from untrusted origins fail CORS/CSRF checks, and roles cannot
   access data or operations outside their backend permissions.
5. Browser multipart uploads can read `ETag`; incomplete uploads can be
   aborted, and presigned URLs cannot be reused beyond their intended scope.
