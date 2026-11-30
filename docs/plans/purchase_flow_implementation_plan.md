# 📋 Purchase Order Full-Flow Implementation Plan
## GabrilDPR — Daily Production Report

---

> [!IMPORTANT]
> This plan builds on top of the **existing** `PurchaseLayout.jsx`, `AccountsLayout.jsx`, and `purchase_accounts_schema.sql`. Every change is additive — nothing in the current codebase is deleted.

---

## 🗺️ The Complete Flow (Business Logic)

```mermaid
flowchart TD
    A[PO Created\nStatus: 'created'] -->|Email sent to Supplier| B[Supplier Ships Goods + Invoice]
    B --> C{GRN: Qty Received vs PO Qty?}

    C -->|Less than PO Qty| D[GRN Completed\nPO stays OPEN\nStatus: 'partial']
    C -->|Exact PO Qty| E[GRN Completed\nPO CLOSED\nStatus: 'closed']
    C -->|More than PO Qty| F[⚠️ Excess Received\nPO NOT closed\nMust AMEND PO]

    F --> G[PO Amendment\nReason Note Required\nNew PO Number: ABC amended/Q11\ne.g., GIPL/PUR/003/2026-27 Amended]
    G --> H[Admin Approval Required\nfor Amendment]
    H --> I[PO Updated\nAmendment Count Tracked]
    I --> C

    D --> J{Invoice Qty vs GRN Qty?}
    E --> J
    F -->|Invoice arrives during excess| K[❌ INVOICE BLOCKED\nCannot book invoice\nuntil PO is amended]

    J -->|Invoice Qty ≤ GRN Qty| L[✅ Book Invoice\nStatus: 'booked']
    J -->|Invoice Qty > GRN Qty| K

    L --> M[3-Way Match\nPO vs GRN vs Invoice]
    M --> N[Payment Approval\nby Admin/Accounts]
    N --> O[Payment Released]
```

---

## 📊 Phase 1: Database Schema Changes

**File:** [`erp/database/legacy/update_schema.sql`](../../erp/database/legacy/update_schema.sql)
(historical location updated; do not extend/replay without a verified schema baseline)

### 1.1 — Alter `purchase_orders` Table

```sql
-- New status values: 'created', 'partial', 'closed', 'amended'
ALTER TABLE public.purchase_orders
  DROP CONSTRAINT IF EXISTS purchase_orders_status_check;

ALTER TABLE public.purchase_orders
  ADD CONSTRAINT purchase_orders_status_check
  CHECK (status IN ('created', 'partial', 'closed', 'amended', 'approved', 'received'));

-- Track amendment count
ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS amendment_count integer DEFAULT 0;

-- Amendment reason (populated on each edit)
ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS amendment_reason text;

-- Parent PO (for amended POs — links back to original)
ALTER TABLE public.purchase_orders
  ADD COLUMN IF NOT EXISTS parent_po_id uuid REFERENCES public.purchase_orders(id);

-- Initial status when created
-- (Change default from 'pending' → 'created')
ALTER TABLE public.purchase_orders
  ALTER COLUMN status SET DEFAULT 'created';
```

### 1.2 — New Table: `po_amendment_log`

Tracks every time a PO is edited — required for admin audit trail.

```sql
CREATE TABLE IF NOT EXISTS public.po_amendment_log (
  id            uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  po_id         uuid REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  amended_by    uuid REFERENCES auth.users(id),
  amendment_no  integer NOT NULL,               -- 1st, 2nd, 3rd amendment
  reason        text NOT NULL,                  -- Mandatory reason
  old_quantity  jsonb,                          -- snapshot of old po_items quantities
  new_quantity  jsonb,                          -- snapshot of new po_items quantities
  approved_by   uuid REFERENCES auth.users(id),
  approved_at   timestamp with time zone,
  status        text DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'rejected')),
  created_at    timestamp with time zone DEFAULT now()
);

ALTER TABLE public.po_amendment_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow auth all on po_amendment_log"
  ON public.po_amendment_log FOR ALL TO authenticated USING (true);
```

### 1.3 — Alter `grn_entries` Table

