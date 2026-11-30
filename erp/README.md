# ERP application

Manufacturing ERP being refactored for **one deployment and database per company**.
The application is not yet a company-neutral, turnkey product.

## Layout

```text
erp/
  frontend/         React + Vite application; its own package.json and lockfile
  backend/          TypeScript Fastify API, Prisma models, tests, and lockfile
  database/
    legacy/         Historical SQL, preserved without changes
```

Install and run the frontend and backend independently. There is intentionally no
package manifest at this level; this is not an npm workspace.

## Start here

1. [Setup and deployment](../docs/SETUP_GUIDE.md) - environment and run commands.
2. [Architecture and migration boundary](../docs/ARCHITECTURE.md) - what uses the API today.
3. [Refactoring implementation plan](../docs/plans/ERP_REFACTOR_PLAN.md) - current status,
   next work, dependencies, tests, and suggested commit messages.
4. [API reference](../docs/API.md) - authentication, payloads, and limitations.
5. [Database safety notes](./database/README.md) - read before applying any SQL.

## Local commands

From `erp/backend/`:

```bash
npm ci
cp .env.example .env
# Fill .env with this company's development credentials.
npm run dev
```

From `erp/frontend/`, in another terminal:

```bash
npm ci
cp .env.example .env
# Fill .env; match VITE_ADMIN_EMAIL with backend ADMIN_EMAIL.
npm run dev
```

Frontend: `http://localhost:5173`; API: `http://localhost:5000`.
Use an existing, schema-verified development database; the historical SQL is not a
complete fresh-install migration chain. Never use production as a scratch database.

## Checks

```bash
npm --prefix backend test
npm --prefix backend run build
npm --prefix frontend test
npm --prefix frontend run build
npm --prefix frontend run lint
```

The full frontend lint command currently has pre-existing violations. Unit tests use
mocked database/auth dependencies and do not establish live database compatibility.

Historical notes formerly at this level are preserved in
[docs/archive/erp](../docs/archive/erp/README.md). Loose SQL now lives in
[database/legacy](./database/legacy/). Unused scratch database scripts, an error-response
JSON file, and the redundant top-level npm manifest/lockfile were removed. Generated
builds, local dependencies, and private environment files are not source deliverables.
