# Setup & Deployment Guide

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 20.19+ or 22.12+ | Frontend (Vite) + Backend (Fastify, Prisma) |
| npm | 9+ | Package management |
| Python | 3.10+ | eSSL bridge |
| pip | Latest | Python package management |
| Supabase account | — | Database, Auth, Storage |

---

## 1. Supabase Setup

Each company should have its own deployment and Supabase project, including
separate authentication, database, and service credentials. This application
does not currently implement shared-database tenant isolation.

> [!WARNING]
> The branding settings below only configure the login page, portal headers,
> browser title, and favicon. The application still contains company-specific
> administrator logic, document details, exports, and integration URLs. Do not
> deploy it for another company until those workflows and the database access
> policies have been reviewed and made configurable.

### 1.1 Create Project
1. Go to [supabase.com](https://supabase.com) and create a new project
2. Note your **Project URL** and **Anon Key** (Settings → API)
3. Note your **Service Role Key** (Settings → API → `service_role`)

### 1.2 Run Database Migrations
In Supabase SQL Editor, run these files **in order**:

```
1. supabase.sql                      ← production_reports, user_approvals
2. admin_schema.sql                  ← machines, parts, operators, why_reasons
3. admin_dropdowns_schema.sql        ← dropdown master data
4. purchase_accounts_schema.sql      ← suppliers, purchase_orders, grn, accounts tables
5. quality_schema.sql                ← quality tables
6. inspection_schema.sql             ← inspection_reports
7. material_requisition_schema.sql   ← store/MRN tables
8. dispatch_schema.sql               ← dispatch tables
9. sale_bills_schema.sql             ← customer POs, sale bills
10. seed_ledger_groups.sql           ← Accounts ledger group seed data
11. add_telegram_chat_id.sql         ← adds telegram_chat_id to user_approvals
12. attendance_late_early_migration.sql ← adds late_mins/early_mins to attendance_daily
13. shift_overrides_migration.sql    ← employee_shift_overrides table
```

> [!WARNING]
> Run these in order — later files reference tables created by earlier ones.

### 1.3 Enable Authentication
1. Supabase Dashboard → Authentication → Providers
2. Enable **Email** provider
3. For development: disable "Email Confirmations" (users can log in without email verification)
4. For production: enable email confirmations

### 1.4 Create Admin User
1. Supabase Dashboard → Authentication → Users → Add User
2. Set the email and a strong password for the company's administrator
3. Configure the same email as `VITE_ADMIN_EMAIL` in the frontend and `ADMIN_EMAIL` in the backend

If either setting is blank or they do not match, the frontend and backend may disagree
about which account is the administrator. `VITE_ADMIN_EMAIL` is public build-time
configuration, not a credential; access still requires a valid Supabase login.

---

## 2. Frontend Setup

```bash
cd erp/frontend

# Install dependencies
npm install

# Create environment file
cp ../env.example .env
```

Edit `frontend/.env`:
```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
VITE_API_URL=http://localhost:5000
VITE_ADMIN_EMAIL=admin@example.com
VITE_COMPANY_NAME=Gabril Industries
VITE_COMPANY_LOGO_URL=/GABRIL-LOGO-removebg.png
VITE_COMPANY_FAVICON_URL=/Gab-icon.png
```

For a different deployment, set the three branding variables and place the
referenced image files in `frontend/public/` (or use accessible image URLs).
They are public, build-time Vite settings: rebuild and redeploy after changes.
Omitting them retains the existing Gabril branding. Do not put service-role keys
or other secrets in `VITE_` variables.

### Run in Development
```bash
npm run dev
# → http://localhost:5173
```

### Build for Production
```bash
npm run build
# Output: frontend/dist/
```

---

## 3. Backend API Setup

```bash
cd erp/backend

# Install dependencies
npm install

# Create environment file
```

Create `backend/.env`:
```env
PORT=5000
DATABASE_URL=postgresql://postgres:your-database-password@your-project-host:5432/postgres
COMPANY_NAME=Your Company
ADMIN_EMAIL=admin@example.com
COMPANY_PORTAL_URL=https://erp.example.com
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_KEY=your-service-role-key-here
TELEGRAM_BOT_TOKEN=your-telegram-bot-token
```

Set `ADMIN_EMAIL` to the company's administrator email. The backend validates every
protected request's Supabase access token, then checks the account's approval and role
in `user_approvals`. `ADMIN_EMAIL` receives the admin role after token verification.
The frontend admin identity is configurable through `VITE_ADMIN_EMAIL`; keep it aligned
with the backend setting.

### Run Backend
```bash
npm run dev
# → http://localhost:5000

npm test
npm run build
npm start
# → http://localhost:5000
```

The backend uses Prisma to access the existing `production_reports` and `user_approvals`
tables. Set `DATABASE_URL` to the company's PostgreSQL connection string; it is distinct
from the Supabase URL and API keys. Existing Supabase SQL remains the source of truth
while the schema is being introspected and migrated incrementally. Do not run a Prisma
schema migration against an existing company database until its complete schema has been
introspected and baselined.

The frontend uses the authenticated backend API for production-report reads, creates,
updates, and deletes. Creating or updating a primary production report also adjusts its
primary WIP queue entry in the same database transaction. Secondary-operation WIP
consumption and secondary report writes still use Supabase directly.

### API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/production-reports` | Authenticated report list; supports `date`, `start_date`/`end_date`, `shift`, and `limit` (maximum 5000) |
| `POST` | `/production-reports` | Create production report and primary WIP entry transactionally; production/admin |
| `PUT` | `/production-reports/:id` | Update production report and reconcile primary WIP transactionally; production/admin |
| `DELETE` | `/production-reports/:id` | Production/admin report deletion |
| `GET` | `/export-excel` | Production/admin export; requires a Supabase bearer token |
| `POST` | `/notify-manual-attendance` | HR/admin Telegram alert; requires a Supabase bearer token |
| `GET` | `/health` | Public API liveness check |

The report list requires a valid Supabase bearer token and an approved account with a
production, material, purchase, accounts, store, quality, HR, dispatch, or NPD role;
the configured administrator is also allowed. A single `date` filter cannot be combined
with a date range. If `limit` is omitted, the endpoint returns all matching reports to
preserve existing screen behavior.

---

## 4. eSSL Bridge Setup

### 4.1 On the Factory LAN PC

```bash
cd essl-bridge

# Create virtual environment
python -m venv venv
venv\Scripts\activate   # Windows

# Install dependencies
pip install pyzk supabase python-dotenv schedule
```

Create `essl-bridge/.env` (copy from `.env.example`):
```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key-here
ESSL_DEVICE_IP=192.168.1.xxx       # Find this in eSSL admin panel
ESSL_DEVICE_PORT=4370
POLL_INTERVAL_HOURS=12
```

### 4.2 Find Device IP
1. Open eSSL eTimeTrackLite software
2. Device Management → Check the device's IP address
3. Or: check your router's DHCP table for the device's MAC

### 4.3 Test Connection
```bash
python -c "from zk import ZK; z=ZK('192.168.1.xxx'); c=z.connect(); print('OK'); c.disconnect()"
```

### 4.4 Run Bridge
```bash
# Interactive (shows console output)
python bridge.py

# Silent (no console window) — via Windows Task Scheduler
pythonw.exe bridge.py
```

### 4.5 Windows Task Scheduler (Recommended)
1. Open Task Scheduler → Create Basic Task
2. Trigger: At system startup (or at log on)
3. Action: Start program
   - Program: `C:\path\to\essl-bridge\venv\Scripts\pythonw.exe`
   - Arguments: `bridge.py`
   - Start in: `C:\path\to\essl-bridge\`

Alternatively, double-click `start_bridge.bat` for a simple launcher.

---

## 5. SPC Tool Setup

```bash
cd spc
python -m venv venv
venv\Scripts\activate

pip install numpy pandas matplotlib reportlab scipy
python spc.py
```

---

## 6. Telegram Bot Setup (for HR notifications)

1. Open Telegram, search for `@BotFather`
2. Send `/newbot`, follow prompts, get the **Bot Token**
3. Add token to `backend/.env` as `TELEGRAM_BOT_TOKEN`
4. Each HR/admin user must:
   - Find their Telegram **Chat ID** (use `@userinfobot`)
   - Admin enters this in Admin Panel → User Access → `telegram_chat_id` field

---

## 7. Production Deployment

### Frontend (Vercel — Recommended)

```bash
# Install Vercel CLI
npm i -g vercel

cd erp/frontend
vercel --prod
```

Set environment variables in Vercel Dashboard → Project Settings → Environment Variables:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_API_URL` → your backend URL (e.g., Railway URL)
- `VITE_ADMIN_EMAIL` → administrator email; must match backend `ADMIN_EMAIL`
- `VITE_COMPANY_NAME`, `VITE_COMPANY_LOGO_URL`, `VITE_COMPANY_FAVICON_URL` → optional UI branding

### Backend (Railway / Render)

Deploy `erp/backend/` as a Node.js service. Set environment variables on the platform.

### eSSL Bridge
Always runs **on the factory LAN** — cannot be deployed to cloud (needs LAN access to biometric device).

---

## 8. Environment Variable Reference

| Variable | Used In | Description |
|----------|---------|-------------|
| `VITE_SUPABASE_URL` | Frontend | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Frontend | Supabase public (anon) key |
| `VITE_API_URL` | Frontend | Backend API base URL |
| `VITE_ADMIN_EMAIL` | Frontend | Company administrator identity used for the Admin Panel |
| `PORT` | Backend | Fastify server port (default 5000) |
| `DATABASE_URL` | Backend | PostgreSQL connection string used by Prisma |
| `COMPANY_NAME` | Backend | Company name displayed in the production export |
| `ADMIN_EMAIL` | Backend | Administrator override and Telegram recipient; match `VITE_ADMIN_EMAIL` |
| `COMPANY_PORTAL_URL` | Backend | Optional company ERP link in Telegram notices |
| `SUPABASE_URL` | Backend + Setup script + Bridge | Supabase project URL |
| `SUPABASE_ANON_KEY` | Backend | Public Supabase key used to validate access tokens |
| `SUPABASE_SERVICE_KEY` | Setup script + Bridge | Service role key (server-side only) |
| `TELEGRAM_BOT_TOKEN` | Backend | Telegram bot token for notifications |
| `ESSL_DEVICE_IP` | Bridge | Biometric device LAN IP |
| `ESSL_DEVICE_PORT` | Bridge | ZK protocol port (default 4370) |
| `POLL_INTERVAL_HOURS` | Bridge | How often bridge syncs (default 12) |

> [!CAUTION]
> Never commit `.env` files to git. The `SUPABASE_SERVICE_KEY` has full DB access with no RLS restrictions. Keep it secret.
> The new backend API endpoints enforce Supabase authentication and roles. Most ERP modules still access Supabase directly from the browser and need to be migrated and reviewed separately.

---

## 9. Common Issues

| Issue | Likely Cause | Fix |
|-------|-------------|-----|
| "Wait for Approval" on login | User not approved in `user_approvals` | Admin approves in User Access tab |
| Excel export fails | Backend API not running | Start backend with `npm start` |
| Bridge can't connect to device | Wrong IP or device offline | Verify device IP in eSSL admin |
| Bridge `RemoteProtocolError` | HTTP/2 stream limit hit | Already handled by bulk queries; restart bridge |
| Attendance not updating | Bridge not running | Check `bridge.log` for errors |
| Telegram notification not sent | Missing `telegram_chat_id` | Add chat ID in User Access tab |

