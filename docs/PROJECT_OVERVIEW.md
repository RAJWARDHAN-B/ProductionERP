# ProductionERP overview

## Purpose and current state

A manufacturing ERP/MES covering production, purchase, accounts, store, quality,
HR/attendance, dispatch, administration, and NPD. Supporting tools include the
factory-LAN eSSL attendance bridge and a standalone SPC desktop tool.

Originally company-specific, the application is being refactored for **one company
per deployment and database**. Branding and administrator identity are configurable,
but document templates, policies, units, shifts, and integrations still contain
company-specific assumptions. It is not yet a reusable turnkey deployment.

## Technology

| Layer | Current technology |
|-------|--------------------|
| Browser | React, Vite, Tailwind CSS, department layouts |
| API | TypeScript, Fastify, ExcelJS |
| ORM/database | Prisma with partial mappings of Supabase PostgreSQL |
| Authentication | Supabase Auth; backend validates bearer tokens |
| Legacy module access | Browser Supabase JS client and database RLS |
| Attendance integration | Python eSSL bridge on the factory LAN |
| SPC | Standalone Python desktop application |

Keep React/Vite for this internal SPA. The agreed focus is API/data boundaries,
correctness, and configurability, not a Next.js rewrite.

## Repository map

```text
ProductionERP/
  erp/
    frontend/           React application, tests, package and environment example
    backend/
      src/              Fastify app, server, route tests
      prisma/           Partial database model
    database/legacy/    Preserved historical SQL
  docs/
    plans/              Active refactoring plan and older module plans
    archive/erp/        Former loose ERP design/business/planning notes
    walkthroughs/       Earlier implementation walkthroughs
  essl-bridge/          Biometric attendance integration
  spc/                  Statistical process control tool
  pythonproject/        Older production utility
  references/           Reference documents and spreadsheets
  archive/              Older project backups
```

There is no npm workspace at `erp/`; frontend and backend own their dependencies.
Keep current engineering guides in `docs/`, package usage in package READMEs,
and historical material explicitly labeled as historical.

## Migration progress

- Fastify/TypeScript replaced the old Express API.
- Prisma maps production reports and user approvals; a full schema baseline is pending.
- API routes authenticate Supabase tokens and check approval/roles.
- Frontend production-report CRUD uses the API.
- Report creates/updates and primary WIP adjustments share a database transaction.
- Primary WIP uses parameterized SQL pending a verified Prisma model.
- Most remaining modules and secondary WIP operations still access Supabase directly.

Automated tests use mocked Prisma/auth. Live database compatibility, transaction
rollback, concurrency, and end-to-end workflows still require integration validation.

## Documentation entry points

- [Setup guide](./SETUP_GUIDE.md): installation, environment, commands, deployment.
- [Architecture](./ARCHITECTURE.md): current request paths, auth, data ownership.
- [API reference](./API.md): endpoints, payloads, errors, compatibility limits.
- [Refactoring plan](./plans/ERP_REFACTOR_PLAN.md): detailed phases and resumption checklist.
- [Database notes](../erp/database/README.md): historical SQL and migration safety.
- [Documentation index](./README.md): department workflow guides and historical notes.
