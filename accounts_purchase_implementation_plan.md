# Implementation Plan: Accounts & Purchase Modules

## Overview

This document outlines the complete implementation plan for adding two new role-based portals to the Gabril Industries Manufacturing Execution System:

- **Purchase Portal** — for the purchase team to create and manage Purchase Orders (POs)
- **Accounts Portal** — for accounts staff to compare GRN, Invoice, and PO for reconciliation

Both modules follow the same architecture as the existing **Daily Production Report** system.

---

## Architecture Overview

```
App.jsx  ──→  role-based routing
  ├── admin@gabril.com         → AdminPanel.jsx  (existing)
  ├── purchase@gabril.com      → PurchaseLayout.jsx  (NEW)
  ├── accounts@gabril.com      → AccountsLayout.jsx  (NEW)
  └── [any approved user]      → MainLayout.jsx  (production, existing)
```

The `user_approvals` table will get a new `role` column so the admin can assign either `production`, `purchase`, or `accounts` roles per user.

---

## Phase 1: Database Schema

### File: `purchase_accounts_schema.sql`

#### New Tables

```sql
-- 1. PURCHASE ORDERS TABLE
CREATE TABLE public.purchase_orders (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    po_number text NOT NULL UNIQUE,          -- e.g. GIPL/PUR/010/2026-27
    po_date date NOT NULL,
    supplier_name text NOT NULL,
    supplier_balance numeric DEFAULT 0,
    purchase_ledger text,                    -- e.g. "Purchase GST @ 18%"
    gst_percent numeric DEFAULT 18,
    status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'received', 'closed')),
    narration text,
    total_amount numeric DEFAULT 0,
    tax_amount numeric DEFAULT 0,
    grand_total numeric DEFAULT 0,
    created_by uuid REFERENCES auth.users(id),
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

-- 2. PO LINE ITEMS TABLE
CREATE TABLE public.po_items (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    po_id uuid REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
    item_name text NOT NULL,
    item_description text,
    quantity numeric NOT NULL,
    unit text DEFAULT 'NOS',
    rate numeric NOT NULL,
    discount_percent numeric DEFAULT 0,
    amount numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

-- 3. GOODS RECEIPT NOTES (GRN) TABLE
CREATE TABLE public.grn_entries (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    grn_number integer NOT NULL,             -- Receipt Note No
    reference_no text,                       -- e.g. 110001
    grn_date date NOT NULL,
    po_id uuid REFERENCES public.purchase_orders(id),
    supplier_name text NOT NULL,
    purchase_ledger text,
    narration text,
    total_quantity numeric DEFAULT 0,
    total_amount numeric DEFAULT 0,
    created_by uuid REFERENCES auth.users(id),
    created_at timestamp with time zone DEFAULT now()
);

-- 4. GRN LINE ITEMS TABLE
CREATE TABLE public.grn_items (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    grn_id uuid REFERENCES public.grn_entries(id) ON DELETE CASCADE,
    item_name text NOT NULL,
    item_description text,
    quantity numeric NOT NULL,
    unit text DEFAULT 'NOS',
    rate numeric NOT NULL,
    amount numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

-- 5. SUPPLIER INVOICES TABLE
CREATE TABLE public.supplier_invoices (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    invoice_number text NOT NULL,
    invoice_date date NOT NULL,
    po_id uuid REFERENCES public.purchase_orders(id),
    grn_id uuid REFERENCES public.grn_entries(id),
    supplier_name text NOT NULL,
    purchase_ledger text,
    subtotal numeric DEFAULT 0,
    tax_amount numeric DEFAULT 0,
    grand_total numeric DEFAULT 0,
    status text DEFAULT 'pending' CHECK (status IN ('pending', 'matched', 'discrepancy', 'approved')),
    discrepancy_notes text,
    verified_by uuid REFERENCES auth.users(id),
    verified_at timestamp with time zone,
    created_by uuid REFERENCES auth.users(id),
    created_at timestamp with time zone DEFAULT now()
);

-- 6. INVOICE LINE ITEMS TABLE
CREATE TABLE public.invoice_items (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    invoice_id uuid REFERENCES public.supplier_invoices(id) ON DELETE CASCADE,
    item_name text NOT NULL,
    item_description text,
    quantity numeric NOT NULL,
    unit text DEFAULT 'NOS',
    rate numeric NOT NULL,
    amount numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

-- 7. SUPPLIERS MASTER TABLE
CREATE TABLE public.suppliers (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL UNIQUE,
    current_balance numeric DEFAULT 0,
    gst_number text,
    contact text,
    created_at timestamp with time zone DEFAULT now()
);
```

#### Role Column on user_approvals

```sql
-- Add role to existing user_approvals table
ALTER TABLE public.user_approvals ADD COLUMN IF NOT EXISTS role text DEFAULT 'production' 
  CHECK (role IN ('production', 'purchase', 'accounts'));
```

#### RLS Policies

All six new tables need RLS enabled and policies for authenticated users (same pattern as existing tables).

---

## Phase 2: Frontend Components

### 2a. Role-Based Auth Routing (`App.jsx` update)

The `handleSessionChange` function will read the `role` field from `user_approvals` and route accordingly:

```
email === 'admin@gabril.com'      → <AdminPanel>
role === 'purchase'                → <PurchaseLayout>
role === 'accounts'                → <AccountsLayout>
role === 'production' (default)    → <MainLayout>
```

### 2b. PurchaseLayout.jsx (NEW)

**Tabs:**
- **Purchase Orders** — list all POs, create new PO
- **Suppliers** — manage supplier master data
- **GRN Entry** — record goods received notes (links to POs)

