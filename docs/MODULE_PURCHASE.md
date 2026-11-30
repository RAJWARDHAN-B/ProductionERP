# Module: Purchase

**Layout Component:** [`PurchaseLayout.jsx`](../daily-production-report/frontend/src/components/PurchaseLayout.jsx)  
**Theme Color:** Cyan  
**Accessible by roles:** `purchase`  

---

## Overview

The Purchase module manages the full procurement lifecycle:

```
Supplier Master → Item Master → Purchase Order → GRN (Goods Receipt) → Accounts Billing
```

---

## Tabs

### 1. Suppliers (`PurchaseSuppliersTab.jsx`)

Manages the **Supplier Master** — the registry of all vendors.

**Fields:**
| Field | Description |
|-------|-------------|
| Name | Supplier company name |
| Contact Person | Primary contact |
| Phone | Contact number |
| Email | Email address |
| Address | Full address |
| GST Number | GST registration number (prefix `27` = Maharashtra) |
| Category | Supplier category (raw material, packaging, etc.) |
| Bank Details | For payment processing |
| Payment Terms | Net 30, Net 60, etc. |

**Features:**
- Add / Edit / Delete suppliers
- Search/filter supplier list
- Category-based filtering
- GST state detection (IGST vs CGST/SGST logic downstream)

**Database Table:** `suppliers`

---

### 2. Items (`PurchaseItemsTab.jsx`)

Manages the **Item Master** — catalog of all purchasable materials and parts.

**Fields:**
| Field | Description |
|-------|-------------|
| Item Code | Unique identifier |
| Item Name | Descriptive name |
| Unit | UOM (kg, pcs, meters, etc.) |
| HSN Code | Tax classification code |
| Category | Item category |
| Standard Rate | Default unit price |

**Features:**
- Add / Edit / Delete items
- Link items to supplier catalog prices

**Database Table:** `purchase_items`

---

### 3. Purchase Orders (`PurchaseOrdersTab.jsx`)

Core procurement document — raised to suppliers for material purchase.

**PO Header Fields:**
| Field | Description |
|-------|-------------|
| PO Number | Auto-generated sequential number |
| Supplier | From supplier master |
| PO Date | Date of issue |
| Delivery Date | Expected delivery |
| GST % | Applicable GST rate |
| Status | pending / approved / amended / received / closed |
| Payment Terms | Copied from supplier or overridden |

**PO Line Items (`po_items` table):**
| Field | Description |
|-------|-------------|
| Item | From item master |
| Quantity | Ordered quantity |
| Rate | Unit price |
| Amount | `quantity × rate` |

**Computed totals:**
- `total_amount` = sum of line item amounts (subtotal)
- `tax_amount` = `total_amount × (gst_percent / 100)`
- `grand_total` = `total_amount + tax_amount`

**Features:**
- Create new POs with multi-line items
- **Amend** (edit quantities of existing PO) with audit log
- **Print PO** — formatted printout with:
  - Company header
  - Supplier details
  - Line items table
  - GST breakdown (IGST if inter-state, CGST+SGST if Maharashtra)
  - Amount in words (using `numberToWords()`)
- Status workflow: `pending → approved → received/closed`
- PO amendment audit trail in `po_logs`

**Database Tables:** `purchase_orders`, `po_items`, `po_logs`

---

### 4. GRN — Goods Receipt Note (`PurchaseGRNTab.jsx`)

Records physical receipt of goods against a Purchase Order.

**Fields:**
| Field | Description |
|-------|-------------|
| PO Reference | Linked purchase order |
| GRN Number | Auto-generated |
| Receipt Date | Date goods arrived |
| Vehicle/Challan No | Transport reference |
| Items Received | Line items with received quantities |
| Quality Status | Pending inspection / Accepted / Rejected |
| Remarks | Notes on condition/shortage |

**GRN Lifecycle:**
```
PO Created → Supplier delivers → GRN Entry → Quality Inspection → Accounts Billing
```

**Features:**
- Match received quantities against PO quantities
- Flag partial receipts
- Trigger quality inspection workflow
- Link to supplier invoice for 3-way match (PO → GRN → Invoice)

**Database Tables:** `grn_entries`, `grn_items`

---

## Data Flow

```
                    PurchaseSuppliersTab
                           │
                    suppliers (master)
                           │
            ┌──────────────┤
            │              │
   PurchaseItemsTab    PurchaseOrdersTab
   purchase_items       purchase_orders
                              │
                              │  PO approved
                              ▼
                       PurchaseGRNTab
                        grn_entries
                              │
                    ┌─────────┴──────────┐
                    │                    │
              Quality Module        Accounts Module
           (inspection check)   (invoice & billing)
```

---

## Database Schema

```sql
-- Suppliers
CREATE TABLE suppliers (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    contact     text,
    phone       text,
    email       text,
    address     text,
    gst_number  text,
    category    text,
    created_at  timestamptz DEFAULT now()
);

-- Purchase Items Master
CREATE TABLE purchase_items (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    item_code   text UNIQUE,
    item_name   text NOT NULL,
    unit        text,
    hsn_code    text,
    category    text,
    std_rate    numeric DEFAULT 0,
    created_at  timestamptz DEFAULT now()
);

-- Purchase Orders
CREATE TABLE purchase_orders (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    po_number       text UNIQUE,
    supplier_id     uuid REFERENCES suppliers(id),
    supplier_name   text,
    po_date         date,
    delivery_date   date,
    gst_percent     numeric DEFAULT 18,
    status          text DEFAULT 'pending',
    total_amount    numeric DEFAULT 0,
    tax_amount      numeric DEFAULT 0,
    grand_total     numeric DEFAULT 0,
    payment_terms   text,
    created_by      uuid REFERENCES auth.users(id),
    created_at      timestamptz DEFAULT now()
);

-- PO Line Items
CREATE TABLE po_items (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    po_id       uuid REFERENCES purchase_orders(id) ON DELETE CASCADE,
    item_name   text,
    quantity    numeric,
    rate        numeric,
    amount      numeric,
    unit        text
);

-- PO Audit Log
CREATE TABLE po_logs (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    po_id       uuid REFERENCES purchase_orders(id),
    updated_by  uuid REFERENCES auth.users(id),
    action      text,
    details     text,
    created_at  timestamptz DEFAULT now()
);

-- GRN
CREATE TABLE grn_entries (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    grn_number      text UNIQUE,
    po_id           uuid REFERENCES purchase_orders(id),
    receipt_date    date,
    challan_no      text,
    quality_status  text DEFAULT 'pending',
    remarks         text,
    created_by      uuid REFERENCES auth.users(id),
    created_at      timestamptz DEFAULT now()
);

-- GRN Line Items
CREATE TABLE grn_items (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    grn_id      uuid REFERENCES grn_entries(id) ON DELETE CASCADE,
    item_name   text,
    ordered_qty numeric,
    received_qty numeric,
    unit        text
);
```

---

## GST Logic (Print)

```javascript
// Maharashtra supplier (GST starts with '27') + same state → CGST + SGST
// Other states → IGST
const isMaharashtraSupplier = supplier.gst_number?.startsWith('27');
// If isMaharashtraSupplier: split tax into 2 × (gst_percent/2)%
// Else: single IGST line at gst_percent%
```

