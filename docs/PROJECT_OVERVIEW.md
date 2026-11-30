# Project Overview — Gabril Industries ERP

## What This Is

Gabril Industries ERP is a **Manufacturing Execution System (MES)** built as a web application to digitize factory operations. It covers production reporting, HR/attendance, purchase & procurement, quality control, store/inventory, accounts, dispatch, and new product development — all behind role-based access control.

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser (React SPA)                       │
│  Login → role check → route to department Layout component       │
│  Layouts: Production | Purchase | Accounts | Store | Quality     │
│           HR | Dispatch | NPD | AdminPanel                       │
└───────────────────┬─────────────────────────────────────────────┘
                    │  Supabase JS SDK (REST + Realtime)
┌───────────────────▼─────────────────────────────────────────────┐
│                     Supabase (BaaS)                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────────────────┐  │
│  │ Auth     │  │ PostgreSQL│  │ Row Level Security (RLS)     │  │
│  │ (JWT)    │  │ Database  │  │ Policies per table           │  │
│  └──────────┘  └──────────┘  └──────────────────────────────┘  │
└───────────────────┬─────────────────────────────────────────────┘
                    │
        ┌───────────┴───────────┐
        │                       │
┌───────▼────────┐   ┌──────────▼──────────────┐
│  Fastify API   │   │  Python (eSSL Bridge)    │
│  + Prisma      │   │  bridge.py               │
│  (port 5000)   │   │  Runs on factory LAN PC  │
│  - Excel export│   │  - Reads biometric device│
│  - Telegram    │   │  - Pushes to Supabase    │
│    notify      │   │  - Runs every 12 h       │
└────────────────┘   └─────────────────────────┘
```

---

## Technology Stack

| Layer | Technology | Version / Notes |
|-------|-----------|-----------------|
| Frontend framework | React | 19+, with Vite bundler |
| Styling | Tailwind CSS | v4 |
| Icons | Lucide React | v0.577+ |
| Routing | React Router DOM | v7 |
| Date utilities | date-fns | v4 |
| Utilities | Lodash | v4 |
| Database / Auth | Supabase | PostgreSQL 15, JWT auth |
| Backend (Excel/Notify) | Node.js + Fastify + Prisma | Node 20+, port 5000 |
| Excel generation | ExcelJS | v4+ |
| Biometric bridge | Python 3.10+ | pyzk, supabase-py, schedule |
| SPC tool | Python 3 (Tkinter) | numpy, pandas, matplotlib, reportlab |
| Deployment | Vercel (frontend) | gabrildpr.vercel.app |

---

## Repository Structure

```
ProductionERP/
├── erp/                           ← Main ERP web app
│   ├── frontend/                  ← React (Vite) SPA
│   │   ├── src/
│   │   │   ├── App.jsx            ← Auth + role-based routing
│   │   │   ├── supabaseClient.js  ← Supabase SDK initializer
│   │   │   └── components/
│   │   │       ├── AdminPanel.jsx
│   │   │       ├── ProductionLayout.jsx
│   │   │       ├── PurchaseLayout.jsx
│   │   │       ├── AccountsLayout.jsx
│   │   │       ├── StoreLayout.jsx
│   │   │       ├── QualityLayout.jsx
│   │   │       ├── HrLayout.jsx
│   │   │       ├── DispatchLayout.jsx
│   │   │       ├── NpdLayout.jsx
│   │   │       ├── accounts/      ← Accounts sub-components
│   │   │       ├── admin/         ← Admin sub-components
│   │   │       ├── hr/            ← HR sub-components
│   │   │       ├── npd/           ← NPD sub-components
│   │   │       ├── production/    ← Production sub-components
│   │   │       ├── purchase/      ← Purchase sub-components
│   │   │       ├── quality/       ← Quality sub-components
│   │   │       └── store/         ← Store sub-components
│   │   └── package.json
│   ├── backend/
│   │   ├── src/                   ← Typed Fastify API
│   │   ├── prisma/schema.prisma   ← Incremental models for existing tables
│   │   └── package.json
│   ├── supabase.sql               ← Base schema (production_reports)
│   ├── purchase_accounts_schema.sql
│   ├── quality_schema.sql
│   ├── admin_schema.sql
│   ├── dispatch_schema.sql
│   ├── inspection_schema.sql
│   ├── material_requisition_schema.sql
│   └── sale_bills_schema.sql
│
├── essl-bridge/                   ← Biometric attendance sync
│   ├── bridge.py                  ← Python ZK-protocol bridge (primary)
│   ├── bridge.js                  ← Node.js MySQL bridge (legacy)
│   ├── recalculate_attendance.py  ← Offline recalculation utility
│   └── .env.example
│
├── spc/                           ← Statistical Process Control tool
│   └── spc.py                     ← Tkinter desktop application
│
├── pythonproject/                 ← Legacy/utility Python scripts
│   └── dpr.py                     ← Daily production report automation
│
├── references/                    ← Business reference documents (PDFs, Excel)
│
├── archive/                       ← Preserved project ZIP and source backup
│
└── docs/                          ← This documentation directory
```

The backend migration is incremental: Prisma currently models `production_reports`
and `user_approvals` for the Excel and attendance-notification endpoints. Those API
routes validate Supabase access tokens and approved roles; most ERP modules still
access Supabase from the browser. A complete schema baseline and migration are still
required before broader backend adoption. The frontend administrator identity is now
build-time configurable; additional company-specific assumptions remain in other modules.

---

## Authentication & Authorization Flow

```
User visits app
      │
      ▼
