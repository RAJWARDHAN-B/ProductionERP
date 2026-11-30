# GabrilERP — Phase-wise Implementation Plan

> All changes follow the design system in [DESIGN.md](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/DESIGN.md) (Pink theme for HR, etc.) and the modular component structure established in the codebase.

---

## Phase 1 — Critical Bug Fixes (Highest Priority)

These are blocking bugs that break existing functionality.

### Bug 1 · Late/Early modal shows blank page

#### [MODIFY] [HrPayrollTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrPayrollTab.jsx)
- **Root Cause:** The modal renders at line 554 inside a deeply nested IIFE (`payrollType === 'staff'` ternary block). When `payrollType === 'contractual'`, the modal JSX is never rendered in the DOM even though `lateDetailModal` state is set, so `setLateDetailModal(emp)` causes the component to try to render into a null portal — yielding a blank overlay.
- **Fix:** Lift the `lateDetailModal` overlay JSX **outside** the conditional payroll type blocks so it always renders at the top level of the returned `<div>`, regardless of `payrollType`.

---

### Bug 2 · ESI/Insurance save error

#### [MODIFY] [HrLayout.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/HrLayout.jsx)
- **Root Cause:** `handleSavePayroll` sends `esi_insurance: p.esiInsurance` — but `p.esiInsurance` is a string from the inline `<input>` (HTML inputs return strings). Supabase schema likely expects a `numeric` value and may reject `NaN` or empty string.
- **Fix:** Add explicit `Number()` coercion for all numeric fields in the save payload. Also replace `alert()` with a toast.

---

## Phase 2 — Toast Notification System

Replace all `alert()` / `window.confirm()` with an in-app toast system. This is a cross-cutting concern that should be implemented first so that all subsequent phases can use it.

### [NEW] `src/components/ui/Toast.jsx`
- `useToast()` hook: provides `showToast(message, type)` where `type` is `'success' | 'error' | 'info' | 'warning'`
- `<ToastContainer />` component: renders toasts with slide-in animation in the top-right corner
- Auto-dismiss after 4 seconds with manual close button
- Design: matches DESIGN.md — white cards, colored left border per type, `shadow-lg`, `rounded-xl`

### [MODIFY] All layout files
- Import and wrap with the `ToastProvider`
- Replace all `alert()` calls with `showToast()`
- Replace `window.confirm()` with a custom `ConfirmModal` component

---

## Phase 3 — HR Module Improvements

### 3.1 · Inactive employees excluded from attendance & payroll

#### [MODIFY] [HrLayout.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/HrLayout.jsx)
- In `computePayroll()`: filter employees to `status === 'Active'` AND `(exit_date IS NULL OR exit_date > first day of payroll month)`.
- Add `exit_date` field to the `employees` select query.

#### [MODIFY] [HrAttendanceTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrAttendanceTab.jsx)
- In monthly view: filter out employees whose `exit_date < attendance_date`.
- In daily view: filter out employees whose `exit_date < attDate`.

---

### 3.2 · Staff / Contractual filter in Attendance tab

#### [MODIFY] [HrAttendanceTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrAttendanceTab.jsx)
- Add a toggle button group `All | Staff | Contractual` above the attendance table (mirroring the payroll tab UI pattern).
- Filter the attendance data by `employees.category` on the client side.

---

### 3.3 · Remove Half Day status entirely

> [!IMPORTANT]
> This affects the bridge.py compute logic, HrShiftsTab, HrManualEntryTab, and the attendance display. Confirm whether existing `Half Day` records in the DB should be retroactively re-computed.

#### [MODIFY] [bridge.py](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/essl-bridge/bridge.py)
- Change `Half Day` threshold: if `normal_hours < 4` → `Absent`; else → `Present`/`Late` (remove the 4–6 hour half-day bucket).

#### [MODIFY] [HrShiftsTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrShiftsTab.jsx)
- Remove `Half Day` status label; anything ≥4h and <8h becomes `Late`.

#### [MODIFY] [HrManualEntryTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrManualEntryTab.jsx)
- Same threshold removal.

#### [MODIFY] `hrUtils.jsx`
- Remove `Half Day` from `StatusBadge` component.

---

### 3.4 · Dynamic Weekly Offs and Holidays in Payroll

