# ERP refactoring: phased implementation and handoff

**Status snapshot: 2026-12-01.** This is the active engineering plan.
Older plans in this directory and [archived ERP notes](../archive/erp/README.md)
provide historical context, not current completion status.

## 1. Objective and fixed decisions

Turn the existing manufacturing ERP into a configurable, maintainable product
without breaking the workflows currently in use.

- **Isolation:** one deployment and separate database/Supabase project per company.
  No shared-database multitenancy or tenant-ID retrofit in this plan.
- **Frontend:** retain React/Vite. No Next.js rewrite.
- **Backend:** TypeScript Fastify; Prisma with PostgreSQL.
- **Identity:** retain Supabase Auth for now.
- **Delivery:** incremental vertical slices, normally two or three compatible phases
  per batch. Do not bundle work across an unresolved data-integrity prerequisite.
- **Compatibility:** preserve snake_case report responses, date-only serialization,
  department behavior, and existing records until an explicit migration is approved.
- **Commits:** provide a suggested commit message per phase. Do not commit unless asked.

No phase below authorizes production database changes. Schema and migration work
must first be exercised on an isolated clone with anonymized fixtures.

## 2. Current implementation checkpoint

| Foundation | Status | Evidence / qualification |
|------------|--------|--------------------------|
| Rename main app to `erp/`; repository-root organization | Implemented | [ERP entry point](../../erp/README.md) |
| Company branding and configurable admin identity | Partial product configuration | Frontend branding/admin helpers and backend environment settings; other company assumptions remain |
| Fastify + TypeScript + Prisma foundation | Implemented | [server](../../erp/backend/src/server.ts), [app](../../erp/backend/src/app.ts), [schema](../../erp/backend/prisma/schema.prisma) |
| API bearer authentication and role checks | Implemented for current routes | Supabase token -> verified ID/email -> approval/role |
| Production-report list/delete API | Implemented, mocked tests | Consumed by production, admin, store, quality, dispatch, materials, and OEE screens |
| Production-report create/update + primary WIP transaction | Implemented, not live-verified | Prisma report mutation + parameterized WIP SQL; full WIP model missing |
| Form submission through API | Implemented | [ReportForm](../../erp/frontend/src/components/ReportForm.jsx); no direct report or primary WIP writes |
| `machine_no` mapping corrected to text | Implemented | Matches historical admin alteration, not proof of every deployed schema |
| ERP folder cleanup and handoff documentation | Implemented in this batch | SQL moved, notes archived, package READMEs/env examples separated |
| Complete schema baseline/migrations | **Not done** | Only reports/approvals modeled; no supported fresh-install chain |
| Secondary WIP, other department APIs | **Not done** | Direct browser Supabase workflows remain |
| End-to-end and real database validation | **Not done** | Current tests mock Prisma/Auth |

Validated during this cleanup/documentation batch:

- Backend: **16 tests passed**, production build passed.
- Frontend: **9 tests passed**, production build passed with a large-chunk warning.
- Full frontend lint: **71 errors and 9 warnings** in existing source; no application
  implementation was changed in this cleanup.
- All **26 moved SQL/note files** match their original contents byte-for-byte.
- **115 local link targets** in touched/current documentation resolve.
- `git diff --check` passes; private `.env` files remain ignored and the new package
  `.env.example` files are not ignored.

No live database, Auth, integration, or browser workflow verification was performed.
Rerun checks when resuming; counts are a snapshot, not an acceptance target.

### Immediate blockers and risks

1. Missing WIP DDL, unknown unique keys/triggers/FK delete behavior.
2. Legacy SQL is incomplete and includes destructive/company-specific statements.
3. Report edit transactions lack concurrency/version checks; reductions can make WIP
   negative after downstream consumption. Delete is not an explicit WIP reversal.
4. The form supports fractional weights, but report quantity fields are integers.
   Server validation/calculations do not yet match all form/business rules.
5. Secondary operations mutate multiple tables directly and independently.
6. General company profile, fiscal/localization, and document/integration configuration
   are still missing.
7. An unused credential-bearing debug script was removed during cleanup. Repository
   owners must rotate the exposed credential and assess history/deployment exposure;
   deleting a working-tree file does not revoke a credential.

## 3. Dependency and delivery map

