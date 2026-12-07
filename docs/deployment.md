# Deployment

## Container

Build the production bundle with the public API origin. The URL is embedded in
the JavaScript during the image build; changing ECS runtime environment
variables does not change it. Never pass secrets as Vite build arguments.

```sh
docker build --build-arg VITE_API_ROOT_URL=https://api.example.com \
  -t e-learning-admin:production .
docker run --rm -p 8080:8080 e-learning-admin:production
```

The container runs non-root Nginx on port 8080. `/healthz` returns HTTP 200
when the frontend server is healthy; it does not check the API. Nginx serves
the SPA for frontend paths and deliberately returns 404 for `/api/` paths.
Hashed assets are cached for a year and HTML requires revalidation. Local `.env`
files are excluded from the image.

For same-origin APIs, omit the build argument and make the ALB route `/api` and
`/api/*` to the backend before its frontend default rule. For a separate API
origin, set CORS and CSRF trusted origins and cookie settings as described in
[Security](security.md).

## ECS service requirements

The CI deploy workflow updates an existing ECS service; it does not provision
AWS resources. Configure the service before enabling deployment:

1. Create an ECR repository and a healthy ECS service using the ECS rolling
   deployment controller and an X86_64 Linux task definition. For Fargate, use
   `awsvpc` networking and an ALB target group of type `ip`.
2. Configure the frontend container port as TCP 8080, terminate HTTPS at the
   ALB, and set the target health check path to `/healthz`. Allow inbound
   container traffic only from the ALB security group.
3. Add an ECS task-definition health check; the Dockerfile health check alone
   is not enough for ECS monitoring:

   ```json
   {
     "healthCheck": {
       "command": [
         "CMD-SHELL",
         "wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1"
       ],
       "interval": 30,
       "timeout": 5,
       "retries": 3,
       "startPeriod": 10
     }
   }
   ```

4. Configure an execution role for ECR pulls and CloudWatch logs. Use the
   `awslogs` driver for Nginx stdout/stderr. Provide writable `/tmp` storage if
   the task uses a read-only root filesystem.
5. Configure backend CORS, CSRF, and cookies for the production frontend
   origin. The bucket serving multipart lecture uploads must allow browser
   `PUT` from that origin and expose the `ETag` response header.

Enable the ECS deployment circuit-breaker rollback on the service. The workflow
waits for ECS stability but does not configure automatic rollback. Rollback
manually by updating the service to a previous healthy task-definition
revision; set `DEPLOY_ENABLED` to a non-true value first if deployments should
remain paused.

## GitHub Actions deployment

`.github/workflows/ci.yml` runs validation on pushes, pull requests, and manual
dispatch. Its CI job checks types, lint, formatting, unit coverage, and desktop
and mobile Playwright scenarios. The independent container smoke job builds the
image and checks health, non-root execution, SPA deep links, API isolation, and
JavaScript delivery. Reports are retained for 14 days, including failures.

The production deploy job requires successful CI and container smoke jobs, a
push to `main` (or manual run on `main`), and the repository Actions variable
`DEPLOY_ENABLED=true`. Pull requests do not deploy. Deployment uses GitHub OIDC
and serializes releases without cancelling an active rollout.

One-time setup:

1. Create the GitHub environment named `production`, restrict its deployment
   branch to `main`, and configure reviewers if required by the release
   process.
2. Configure AWS's GitHub OIDC provider with audience `sts.amazonaws.com`.
   Scope the role trust policy to
   `repo:OWNER/REPOSITORY:environment:production`.
3. Grant the role ECR authorization and push permissions for the target
   repository; ECS service/task-definition read access;
   `ecs:RegisterTaskDefinition`; `ecs:UpdateService` for the intended service;
   and `iam:PassRole` only for the task roles used by that definition.
4. Add these variables to the `production` GitHub environment:

   | Variable             | Value                                                         |
   | -------------------- | ------------------------------------------------------------- |
   | `AWS_REGION`         | Region containing ECR and ECS                                 |
   | `AWS_ROLE_ARN`       | OIDC deployment role ARN                                      |
   | `ECR_REPOSITORY`     | Existing ECR repository name, without registry hostname       |
   | `ECS_CLUSTER`        | Existing ECS cluster name                                     |
   | `ECS_SERVICE`        | Existing ECS service name                                     |
   | `ECS_CONTAINER_NAME` | Frontend container name in the task definition                |
   | `VITE_API_ROOT_URL`  | Public HTTPS API origin, or empty for ALB same-origin routing |

5. Set the repository Actions variable `DEPLOY_ENABLED` to `true` when ready.
   Push to `main` or dispatch the workflow on `main`. Require CI and container
   smoke checks in branch protection.

The job builds an image for the configured API origin, pushes a unique
commit/run/attempt tag, reads the service's current task definition, preserves
its configuration, replaces only the selected container image, then waits for
service stability. ARM64 task definitions are rejected by the workflow.

## Local container smoke check

```sh
docker build -t e-learning-admin:ci .
bash scripts/smoke-container.sh e-learning-admin:ci
```