#### [MODIFY] [HrLayout.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/HrLayout.jsx)
- In `computePayroll()`, currently `thursdayCount` counts all Thursdays in the month. Change this so it only counts Thursdays **up to today** if the payroll month is the current month. For past months, keep the full count.
- Similarly for `holidays`: count only holidays **up to today** for current month.

---

### 3.5 · Show time in minutes (not decimal hours) in payroll & attendance

#### [MODIFY] [HrPayrollTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrPayrollTab.jsx)
- In the late/early breakdown modal, already shows `mins`. No change needed there.
- In the main payroll table's `Late+Early (mins)` column: display is already in minutes. Verify `OT Hours` column — currently shows `Xh` — change to show `Xh Ym` format (e.g. `1h 30m` instead of `1.5h`).

---

### 3.6 · Payroll Row Highlight on Selection

#### [MODIFY] [HrPayrollTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrPayrollTab.jsx)
- Add `selectedPayrollRow` state.
- On row click, set `selectedPayrollRow = emp.id`.
- Highlight selected row with `bg-pink-50 ring-2 ring-inset ring-pink-300`.

---

### 3.7 · Attendance Rules update

#### [MODIFY] [HrPayrollTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrPayrollTab.jsx)
- Update the Payroll Rules info panel (lines 87–95) to reflect:
  - OT only for `1st Shift` and `Evening Shift`
  - Normal hours = 8.5 for `General` and `Post General Shift`
  - No more Half Day

---

### 3.8 · Date-wise Bulk Update in Manual Entry

#### [MODIFY] [HrManualEntryTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrManualEntryTab.jsx)
- Add a new **Bulk Update** mode toggle.
- Bulk mode: select a date range + status override + reason, then apply to multiple selected employees at once.
- Single bulk upsert to `attendance_daily`.

---

### 3.9 · Manual Attendance Configure tab (reasons)

#### [MODIFY] [HrLayout.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/HrLayout.jsx)
- Add a `configure` tab key to the `NAV` array under Manual Entry.

#### [NEW] `src/components/hr/HrManualConfigTab.jsx`
- CRUD interface for `manual_attendance_reasons` table (new DB table: `id`, `reason`, `active`).
- Pink-themed table with Add/Edit/Delete, inline editing.

#### [MODIFY] [HrManualEntryTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrManualEntryTab.jsx)
- Fetch reasons from `manual_attendance_reasons` table and populate the reason dropdown dynamically instead of a free-text field.

> [!IMPORTANT]
> Requires a new DB table: `manual_attendance_reasons (id uuid pk, reason text not null, active bool default true, created_at timestamptz)`.

---

### 3.10 · Holidays and Weekly Offs in Calendar View

#### [MODIFY] [HrCalendarTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrCalendarTab.jsx)
- Pass `companyHolidays` prop (already available in HrLayout).
- Highlight holidays in the calendar with a distinct color badge.
- Mark Thursdays as "Weekly Off" visually.

#### [MODIFY] [HrAttendanceTab.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/hr/HrAttendanceTab.jsx)
- In the monthly view, overlay holiday markers on date columns.

---

### 3.11 · Manual Attendance Report (Telegram / Export)

#### [NEW] `src/components/hr/HrReportsTab.jsx`
- **Daily Attendance Report:** Summary of present/absent/late for selected date, exportable as PDF or CSV.
- **Monthly Report:** Monthly summary per employee, including manual attendance marked (count + reason summary).
- **Manual Entry Report:** Table of all `manual_reason` entries for a month — who was marked manually, by what reason, on what date.
- **Send to Telegram:** Calls a backend endpoint (new Express/Python API route) that sends the report text to a configured Telegram bot.

#### [NEW] Backend API endpoint (if needed)
- `POST /api/send-telegram` — accepts report text + bot token from env, sends via Telegram Bot API.

#### [MODIFY] [HrLayout.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/HrLayout.jsx)
- Add `reports` tab to NAV.

---

## Phase 4 — Quality Module — Compact UI

### [MODIFY] Quality Supplier GRN QC tab
- Reduce padding from `p-4`/`p-6` to `p-2`/`p-3` in table rows.
- Use `text-xs` instead of `text-sm` for table cell data.
- Collapse form sections with an accordion/disclosure pattern.
- Remove unnecessary whitespace between section headers and content.

---

## Phase 5 — Quality Module — Return Logic (Not-OK items)

> [!IMPORTANT]
> Clarify: "return" means the not-OK quantity is returned to supplier and should reduce the GRN's accepted quantity. The "OK qty" is what gets added to stock.