```sql
-- GRN Status to track partial vs complete receipts
ALTER TABLE public.grn_entries
  ADD COLUMN IF NOT EXISTS grn_status text DEFAULT 'completed'
  CHECK (grn_status IN ('completed', 'partial'));

-- Link GRN to whether it triggered a PO excess
ALTER TABLE public.grn_entries
  ADD COLUMN IF NOT EXISTS excess_detected boolean DEFAULT false;
```

### 1.4 — Alter `supplier_invoices` Table

```sql
-- Extend invoice statuses
ALTER TABLE public.supplier_invoices
  DROP CONSTRAINT IF EXISTS supplier_invoices_status_check;

ALTER TABLE public.supplier_invoices
  ADD CONSTRAINT supplier_invoices_status_check
  CHECK (status IN ('pending', 'booked', 'matched', 'discrepancy', 'approved', 'blocked', 'payment_pending', 'paid'));

-- Payment approval fields
ALTER TABLE public.supplier_invoices
  ADD COLUMN IF NOT EXISTS payment_approved_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS payment_approved_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS payment_reference text;
```

### 1.5 — New Table: `payment_approvals`

```sql
CREATE TABLE IF NOT EXISTS public.payment_approvals (
  id              uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  invoice_id      uuid REFERENCES public.supplier_invoices(id) ON DELETE CASCADE,
  requested_by    uuid REFERENCES auth.users(id),
  approved_by     uuid REFERENCES auth.users(id),
  amount          numeric NOT NULL,
  payment_mode    text,                        -- 'NEFT', 'RTGS', 'Cheque', 'Cash'
  payment_ref     text,                        -- UTR / Cheque number
  remarks         text,
  status          text DEFAULT 'pending'
                  CHECK (status IN ('pending', 'approved', 'rejected', 'paid')),
  requested_at    timestamp with time zone DEFAULT now(),
  approved_at     timestamp with time zone
);

ALTER TABLE public.payment_approvals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow auth all on payment_approvals"
  ON public.payment_approvals FOR ALL TO authenticated USING (true);
```

---

## 🖥️ Phase 2: PurchaseLayout.jsx — Changes

### 2.1 — PO Status on Creation → `'created'`

**Current:** Status defaults to `'pending'` (set in DB default).  
**Change:** When inserting a PO, explicitly set `status: 'created'`.

```js
// In handleCreatePO(), change the insert payload:
status: 'created',   // ← add this line
```

### 2.2 — GRN Entry: Quantity Comparison Logic

When the user submits a GRN, compare each item's received qty vs the PO qty.

```
New logic in submitGrn():

For each grn item:
  received_qty = grnItems[i].quantity
  po_qty       = corresponding po_item.quantity

  if received_qty < po_qty  → PO status = 'partial',  GRN status = 'completed'
  if received_qty === po_qty → PO status = 'closed',   GRN status = 'completed'
  if received_qty > po_qty  → PO status = 'amended' (needs amendment),
                               GRN.excess_detected = true,
                               Block invoice booking,
                               Show: "Excess Received — PO Must Be Amended"
```

**Frontend guard:** After GRN submission, if excess detected → show a **prominent warning banner** with a link to "Amend PO" action.

### 2.3 — New Tab: "Amend PO"

Add a new tab `'amend_po'` in PurchaseLayout that:

1. **Lists only POs with status `'partial'` or that have excess GRN** — i.e., POs that need amendment.
2. Shows the original quantities vs received quantities side by side.
3. Provides a form:
   - Updated quantities for each line item
   - **Mandatory Reason field** — e.g., "ABC amended the quantity to 11"
   - On submit → inserts into `po_amendment_log` with `status: 'pending_approval'`
   - PO number updates to: `GIPL/PUR/003/2026-27 (Amended - 1)` etc.
   - PO status → `'amended'`

### 2.4 — PO List View: Show Amendment History

In the existing "Purchase Orders" tab, add a button: **"View Amendments (N)"** that expands to show the `po_amendment_log` for that PO — showing: amendment number, reason, date, approved/rejected, and who approved.

### 2.5 — GRN Print Format

A new print-ready GRN template is required (see Phase 5).

---

## 🖥️ Phase 3: AccountsLayout.jsx — Changes

### 3.1 — Invoice Entry: Block if Excess Detected

Before loading invoice items from PO, check if the related GRN has `excess_detected = true` AND if the PO has an unapproved amendment.