**Key Features of PO Form (matching Tally screenshots):**
- PO Number auto-generation (GIPL/PUR/XXX/YYYY-YY format)
- Date picker
- Supplier dropdown (from `suppliers` table)
- Purchase Ledger (e.g. "Purchase GST @ 18%")
- GST % selector (0%, 5%, 12%, 18%, 28%)
- Dynamic line items table: Item Name, Description, Qty, Unit, Rate, Disc%, Amount
- Auto-calculated:  subtotal, Input CGST, Input SGST, Grand Total
- Status badge: Pending / Approved / Received / Closed

### 2c. AccountsLayout.jsx (NEW)

**Tabs:**
- **Reconciliation** — 3-way match: PO vs GRN vs Invoice
- **Invoices** — upload/enter supplier invoices
- **Reports** — discrepancy reports, pending approvals

**Key Features of 3-Way Match:**
- Select a PO → auto-fetches linked GRNs and Invoices
- Side-by-side comparison table:
  - Columns: Item | PO Qty | GRN Qty | Invoice Qty | PO Rate | Invoice Rate | PO Amt | Invoice Amt | Match?
- Color-coded rows: ✅ Green (matched) / ⚠️ Amber (minor diff) / 🔴 Red (discrepancy)
- Summary card showing total PO amount vs GRN amount vs Invoice amount
- Action buttons: Approve Invoice / Flag Discrepancy / Add Notes

### 2d. AdminPanel.jsx updates

Add two new tabs to the existing Admin panel:
- **Suppliers** tab — CRUD for supplier master
- **PO Management** tab — view all POs across all users, change status

Also update the **Approvals** tab to show the `role` dropdown when approving a user.

---

## Phase 3: File Structure

```
frontend/src/
├── components/
│   ├── AdminPanel.jsx          (existing — update Approvals tab for roles)
│   ├── Dashboard.jsx           (existing)
│   ├── InspectionForm.jsx      (existing)
│   ├── InspectionReport.jsx    (existing)
│   ├── MainLayout.jsx          (existing)
│   ├── ReportForm.jsx          (existing)
│   ├── PurchaseLayout.jsx      ← NEW
│   └── AccountsLayout.jsx      ← NEW
├── App.jsx                     (update for role-based routing)
└── supabaseClient.js           (unchanged)
```

---

## Phase 4: Implementation Steps

### Step 1 — Database
- [ ] Create `purchase_accounts_schema.sql`
- [ ] Run schema in Supabase SQL editor
- [ ] Add `role` column to `user_approvals`
- [ ] Insert initial suppliers data

### Step 2 — App.jsx routing update
- [ ] Read `role` from `user_approvals` in `handleSessionChange`
- [ ] Store role in state
- [ ] Route to correct layout based on role

### Step 3 — PurchaseLayout.jsx
- [ ] Build the layout shell (navbar + tabs)
- [ ] **PO List Tab**: fetch + display all POs in a table with status badges
- [ ] **Create PO Form**: multi-line item form with live totals calculation
- [ ] **GRN Entry Tab**: form to record goods received, link to PO
- [ ] **Suppliers Tab**: simple CRUD list

### Step 4 — AccountsLayout.jsx
- [ ] Build the layout shell (navbar + tabs)
- [ ] **Reconciliation Tab**: PO selector → load matching GRNs & invoices → 3-way comparison table
- [ ] **Invoice Entry Tab**: form to enter supplier invoice details
- [ ] **Reports Tab**: summary cards for pending, matched, discrepancy counts

### Step 5 — AdminPanel.jsx updates
- [ ] Add `role` dropdown to Approvals tab
- [ ] Add PO Management tab (view-only summary for admin)

---

## Login Flow Summary

```
User visits app
  ↓
Enter email + password
  ↓
Check user_approvals:
  - is_approved = true? → continue
  - read role field
  ↓
Route by role:
  admin@gabril.com    → AdminPanel
  role = purchase     → PurchaseLayout
  role = accounts     → AccountsLayout  
  role = production   → MainLayout (default)
```

---

## UI Design Language (consistent with existing)

- **Color Palette**: Slate-900 header, Emerald-600 accents (same as production module)
- **Purchase accent**: Emerald tones (existing pattern)
- **Accounts accent**: Blue/Indigo tones to distinguish the module
- **Font**: Inherited (system sans-serif via Tailwind)
- **Card Style**: `bg-white rounded-xl shadow-sm border border-slate-200`
- **Status Badges**: Amber=pending, Blue=approved, Green=matched, Red=discrepancy

---

## Key Business Logic

### PO Amount Calculation
```
line_amount = quantity × rate × (1 - discount_percent/100)
subtotal = Σ line_amounts
input_cgst = subtotal × (gst_percent/2) / 100
input_sgst = subtotal × (gst_percent/2) / 100
grand_total = subtotal + input_cgst + input_sgst
```

### 3-Way Match Logic (Accounts)
```
For each line item:
  qty_match = (grn_qty === invoice_qty)
  rate_match = (po_rate === invoice_rate)
  amt_match = (po_amount === invoice_amount)
  
  if all match → status = 'matched' (green)
  if minor diff (< 1%) → status = 'warning' (amber)
  else → status = 'discrepancy' (red)
```

### PO Number Format
```
GIPL/PUR/{sequence:003}/{fiscal_year}
Example: GIPL/PUR/010/2026-27
```

---

> [!NOTE]
> All new tables use Supabase Row Level Security. The purchase and accounts roles only need read/write access to their respective tables. Admin has full access via service key.

> [!IMPORTANT]
> The `role` field on `user_approvals` defaults to `'production'` so existing approved users are unaffected.
