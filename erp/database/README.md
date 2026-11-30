# Database sources and safety

## What is here

[legacy/](./legacy/) contains the SQL files previously loose in `erp/`. Their names
and SQL contents are preserved. They mix schema creation, updates, seed data, and
access policies. They are **not** versioned Prisma migrations or a verified complete
fresh-install sequence.

The current ORM mapping is [backend/prisma/schema.prisma](../backend/prisma/schema.prisma).
It models only `production_reports` and `user_approvals`. Runtime primary WIP writes
also require `public.wip_production_queue`; its DDL is missing from this repository.
Other modules depend on additional tables and columns not fully represented here.

## Known gaps

- `supabase.sql` creates production reports, not a complete ERP schema or approvals table.
- `admin_schema.sql` changes `production_reports.machine_no` to text and contains
  **TRUNCATE ... CASCADE** statements plus company seed data.
- Historical approval policies embed a particular company administrator identity.
- Existing integer production/rejection columns conflict with form options accepting
  fractional weights. Confirm the intended quantity/unit model before changing types.
- WIP constraints, unique keys, foreign-key delete behavior, triggers, and defaults
  still need inspection. Do not infer them from frontend queries.
- Historical schema documentation is a guide, not proof of deployed DDL.

## Safe next steps

1. Obtain a schema-only export from a development clone of the company database,
   including policies, functions, triggers, indexes, extensions, and dependencies.
   Do not commit credentials, business rows, or private connection details.
2. Compare it with these files and document discrepancies.
3. Reconcile Prisma models and inventory all browser/bridge database access.
4. Establish and review a migration baseline on a disposable clone.
5. Verify an empty-database install and an existing-database upgrade, plus backup/restore.
6. Only then publish a supported bootstrap and migration command sequence.

Do not replay these scripts on an existing company database or use `prisma db push`
as a shortcut. No migrations or database operations are performed by this cleanup.
See phases 1-3 in the [refactoring plan](../../docs/plans/ERP_REFACTOR_PLAN.md).