```
Logic in loadPoForInvoice():

  1. Fetch GRN for PO.
  2. If grn.excess_detected === true:
       Check if po_amendment_log has an 'approved' entry for this PO.
       If NO approved amendment → BLOCK invoice entry.
       Show error: "Invoice cannot be booked. GRN received quantity exceeds PO quantity.
                    PO must be amended and approved before invoicing."
  3. If invoice qty > GRN qty → BLOCK.
       Show error: "Invoice quantity cannot exceed GRN received quantity."
```

**Visual indicator:** Show a red "BLOCKED" badge on the invoice form if the above conditions are met.

### 3.2 — Invoice Quantity Validation

In `submitInvoice()`, add a hard check:

```
For each invoice item:
  if invoice_item.quantity > grn_item.quantity → throw error, block submission
```

### 3.3 — Invoice Statuses on Booking

```
If invoice qty < GRN qty  → status: 'booked' (partial invoice — valid)
If invoice qty === GRN qty → status: 'booked' (exact — valid)
If invoice qty > GRN qty  → status: 'blocked' (hard block — should not reach DB)
```

### 3.4 — Payment Approval Tab

New tab `'payment'` in AccountsLayout:

1. **Sub-view 1: "Request Payment"**
   - Lists all invoices with `status: 'approved'`
   - Button to "Request Payment" → inserts into `payment_approvals` with `status: 'pending'`
   - Fields: Payment Mode (NEFT/RTGS/Cheque/Cash), Remarks

2. **Sub-view 2: "Payment Queue"** (admin sees this)
   - Lists all `payment_approvals` with `status: 'pending'`
   - Admin can Approve or Reject with a reference number
   - On Approve → updates `supplier_invoices.status = 'paid'`, records payment reference

---

## 🖥️ Phase 4: AdminPanel.jsx — Changes

### 4.1 — PO Amendment Approval Section

New section in AdminPanel: **"PO Amendments Pending Approval"**

Displays all `po_amendment_log` entries with `status: 'pending_approval'`.

For each entry:
- Shows: PO number, Amendment #, Reason, Old quantities vs New quantities, Requested by, Date
- **Approve** button → sets `status: 'approved'`, records `approved_by`, `approved_at`
- **Reject** button → sets `status: 'rejected'`, reverts PO status to previous

**Rule:** Only admin can approve amendments. Without admin approval, the invoice for that PO remains blocked.

### 4.2 — Payment Approval Section

New section in AdminPanel: **"Pending Payment Approvals"**

Displays all `payment_approvals` with `status: 'pending'`.

For each entry:
- Shows: Invoice number, Supplier, Amount, Payment Mode, Requested by
- Fields to fill: Payment Reference (UTR/Cheque No.)
- **Approve** button → marks invoice as `'paid'`, logs payment reference

---

## 🖥️ Phase 5: Print Formats

### 5.1 — Purchase Order Print (existing, minor enhancements)

**Current PO print is already good.** Add these fields:
- Show Amendment number if PO is amended: `"GIPL/PUR/003/2026-27 (Amended - 1)"`
- Show Amendment reason in narration/footer area
- Show PO Status badge: `CREATED / PARTIAL / CLOSED / AMENDED`

**Format matches:** `example_PO.pdf` — Tally-style two-column header, item table with HSN/SAC, GST rows, Amount in Words, Terms & Conditions, Authorized Signatory. ✅ Already implemented.

### 5.2 — GRN Print (New — based on `example_gnr.png`)

The GRN receipt note from the reference (Tally-style Inventory Voucher) should include:

| Section | Content |
|---|---|
| **Header** | Gabril Industries logo, address, GSTIN, Company PAN |
| **Document Title** | "GOODS RECEIPT NOTE" (bold, boxed) |
| **Left box** | Supplier name (Party A/c Name), Reference No., Date |
| **Right box** | GRN Number, Voucher Date, Linked PO Number |
| **Purchase Ledger** | e.g., "Purchase GST @ 18%" |
| **Item Table** | Item Name + Description, Quantity (Kg), Rate per Kg, Amount |
| **Footer** | Total Quantity, Total Amount, Narration |
| **Signature area** | "For Gabril Industries" + Authorized Signatory line |

**File to update:** `PurchaseLayout.jsx` — add `printGrn` state + GRN print section (mirror PO print section structure), add "Print GRN" button in GRN list.