### Changes:
- On GRN inspection, if `not_ok_qty > 0`: create a **Return Note** record linked to the GRN.
- Only `ok_qty` is added to inventory (`store_stock`).
- The GRN's `accepted_qty` field should be set to `ok_qty`, not total `received_qty`.
- Return notes should be visible in a "Returns" sub-tab within Quality or Store.

> [!NOTE]
> Needs schema review — currently `purchase_orders`, `grns`, `store_stock` tables. Return note may need a new `grn_returns` table.

---

## Phase 6 — Accounts Module — Financial Statements

### 6.1 · Purchase & Sales reflected in Balance Sheet

#### [NEW] `src/components/accounts/AccountsBalanceSheetTab.jsx`
- Fetches all purchase bills (`purchase_billing`) and sale bills (`sale_billing`) for the selected period.
- Aggregates by ledger group (Assets, Liabilities, Income, Expenses).
- Displays a two-column Balance Sheet (Assets vs Liabilities + Capital).

#### [NEW] `src/components/accounts/AccountsProfitLossTab.jsx`
- Income section: sum of all sale bills.
- Expense section: sum of purchase bills, salary costs, other expenses.
- Net profit/loss calculation.

#### [NEW] `src/components/accounts/AccountsTrialBalanceTab.jsx`
- Lists all ledger accounts with opening balance, debit, credit, and closing balance.
- Reads from `accounting_vouchers` and `ledger_accounts` tables.

#### [MODIFY] [AccountsLayout.jsx](file:///d:/PROGRAMMING/Internships_assignments/GabrilERP/daily-production-report/frontend/src/components/AccountsLayout.jsx)
- Add three new sidebar tabs: `balance_sheet`, `profit_loss`, `trial_balance`.

---

## Phase 7 — UI Consistency Pass

### 7.1 · Replace duplicate buttons

#### [MODIFY] HrShiftsTab.jsx
- Remove duplicate "Shift Assignment" button if present.

### 7.2 · Compact Quality UI (overlaps Phase 4)

### 7.3 · Consistent theme colors per DESIGN.md
- Audit all layouts and fix any that use wrong theme colors.
- HR = Pink, Accounts = Teal, Quality = Rose, etc.

---

## Verification Plan

### Automated
- No automated tests currently. After each phase, run `npm run dev` and verify the UI in browser.
- For backend changes: run `bridge.py` in dry-run mode (offline, with mock punch data) to validate compute logic.

### Manual Verification per Phase

| Phase | Verification |
|-------|-------------|
| 1 | Click Late/Early cell → modal opens with full breakdown; edit ESI/Ins → Save → no error |
| 2 | Trigger save/error → toast appears; no `alert()` dialogs appear anywhere |
| 3.1 | Mark employee inactive with exit_date → does not appear in payroll or attendance |
| 3.2 | Click "Staff" filter in Attendance → only staff employees shown |
| 3.3 | Employee with 5h work time → shows as Present/Late, not Half Day |
| 3.4 | On current month payroll, weekly off = Thursdays so far this month only |
| 3.6 | Click payroll row → row highlights in pink |
| 3.9 | Add reason in Configure tab → appears in Manual Entry dropdown |
| 5 | GRN with 10 received, 2 not-ok → 8 added to stock, return note created |
| 6 | Balance sheet shows purchase and sale totals; P&L shows net profit |

---

## Open Questions

> [!IMPORTANT]
> **Half Day removal:** Should existing `attendance_daily` rows with `status = 'Half Day'` in the database be retroactively re-processed? If yes, this requires a data migration script.

> [!IMPORTANT]
> **Telegram integration:** Is there already a backend server (Node/Python) for this app? If it's fully static (Vite + Supabase only), a backend serverless function (Supabase Edge Function) would be needed.

> [!IMPORTANT]
> **Manual attendance reasons table:** Does this table already exist in Supabase? If not, the SQL `CREATE TABLE` migration needs to be run first.

> [!NOTE]
> **Quality Returns:** What happens to the `grn_returns` — does the supplier get a debit note for the returned goods? This may impact the Accounts module's creditors balance.

> [!NOTE]
> **Balance Sheet schema:** Are the existing `ledger_accounts` and `accounting_vouchers` tables structured enough to derive a proper double-entry balance sheet, or is additional tagging (asset/liability/income/expense) needed?