```text
Phase 1: schema inventory --> Phase 2: baseline + integration harness
                         --> Phase 3: production/WIP correctness
                                      |
                                      v
Phase 4: API boundaries + auth/permissions foundation
   |            |
   v            v
Phase 5       Phase 6
company       admin/master data APIs
configuration    |
   |             v
   +--------> Phase 7: secondary production + quality pipeline
                        |
                        v
              Phase 8: inventory/store --> Phase 9: purchase/GRN
                                              |
                                              v
                                       Phase 10: accounts

Phases 2,4,5,6 --> Phase 11: HR/attendance + bridge
Phases 5,7,8,10 --> Phase 12: dispatch + NPD
Phases 4,5 --> Phase 13: frontend structure/UX (incremental alongside modules)
Phases 5,7-12 --> Phase 14: documents + integrations
All module/release gates --> Phase 15: CI, operations, onboarding, pilot
```

Modules can be developed in parallel only after shared schema/permission/configuration
contracts are stable. Production readiness still requires phase 15 even if individual
module APIs are implemented.

## 4. Detailed implementation phases

### Phase 1 - Verified schema inventory

**Status:** next. **Prerequisites:** access to an authorized development clone or a
schema-only export; no production writes.

**Work**
1. Export actual tables, columns/types/defaults, constraints, indexes, policies,
   triggers, functions, extensions, and Auth references without business rows/secrets.
2. Inventory every Supabase read/write in frontend and bridge; record owning module,
   dependent tables, and multi-step workflows.
3. Compare deployed DDL with `database/legacy/`, the schema reference, and Prisma.
4. Resolve WIP `stage`, quantity type, source FK, uniqueness, defaults and cascades.
5. Confirm text machine identifiers and quantity/unit semantics against real records
   using anonymized fixtures. Do not silently coerce or truncate decimal values.
6. Record migration conflicts and business decisions in current documentation.

**Acceptance:** a reviewed schema inventory covers every active module; every missing
table is explicitly identified; Prisma differences are explained. No migrations applied.
If DDL is unavailable, stop schema-dependent implementation and request that input.

**Suggested commit:** `docs(db): inventory deployed schema and migration gaps`

### Phase 2 - Database baseline and integration test harness

**Prerequisites:** phase 1.

**Work**
1. Reconcile Prisma models with verified DDL, including WIP and dependent production
   tables. Keep legacy SQL untouched for provenance.
2. Establish the initial migration baseline using the existing database's actual state.
   Account explicitly for RLS/functions/triggers not modeled by Prisma.
3. Separate safe schema creation from company fixtures, legacy backfills, and test seeds.
4. Add an isolated PostgreSQL integration-test setup with minimal Auth-reference fixtures.
   Never permit the test runner to reset a non-test company database.
5. Test both a clean install and baselining/upgrading an existing clone.
6. Document backup/restore, migration application, and failure recovery.

**Acceptance:** empty database builds reproducibly; an existing clone retains its data;
ORM queries match types/nullability; real transaction rollback tests pass. No destructive
reset shortcut or guessed WIP model.

**Suggested commit:** `feat(db): baseline verified schema and add integration tests`

### Phase 3 - Production report and WIP integrity

**Prerequisites:** phases 1-2; resolve quantity/unit business decisions first.

**Work**
1. Model quantity units explicitly. Decide precision/rounding and whether fields must
   remain integers or migrate to decimal. Plan backward-compatible historical conversion.
2. Enforce server-side nonnegative quantities, production rate/hours constraints,
   reason requirements, master references, and stock checks as agreed business rules.
3. Calculate derived hours/utilization on the server and reconcile old records.
4. Replace provisional WIP SQL with verified model operations where appropriate.
5. Add concurrency control for report edits and WIP consumption; prevent lost updates,
   duplicate primary batches, and negative stock. Choose locks/versioning based on DDL.
6. Define restrictions/reversals for edits to consumed production, part changes, deletion,
   missing WIP, and zero quantities. Do not rewrite downstream history silently.
7. Define retry/idempotency behavior, prevent duplicate form submissions, and distinguish
   immutable creator metadata from last editor/audit metadata.
8. Add visible loading/error/retry states for all migrated report consumers.

**Acceptance:** real database tests cover rollback on WIP failure, simultaneous edits,
consumption vs. reduction, duplicate retries, edit/delete after consumption, and
quantity precision. Existing date/shift filters and OEE/export outputs remain correct.

**Suggested commit:** `fix(production): enforce transactional WIP and quantity invariants`

### Phase 4 - API structure, permissions, and shared contracts

**Prerequisites:** phases 2-3.