### 5.3 — Invoice Print (New — based on `example_invoice_purchase.pdf`)

Tally-style Purchase (Receipt Note) Invoice, printed from AccountsLayout. Should include:

| Section | Content |
|---|---|
| **Header** | Gabril Industries logo, address, GSTIN |
| **Document Title** | "PURCHASE INVOICE" |
| **Left box** | Supplier name, address, GSTIN, State |
| **Right box** | Invoice Number, Invoice Date, Linked PO No., Linked GRN No. |
| **Item Table** | Item Name, HSN/SAC, Qty, Rate, per unit, Disc%, Amount |
| **GST Rows** | CGST+SGST (local) or IGST (interstate) — same logic as PO |
| **Footer** | Amount in Words, E&O.E |
| **Narration** | Supplier's narration/notes |
| **Signature area** | "For Gabril Industries" + stamp area |

---

## 📁 Phase 6: File-by-File Change Summary

| File | Change Type | Description |
|---|---|---|
| `update_schema.sql` | **New SQL** | All schema changes from Phase 1 |
| `PurchaseLayout.jsx` | **Modify** | Status on creation, GRN comparison logic, Amend PO tab, GRN print |
| `AccountsLayout.jsx` | **Modify** | Invoice block logic, qty validation, Payment tab |
| `AdminPanel.jsx` | **Modify** | PO Amendment approvals section, Payment approval section |

---

## 🔢 Phase 7: PO Amendment Naming Convention

| Scenario | PO Number Display |
|---|---|
| Original PO | `GIPL/PUR/003/2026-27` |
| After 1st Amendment | `GIPL/PUR/003/2026-27 (Amended-1)` |
| After 2nd Amendment | `GIPL/PUR/003/2026-27 (Amended-2)` |
| In print narration | `"ABC amended the quantity to 11 — Reason: [user input]"` |

The DB `po_number` field is updated with the amended suffix. The `amendment_count` column tracks how many times it has been amended. The `po_amendment_log` stores the full history.

---

## ✅ Phase 8: Status Matrix (Complete Reference)

### PO Statuses

| Status | Trigger | Can Invoice? | Can Amend? |
|---|---|---|---|
| `created` | PO first created | ❌ (need GRN first) | ✅ |
| `partial` | GRN qty < PO qty | ✅ (up to GRN qty) | ✅ |
| `closed` | GRN qty = PO qty | ✅ (up to GRN qty) | ❌ |
| `amended` | Excess GRN received; PO sent for amendment | ❌ (blocked until approved) | N/A |
| `approved` | Admin approved amendment | ✅ | ✅ |

### GRN Statuses

| Status | Trigger |
|---|---|
| `completed` | All items received (less or exact) |
| `partial` | Some items not yet received |
| `excess_detected = true` | Received more than PO qty |

### Invoice Statuses

| Status | Trigger |
|---|---|
| `booked` | Invoice qty ≤ GRN qty, submitted successfully |
| `blocked` | Invoice qty > GRN qty or PO has unapproved amendment |
| `matched` | 3-way match successful (PO = GRN = Invoice) |
| `discrepancy` | Quantities/rates don't match |
| `approved` | Accounts approved after 3-way match |
| `payment_pending` | Payment approval requested |
| `paid` | Admin approved payment |

---

## 🚀 Implementation Order

```
Step 1 → Run update_schema.sql in Supabase (Phase 1)
Step 2 → PurchaseLayout: Fix status on PO creation to 'created'
Step 3 → PurchaseLayout: GRN quantity comparison logic
Step 4 → PurchaseLayout: Amend PO tab + amendment_log insert
Step 5 → PurchaseLayout: GRN Print template
Step 6 → AccountsLayout: Invoice block guard
Step 7 → AccountsLayout: Invoice quantity validation
Step 8 → AccountsLayout: Invoice print (Tally-style)
Step 9 → AccountsLayout: Payment approval tab
Step 10 → AdminPanel: PO Amendment approvals
Step 11 → AdminPanel: Payment approvals
```

---

> [!TIP]
> Start with **Step 1** (SQL) then **Steps 2–5** (Purchase flow), then **Steps 6–9** (Accounts flow), and finally **Steps 10–11** (Admin). Each step is independently testable.
