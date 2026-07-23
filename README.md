# BRAINZ

Monorepo foundation for the BRAINZ platform.

## Prerequisites

- [Node.js 22](https://nodejs.org/) (see `.nvmrc`)
- [pnpm 10](https://pnpm.io/) (enabled via Corepack)
- [Docker](https://www.docker.com/) with Docker Compose

```bash
corepack enable
corepack prepare pnpm@10.12.1 --activate
```

## Installation

```bash
pnpm install
```

Copy environment examples before running locally:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

## Local PostgreSQL

PostgreSQL runs in Docker. The API and web applications run directly on the host with `pnpm dev`.

Start PostgreSQL:

```bash
pnpm db:up
```

Inspect container status:

```bash
docker compose ps
```

View PostgreSQL logs:

```bash
pnpm db:logs
```

Stop PostgreSQL:

```bash
pnpm db:down
```

Delete the local database volume intentionally:

```bash
docker compose down -v
```

Warning: `docker compose down -v` deletes all local PostgreSQL data stored in the named volume.

If another PostgreSQL instance is already listening on port `5432`, stop it or change `POSTGRES_PORT` in the root `.env` and update `DATABASE_URL` in `apps/api/.env` accordingly.

## Prisma

Prisma lives in `apps/api` and owns the schema, migrations, and generated client.

Generate Prisma Client:

```bash
pnpm --filter @brainz/api prisma:generate
```

Apply development migrations:

```bash
pnpm db:migrate
```

Open Prisma Studio:

```bash
pnpm db:studio
```

Development migrations are created and applied with `prisma migrate dev` inside `apps/api`. Commit generated migration files with schema changes.

## Local development

Start PostgreSQL, apply migrations, then start the applications:

```bash
pnpm db:up
pnpm db:migrate
pnpm dev
```

Run quality checks:

```bash
pnpm build
pnpm lint
pnpm typecheck
```

## Local service URLs

| Service | URL |
| --- | --- |
| Web | http://localhost:5173 |
| API | http://localhost:3000/api |
| API health | http://localhost:3000/api/health |
| PostgreSQL | localhost:5432 |

## Repository structure

```text
apps/
  api/          NestJS HTTP API with Prisma
  web/          React + Vite frontend
packages/
  contracts/    Shared API types consumed by apps
  eslint-config Shared ESLint configuration
  typescript-config Shared TypeScript configuration
infrastructure/
  docker/       Reserved for local infrastructure notes
docs/
  decisions/    Architecture decision records
compose.yaml    Local PostgreSQL via Docker Compose
```

## Applications and packages

### `apps/api`

NestJS API with environment-driven configuration, Prisma integration, and `GET /api/health` including database connectivity checks.

### `apps/web`

Minimal React application that calls the API health endpoint and displays loading, success, and failure states.

### `packages/contracts`

Shared TypeScript contracts used by both the API and web applications.

### `packages/typescript-config`

Reusable strict TypeScript configurations for NestJS, React, and library packages.

### `packages/eslint-config`

Small shared ESLint presets built on `@eslint/js` and `typescript-eslint`.