**Work**
1. Extract cohesive production routes/schemas/services from the growing `app.ts`;
   keep app construction injectable for tests. Avoid a generic abstraction framework.
2. Centralize verified identity, approval/role checks, and explicit permission mappings.
   Remove implicit privilege defaults only with an agreed migration and compatibility plan.
3. Define consistent validation/error envelopes with request IDs and safe logging.
4. Add typed request/response contracts and generated API documentation when stable;
   migrate the frontend client without breaking current snake_case consumers.
5. Introduce bounded pagination with a compatibility rollout and consistent ordering.
6. Configure allowed origins, request limits, and rate limiting according to deployment.
7. Define API access for bridge/system integrations separately from interactive users.

**Acceptance:** every route has permitted/forbidden/unapproved/expired-session tests;
errors are actionable without sensitive data; pagination preserves totals/exports;
existing public contracts are maintained or explicitly versioned.

**Suggested commit:** `refactor(api): establish domain routes and permission contracts`

### Phase 5 - Company configuration and administrator setup

**Prerequisites:** phases 2 and 4.

**Work**
1. Define validated per-deployment company profile: name/logo, addresses, contact,
   tax identifiers, timezone, locale, currency, financial year, document numbering.
2. Separate public settings from server-only credentials. Never return integration
   secrets to the frontend or put them in `VITE_` variables.
3. Define enabled modules/permissions and configurable shifts/rules without hard-coded
   branching by company name.
4. Add authenticated configuration read/admin-update paths and a settings UI.
5. Replace remaining embedded company strings and URLs in active flows and templates.
6. Provide an idempotent administrator/bootstrap procedure after schema baseline;
   replace the legacy approval helper and company-specific RLS assumptions.
7. Decide how configuration changes are validated, audited, cached, and applied.

**Acceptance:** two independent test deployments show different profiles, policies,
and numbering; no cross-deployment settings/data leak; invalid settings are rejected;
admin setup works without editing source or shipping credentials.

**Suggested commit:** `feat(config): add deployment-specific company settings`

### Phase 6 - Admin and master-data APIs

**Prerequisites:** phases 2 and 4; use phase 5 configuration for company-specific rules.

**Work**
1. Migrate machines, operators, parts, reasons, remarks, suppliers/items as needed by
   dependent workflows, with explicit ownership between admin and department APIs.
2. Migrate approval and role-management operations to the API.
3. Validate references and uniqueness; prohibit deleting masters still used by history
   or introduce an agreed inactive/archive lifecycle.
4. Move admin screens off direct writes and standardize search/loading/error states.
5. Test role changes, revocation, and historical-report compatibility.

**Acceptance:** unauthorized master changes fail; referenced data is not orphaned;
admin/master screens use API operations; denied/revoked accounts cannot write.

**Suggested commit:** `feat(admin): migrate access and master data to API`

### Phase 7 - Secondary production and quality pipeline

**Prerequisites:** phases 3, 4, 6; configuration contract from phase 5.

**Work**
1. Trace `ProductionSecOpsTab` through WIP consumption, secondary output, and automatic
   visual-inspection creation; define stage transitions and edit/reversal rules.
2. Implement one transaction for input allocation/consumption, secondary report/output,
   and next inspection entry. Enforce FIFO/stage rules as confirmed by business owners.
3. Migrate inspection, rejection/rework, and production-quality writes with explicit states.
4. Prevent concurrent consumers from overspending the same batch.
5. Migrate screens without duplicating direct Supabase side effects.

**Acceptance:** production -> secondary stages -> inspection is exercised end-to-end;
failure at any step rolls back; retries do not duplicate inspection/output; edits and
rework preserve stock; concurrent insufficient-stock attempts return explicit conflicts.

**Suggested commit:** `feat(production): migrate secondary and quality transactions`

### Phase 8 - Inventory and store consistency

**Prerequisites:** phases 3-7.

**Work**
1. Define inventory source of truth: movements and balances, units/conversions,
   requisitions/returns, WIP and finished-goods transitions.
2. Replace browser aggregation of limited report lists with validated backend queries.
3. Migrate requisition approval/issue, returns, consumption, and finished-goods operations.
4. Introduce reconciliations/backfills with auditable reports rather than silent repairs.
5. Add server-side stock availability and atomic issue/return transitions.

**Acceptance:** reconciliation totals match reviewed fixtures across screens; tests
cover partial issue/return, rejection, unit conversion, duplicate approval, and
concurrent stock requests. Reports exceeding old 500/1500 row caps remain accurate.

