# Deployment images

Two workflows build the application:

- `.github/workflows/ci.yml` — validation only (`push: false`): backend build,
  vet and tests, frontend typecheck/lint/test/build, and image build smoke tests.
- `.github/workflows/publish.yml` — builds and pushes the runtime images to
  GitHub Container Registry on `v*` tags and on manual dispatch.

## Published images

| Image | Dockerfile | Context |
| --- | --- | --- |
| `ghcr.io/<owner>/issues-backend` | `deploy/docker/backend/Dockerfile` | `backend/` |
| `ghcr.io/<owner>/issues-web` | `deploy/docker/web/Dockerfile` | `web/` |

`<owner>` is the repository owner (`github.repository_owner`). The workflows tag
each image with:

- `latest` on the default branch,
- the git tag for `v*` tags,
- `sha-<short>` for every build.

Pin deployments to an immutable `sha-<short>` (or a `v*` tag) rather than
`latest`.

## The frontend API base

`NEXT_PUBLIC_API_URL` is inlined into the Next.js bundle at **build** time, so it
cannot be changed at runtime. The publish workflow builds the web image with an
**empty** value, which makes the browser call the API on the **same origin** it
loaded the app from (`/api/v1/...`). That lets one published image work on any
domain as long as a reverse proxy serves both the frontend and `/api` from that
origin.

To bake a specific API origin into the image instead, pass
`NEXT_PUBLIC_API_URL=https://api.example.com` as a build arg.

## Consuming the images

The images are built for a Compose deployment. Use
`deploy/compose/docker-compose.registry.yml` layered over the production file so
`api` and `web` pull prebuilt images instead of building from source:

```bash
docker compose \
  -f deploy/compose/docker-compose.prod.yml \
  -f deploy/compose/docker-compose.registry.yml \
  --env-file .env pull
docker compose \
  -f deploy/compose/docker-compose.prod.yml \
  -f deploy/compose/docker-compose.registry.yml \
  --env-file .env up -d
```

Set `IMAGE_REGISTRY` (default `ghcr.io/<owner>`) and `IMAGE_TAG` in `.env`.

## Registry access

GHCR packages are private by default. Either make the two packages public in the
repository's package settings, or authenticate the host that pulls them:

```bash
echo "$GHCR_TOKEN" | docker login ghcr.io -u <owner> --password-stdin
```

`GHCR_TOKEN` needs at least the `read:packages` scope.

## Runtime configuration

The backend is configured entirely through environment variables at runtime
(database URL, JWT and encryption secrets, S3 credentials, SMTP and code
integration settings). See the deployment stack's `.env.example` for the full
list. The web image needs no runtime configuration beyond serving HTTP on
port `3000`.