┌─────────────┐    No session    ┌─────────────────────┐
│  App.jsx    │ ──────────────► │  Auth component      │
│ checkSession│                  │  Login / Sign-up     │
└─────────────┘                  └──────────┬──────────┘
      │ Session found                        │
      ▼                                      │ signInWithPassword()
┌─────────────────────────────┐              │
│ handleSessionChange()        │◄─────────────┘
│                              │
│ 1. admin@gabril.com?         │──► AdminPanel (bypasses DB check)
│ 2. Query user_approvals      │
│    .is_approved + .role      │
│ 3. Not approved? → signOut() │
│ 4. Route by role:            │
│    production/material →     │──► ProductionLayout
│    purchase        →         │──► PurchaseLayout
│    accounts        →         │──► AccountsLayout
│    store           →         │──► StoreLayout
│    quality         →         │──► QualityLayout
│    hr              →         │──► HrLayout
│    dispatch        →         │──► DispatchLayout
│    npd             →         │──► NpdLayout
└─────────────────────────────┘
```

### User Approval Workflow
1. New user clicks **"Authorized Personnel Sign Up"**
2. Account is created in Supabase Auth
3. A record is inserted in `user_approvals` with `is_approved = false`
4. Admin logs in → **Admin Panel → User Access tab** → approves user and assigns role
5. User can now log in and sees their department portal

---

## Environment Variables

### Frontend (`erp/frontend/.env`)
```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_API_URL=http://localhost:5000
```

### Backend (`erp/backend/.env`)
```env
PORT=5000
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
TELEGRAM_BOT_TOKEN=your-bot-token
```

### eSSL Bridge (`essl-bridge/.env`)
```env
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key
ESSL_DEVICE_IP=192.168.1.xxx
ESSL_DEVICE_PORT=4370
POLL_INTERVAL_HOURS=12
```

---

## Running the Application

### Development Mode

```bash
# 1. Start backend API
cd erp/backend
npm install
npm start
# → Listening on http://localhost:5000

# 2. Start frontend
cd erp/frontend
npm install
npm run dev
# → http://localhost:5173

# 3. (Optional) Start eSSL bridge on factory LAN machine
cd essl-bridge
pip install pyzk supabase python-dotenv schedule
python bridge.py
```

### Production (Vercel)
- Frontend is deployed to Vercel automatically on push.
- Backend runs separately (e.g., Railway, Render, or on-premises).
- eSSL bridge runs as a Windows Task Scheduler job on the factory server.

---

## Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Supabase as backend | Instant PostgreSQL + Auth + RLS without custom backend for most features |
| Role-based routing in SPA | Simple single-domain deployment; roles are enforced via `user_approvals` table |
| Node.js backend only for Excel + Telegram | ExcelJS requires server-side streaming; Telegram token must stay server-side |
| Python for biometric bridge | `pyzk` library provides reliable ZK protocol support; runs silently on factory PC |
| Tailwind CSS v4 | Utility-first; each department gets its own theme color via Tailwind classes |
| `localStorage` for tab persistence | Users return to the same tab after navigation/refresh without server round-trip |