**Suggested commit:** `feat(inventory): centralize stock movements and store workflows`

### Phase 9 - Purchase and goods receipt

**Prerequisites:** phases 4-6 and 8.

**Work**
1. Migrate suppliers, items, PO lifecycle, amendments/approvals, receipt and invoice links.
2. Define state transitions for partial/excess receipts, cancellation, and amendments.
3. Save GRN lines, stock effects, and downstream quality/accounting references atomically.
4. Validate prices, quantities, units, taxes, and company-specific numbering.
5. Preserve existing approval roles and audit the actor for every transition.

**Acceptance:** partial/excess/duplicate GRNs and cancellations cannot corrupt stock
or invoice matching; existing purchase documents and statuses remain readable.

**Suggested commit:** `feat(purchase): migrate PO and GRN workflows to API`

### Phase 10 - Accounts and financial controls

**Prerequisites:** phases 4-6, 8-9.

**Work**
1. Validate financial schema and accounting rules with domain owners before changes.
2. Migrate ledgers, invoices/bills, vouchers, payments/advances, customer POs, and reconciliation.
3. Use decimal money/explicit currency rounding; enforce posting balance and lifecycle rules.
4. Add period locks, approval controls, duplicate-reference checks, and audit trails.
5. Define reversals/corrections instead of destructive edits to posted entries.
6. Reconcile supplier/customer outstanding balances and three-way matching.

**Acceptance:** reviewed fixtures balance; partial payments, credits, advances, reversals,
and concurrent posting are tested; historical totals agree before/after migration.

**Suggested commit:** `feat(accounts): migrate validated financial workflows`

### Phase 11 - HR, attendance, payroll, and bridge

**Prerequisites:** phases 2, 4-6.

**Work**
1. Reconcile the differing archived attendance proposals with actual approved policy.
2. Make shift rules, breaks, overtime, grace, holidays, rounding, and timezone explicit
   company configuration. Define effective dates for policy changes.
3. Extract a tested calculation boundary; compare frontend/bridge/payroll results.
4. Migrate employee, shift override, leave, manual adjustment, and payroll APIs.
5. Preserve manual corrections and lock approved payroll periods; audit sensitive changes.
6. Give bridge ingestion a scoped identity, deduplication, retry, and observability.
7. Isolate notification failures from attendance persistence with a documented retry path.

**Acceptance:** overnight shifts, missing/multiple punches, holidays, overrides,
retroactive changes, and duplicate bridge uploads have deterministic tests; approved
payroll is not silently recalculated under new rules.

**Suggested commit:** `feat(hr): migrate configurable attendance and payroll workflows`

### Phase 12 - Dispatch, sales linkage, and NPD

**Prerequisites:** phases 5, 7-8, 10.

**Work**
1. Migrate dispatch allocation/confirmation and sale-document/finished-stock linkage.
2. Enforce available-to-dispatch quantities, partial fulfillment and cancellation rules.
3. Migrate NPD plans, Gantt data, remarks and permissions without overengineering a
   general project-management system.
4. Test historical dispatch and customer-document references.

**Acceptance:** simultaneous dispatches cannot overallocate stock; cancellation restores
only the correct balance; dispatch/billing quantities reconcile; NPD round-trips via API.

**Suggested commit:** `feat(operations): migrate dispatch and NPD APIs`

### Phase 13 - Frontend modularity and UX hardening

**Prerequisites:** phases 4-5; progress incrementally with each migrated domain.

**Work**
1. Extract feature modules from large layouts; separate data loading, domain calculations,
   forms, and presentation while preserving current navigation.
2. Adopt shared API contracts/types per migrated feature instead of a simultaneous
   whole-app TypeScript rewrite.
3. Standardize loading, empty, forbidden, validation, retry, and expired-session states.
4. Eliminate direct browser database calls only for fully migrated workflows.
5. Resolve lint violations in touched features, improve keyboard/form accessibility,
   and lazy-load department modules to address bundle size.
6. Add focused component tests and critical browser journeys.

**Acceptance:** module builds/tests/lint pass; saved tabs/navigation remain usable;
API errors are visible rather than success-shaped empty data; measured bundle behavior
improves without breaking exports or protected navigation.

**Suggested commit:** `refactor(frontend): modularize migrated features and async UX`

### Phase 14 - Documents and integration reliability

