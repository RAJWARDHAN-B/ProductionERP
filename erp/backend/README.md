# ERP backend

TypeScript Fastify API with Prisma/PostgreSQL and Supabase token verification.

## Development

From this directory, using Node.js 20.19+ or 22.12+:

```bash
npm ci
cp .env.example .env
# Configure a development database and Supabase project.
npm run dev
```

`DATABASE_URL`, `SUPABASE_URL`, and `SUPABASE_ANON_KEY` are required at startup.
The database and Supabase Auth project must belong to the same company deployment.
`ADMIN_EMAIL` should match frontend `VITE_ADMIN_EMAIL`.

## Commands

| Command | Purpose |
|---------|---------|
| `npm run dev` | Watch TypeScript server with tsx |
| `npm test` | Fastify injection tests with mocked Prisma and auth |
| `npm run build` | Generate Prisma client and compile to `dist/` |
| `npm start` | Run compiled server |
| `npm run prisma:generate` | Regenerate client after schema changes |
| `npm run prisma:validate` | Validate Prisma model syntax; requires `DATABASE_URL` |

`GET /health` checks API liveness only, not database or Auth connectivity.

## Source map

- `src/server.ts`: validates startup configuration, initializes Prisma and Supabase.
- `src/app.ts`: routes, request schemas, authentication/role guards, report transactions.
- `src/app.test.ts`: route tests; no live database dependency.
- `prisma/schema.prisma`: partial mapping of the existing database, not its full schema.
- `setup_approvals.js`: legacy company-specific helper using a nonstandard SQL RPC.
  Do not run it for onboarding; it is not a supported migration.

## Database precautions

Only production reports and approvals currently have Prisma models. Primary WIP
adjustments use parameterized SQL inside Prisma transactions because its full table
definition has not been captured. Verify the deployed DDL before using these writes.
Do not run `prisma migrate dev`, `prisma db push`, or a reset against a company database.

See [API reference](../../docs/API.md), [database notes](../database/README.md),
and [next implementation phases](../../docs/plans/ERP_REFACTOR_PLAN.md).
