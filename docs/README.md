# Gabril ERP — Project Documentation Index

> **Company:** Gabril Industries Pvt. Ltd.  
> **System:** Manufacturing Execution System (MES) / ERP Portal  
> **Stack:** React + Vite, Supabase (PostgreSQL + Auth), Node.js, Python  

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
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | Full database schema reference |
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

The plans and walkthroughs describe work at the time they were written and
may not reflect the current implementation.

---

## Quick Reference

### Roles & Portals

| Role | Layout Component | Theme Color |
|------|-----------------|-------------|
| `admin` (admin@gabril.com) | `AdminPanel` | Emerald |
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