**Prerequisites:** phase 5 and the domain phases whose documents/integrations are changed.

**Work**
1. Centralize company headers, addresses, tax details, numbering and locale in
   Excel/PDF/print templates without losing required legacy fields.
2. Reconcile duplicate browser/backend export paths; retain expected downloads.
3. Add validated server-side integration settings for Telegram and any approved
   accounting/export integration. Do not assume Tally connectivity already exists.
4. Define retries, idempotency, delivery visibility, and failure recovery.
5. Add job/outbox infrastructure only if confirmed workflows need it.

**Acceptance:** two company profiles generate correct documents; integrations do not
expose secrets; failure/retry does not duplicate business transactions; export values
and formatting are checked against approved fixtures.

**Suggested commit:** `feat(integrations): configure documents and reliable delivery`

### Phase 15 - Release engineering, onboarding, and pilot

**Prerequisites:** all required module phases and their integration gates.

**Work**
1. Add CI for package installs, type checking, lint, unit/integration tests, and builds.
   Address dependency findings with reviewed upgrades, not blind forced fixes.
2. Add container/deployment configuration if required by the chosen hosting platform.
3. Define readiness vs. liveness, safe logs, monitoring, alerts, backups, restore drills,
   and migration deployment sequencing.
4. Review end-to-end permissions, RLS left for browser/bridge access, secrets, CORS,
   and audit retention before opening a new company deployment.
5. Provision two isolated company environments from the documented baseline/config.
6. Run a pilot with representative production, inventory, purchase, quality, HR,
   accounts, and dispatch data. Reconcile balances and get business sign-off.
7. Publish operator/admin runbooks, rollback procedures, and a release checklist.

**Acceptance:** clean onboarding is reproducible without source edits or legacy SQL
guesswork; isolation and restore are demonstrated; required end-to-end journeys pass;
pilot owners approve reconciled outputs; no unresolved release-blocking integrity issue.

**Suggested commit:** `chore(release): automate validation and company onboarding`

## 5. Next-session restart checklist

1. Read this plan, [architecture](../ARCHITECTURE.md), [API contract](../API.md), and
   [database notes](../../erp/database/README.md).
2. Run `git status --short` and inspect current changes. Do not assume the previous
   batch was committed or overwrite another contributor's edits.
3. Run the package checks below to establish the actual baseline.
4. Obtain the phase 1 schema export/development clone. Do not request credentials
   in chat or infer WIP DDL from form code.
5. Start with **phase 1**, then **phase 2**; only start **phase 3** after types,
   constraints, and quantity rules are verified.
6. If database access is blocked, do independent documentation or test-fixture work
   with explicitly mocked assumptions; mark dependent implementation blocked.
7. Do not migrate secondary writes or add more stock mutations on provisional schema.

### Validation commands

Run from the repository root after installing each package's locked dependencies:

```bash
npm --prefix erp/backend test
npm --prefix erp/backend run build
npm --prefix erp/frontend test
npm --prefix erp/frontend run build
npm --prefix erp/frontend run lint
git diff --check
```

For Prisma syntax validation, use a configured local/test `DATABASE_URL` with
`npm --prefix erp/backend run prisma:validate`. This is not a live schema check.
Add real-database tests in phase 2; they are not currently an available npm script.

### Manual smoke journeys after domain changes

- Valid/expired/unapproved logins; role denial; configured admin access.
- Create/edit a primary report; verify one matching WIP effect and date/unit fidelity.
- Primary -> secondary -> inspection -> finished stock -> dispatch.
- Requisition/issue/return and purchase -> receipt -> quality -> invoice/payment.
- Overnight attendance -> manual adjustment -> payroll -> notification failure/retry.
- Exports and company profile differences in two isolated deployments.

Use a development database, never production fixtures. Record actual outcomes rather
than treating a successful frontend build as proof of business correctness.

## 6. Handoff discipline after each batch

- Mark each phase as implemented, verified, partial, or blocked; include the reason.
- List changed APIs, schema/config requirements, behavior changes, and compatibility.
- Record exact test commands/results and distinguish mocked, integration, and manual tests.
- List unresolved decisions and the **next concrete task**, with required inputs.
- Update setup/API docs in the same batch as the implementation.
- Provide one suggested commit per completed phase; do not create commits automatically.
- Keep secrets, live database rows, generated artifacts, and private exports out of Git.

Cleanup/documentation commit suggestion for this batch:

`chore(erp): organize legacy assets and document refactoring roadmap`
