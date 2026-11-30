# Architecture and migration boundary

## Agreed direction

- One deployment and separate PostgreSQL/Supabase project per company.
- Keep React/Vite; no Next.js migration is planned.
- Use TypeScript Fastify for application APIs and Prisma for database access.
- Retain Supabase Auth while moving business workflows out of browser database calls.
- Preserve department workflows during migration; make intentional behavior changes
  explicit and test them before rollout.

This describes both the current hybrid system and its destination. It does not imply
that every module already uses an API or supports company configuration.

## Current request paths

```text
Browser React SPA
  |
  +--> Supabase Auth: login/session
  |
  +--> Fastify API: bearer token
  |      |
  |      +--> Supabase Auth getUser(token): verified user ID/email
  |      +--> Prisma user_approvals: approval and role
  |      +--> Prisma production_reports: CRUD and Excel export
  |      +--> parameterized WIP SQL in create/update transaction
  |      +--> Telegram HTTP API: manual attendance notification
  |
  +--> Supabase SDK: most remaining module reads/writes, subject to RLS

Factory LAN eSSL bridge --> Supabase database
SPC desktop tool       --> independent supporting workflow
```

### Ownership today

| Area | Implemented path | Remaining work |
|------|------------------|----------------|
| Login and session | Browser Supabase Auth | Session-expiry UX and broader integration tests |
| Production report CRUD | Browser API client -> Fastify -> Prisma | Live-schema verification, validation, concurrency and delete/WIP consistency |
| Primary WIP create/update | Parameterized SQL inside report transaction | Verified model/constraints and stock invariants |
| Report Excel endpoint | Fastify -> Prisma -> ExcelJS | Shared document/company configuration |
| Frontend report exports | Existing screen export logic | Align template/configuration without removing current output |
| HR manual-entry notification | Authenticated API -> Telegram | Notification retries/reliability and workflow isolation |
| Secondary operations/WIP | Direct browser Supabase calls | Atomic consumption/output/inspection workflow |
| Admin, purchase, accounts, store, quality, HR, dispatch, NPD | Mostly direct browser Supabase calls | Module-by-module API migration |
| Biometric bridge | Direct Supabase integration | Company-specific rules/configuration and dedicated integration identity |

Moving report reads to the API does not move the rest of each consumer's data access.
The inventory/material calculations still combine API reports with direct Supabase data.

## Main code boundaries

| Location | Responsibility |
|----------|----------------|
| [frontend/src/App.jsx](../erp/frontend/src/App.jsx) | Session handling and department routing |
| [frontend/src/apiClient.js](../erp/frontend/src/apiClient.js) | API base URL, session token, JSON requests and report helpers |
| [frontend/src/components/ReportForm.jsx](../erp/frontend/src/components/ReportForm.jsx) | Form state, calculations, master-data reads, submission |
| [backend/src/server.ts](../erp/backend/src/server.ts) | Startup config, Prisma and Supabase client construction |
| [backend/src/app.ts](../erp/backend/src/app.ts) | Fastify routes, auth, schemas, serializers, transactional report logic |
| [backend/prisma/schema.prisma](../erp/backend/prisma/schema.prisma) | Partial existing-table mapping |
| [database/legacy](../erp/database/legacy/) | Historical SQL, not an executable migration baseline |

Avoid moving the entire frontend into a new structure in one pass. As each domain
is migrated, extract cohesive route/service/schema files and reusable UI pieces.
Do not introduce a generic repository framework or tenant abstraction without need.

## Authentication and authorization

1. The browser signs in with Supabase Auth.
2. The API client reads the current session token and sets `Authorization: Bearer ...`.
3. The server verifies that token with Supabase, obtaining user ID and email.
4. The configured `ADMIN_EMAIL` receives the admin role after verification.
   Other accounts require an approved `user_approvals` row; a null role currently
   defaults to `production`.
5. Route-specific role checks allow access; `admin` passes the shared guard.

Frontend administrator selection uses `VITE_ADMIN_EMAIL`; keep it aligned with
backend `ADMIN_EMAIL`. UI routing is not a substitute for API authorization or RLS.
Direct browser paths retain their existing policy behavior and need separate review.
The API database connection is not a per-user Supabase session: do not assume RLS
alone enforces end-user permissions on Prisma requests.

## Data contracts and transactions

API report fields intentionally retain snake_case for frontend compatibility.
Database date values serialize as `YYYY-MM-DD`; timestamps use ISO strings.
Prisma decimal hour/percentage fields are converted to JSON numbers.
`machine_no` is text, following the historical admin schema alteration.

Create/update transactions include the report and primary WIP mutation. Updates
derive a delta from the current stored report quantity, not from stale form data.
This is **not yet sufficient concurrency or stock-integrity protection**:

- The read/modify sequence has no explicit row-lock or optimistic version check.
- Secondary consumers still write WIP directly outside this API transaction.
- Existing WIP quantities can be driven negative by a reduction after consumption.
- Changes to part/date/stage need rules once downstream work exists.
- Deletion removes the report only; WIP behavior depends on unverified foreign keys.
- Missing/duplicate WIP rows and retries have not been integration-tested.

Keep these limitations visible until addressed; do not call the workflow
production-hardened merely because the operations share a transaction.

## Configuration and deployment

Frontend `.env` values are public, build-time Vite settings. Backend `.env` contains
server configuration and secrets. Each package has its own `.env.example`.
The running API does not require the Supabase service-role key.

Use the same company's Auth project and database for a deployment. Separate
deployments improve isolation but do not by themselves remove hard-coded business
rules, improve RLS policies, or establish a safe onboarding process.

Target future configuration: validated company profile, timezone/currency/locale,
document headers and tax details, modules/permissions, shift and inventory rules,
and integration settings. These are roadmap items, not existing configuration APIs.

## Validation and release boundary

Backend tests use Fastify injection with mocked Prisma/auth. Frontend tests cover
configuration and API helpers, not complete React workflows. Builds establish
compilation/bundling, not deployed schema compatibility.

Before expanding write APIs, obtain verified schema DDL, add isolated database
integration tests, and exercise production -> secondary -> inspection -> inventory.
See the [phase-wise implementation plan](./plans/ERP_REFACTOR_PLAN.md).
