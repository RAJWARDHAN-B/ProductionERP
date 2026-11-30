# ProductionERP documentation

Manufacturing ERP originally built for Gabril Industries, now being adapted for
separate company deployments. The target architecture is React/Vite + TypeScript
Fastify + Prisma/PostgreSQL, retaining Supabase Auth. Most modules are still on
direct browser-to-Supabase access; this is an incremental migration, not a finished
generic ERP.

## Resume work

Read the [implementation plan](./plans/ERP_REFACTOR_PLAN.md) first. It records
completed foundations, unverified work, dependencies, phase acceptance criteria,
suggested commits, and a checklist for the next session.

Current engineering documentation:

- [Setup and deployment](./SETUP_GUIDE.md)
- [Architecture and migration boundary](./ARCHITECTURE.md)
- [API contract and current limitations](./API.md)
- [Database safety and missing baseline](../erp/database/README.md)

The module guides below describe existing workflows and may contain historical
company assumptions. They are not evidence of live schema or release readiness.

---

## Documentation Map

| Document | Description |
|----------|-------------|
| [PROJECT_OVERVIEW.md](./PROJECT_OVERVIEW.md) | Architecture, tech stack, modules, auth flow, deployment |
| [MODULE_PRODUCTION.md](./MODULE_PRODUCTION.md) | Production reporting, OEE, secondary operations, material tracking |
| [MODULE_PURCHASE.md](./MODULE_PURCHASE.md) | Purchase orders, GRN, supplier & item master |
| [MODULE_ACCOUNTS.md](./MODULE_ACCOUNTS.md) | Ledgers, vouchers, billing, debtors/creditors, payroll integration |
| [MODULE_HR.md](./MODULE_HR.md) | Employee master, attendance, shifts, leaves, payroll |
| [MODULE_QUALITY.md](./MODULE_QUALITY.md) | Incoming inspection, rejection pipeline, supplier QA |
| [MODULE_STORE.md](./MODULE_STORE.md) | Raw material, finished goods, requisitions, returns |
| [MODULE_ADMIN.md](./MODULE_ADMIN.md) | User access, analytics, master data management |
| [MODULE_DISPATCH.md](./MODULE_DISPATCH.md) | Dispatch management layout |
| [NPD](./MODULE_DISPATCH.md#module-npd-new-product-development) | New Product Development Gantt & remarks |
| [ESSL_BRIDGE.md](./ESSL_BRIDGE.md) | Biometric attendance bridge (eSSL → Supabase) |
| [SPC_TOOL.md](./SPC_TOOL.md) | Statistical Process Control desktop app |
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Historical schema reference; not a verified full baseline |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | UI/UX patterns, theme colors, component conventions |
| [SETUP_GUIDE.md](./SETUP_GUIDE.md) | End-to-end environment setup and deployment guide |

### Additional guides and historical plans

- [Accounts user guide](./Accounts_Module_Documentation.md)
- [Tally Prime integration notes](./Tally_Prime_Integration_Documentation.md)
- [Accounts and purchase implementation plan](./plans/accounts_purchase_implementation_plan.md)
- [Purchase flow implementation plan](./plans/purchase_flow_implementation_plan.md)
- [Attendance implementation plan](./plans/attendance_implementation.md)
- [Python attendance bridge plan](./plans/att_implement_py.md)
- [Accounts phase 1 walkthrough](./walkthroughs/walkthrough_accounts_phase1.md)
- [Accounts phase 2 walkthrough](./walkthroughs/walkthrough_accounts_phase2.md)
- [Archived ERP notes](./archive/erp/README.md) - design notes, attendance proposals,
  accounts roadmap, old implementation plan, and todo list moved from `erp/`

The plans and walkthroughs describe work at the time they were written and
may not reflect the current implementation.

---

## Quick Reference

### Roles & Portals

| Role | Layout Component | Theme Color |
|------|-----------------|-------------|
| `admin` (configured administrator) | `AdminPanel` | Emerald |
| `production` / `material` | `ProductionLayout` | Indigo |
| `purchase` | `PurchaseLayout` | Cyan |
| `accounts` | `AccountsLayout` | Teal |
| `store` | `StoreLayout` | Amber |
| `quality` | `QualityLayout` | Rose/Red |
| `hr` | `HrLayout` | Pink |
| `dispatch` | `DispatchLayout` | Purple |
| `npd` | `NpdLayout` | Orange |

### Key External Services

- **Supabase** — PostgreSQL database + Auth + RLS policies
- **Telegram Bot** — HR/admin notifications for manual attendance
- **eSSL eTimeTrackLite** — Biometric punch device (ZK protocol, port 4370)
- **Vercel** — Frontend deployment (`gabrildpr.vercel.app`)

---

*Generated: November 2026*

