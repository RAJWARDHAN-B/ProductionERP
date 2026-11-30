# Module: Store

**Layout Component:** [`StoreLayout.jsx`](../erp/frontend/src/components/StoreLayout.jsx)  
**Theme Color:** Amber / Yellow  
**Accessible by roles:** `store`  

---

## Overview

The Store module manages physical inventory — raw materials coming in, finished goods going out, internal requisitions, and returns. It sits between the Purchase/Quality pipeline and Production/Dispatch.

---

## Tabs

### 1. Raw Material (`StoreRawMaterialTab.jsx`)

Tracks **raw material inventory** — materials accepted by Quality and available for production use.

**Fields:**
| Field | Description |
|-------|-------------|
| Item Name | Material name |
| Item Code | SKU / part code |
| Unit | kg / pcs / meters |
| Opening Stock | Balance at period start |
| Received | Quantity added from GRNs |
| Issued | Quantity issued to production |
| Closing Stock | `opening + received - issued` |
| Location | Storage bin / rack location |
| Minimum Stock | Reorder level |
| Reorder Qty | Standard reorder quantity |

**Features:**
- Real-time stock level view
- Low-stock alerts (highlight items below minimum)
- Receive materials from accepted GRNs
- Issue materials against Material Requisitions
- Stock adjustment entries

---

### 2. Finished Goods (`StoreFinishedGoodsTab.jsx`)

Tracks **finished product inventory** — parts completed by Production, waiting for dispatch.

**Fields:**
| Field | Description |
|-------|-------------|
| Part No | Part number / product code |
| Part Name | Description |
| Unit | pcs |
| Opening Stock | Balance at period start |
| Received from Production | Quantity completed |
| Dispatched | Quantity sent to customers |
| Closing Stock | `opening + received - dispatched` |
| Location | Storage location in warehouse |

**Features:**
- Receive completed goods from Production
- Reserve stock against Customer POs
- Trigger dispatch entries
- Batch/lot tracking

---

### 3. Material Requisitions (`StoreRequisitionTab.jsx`)

Manages **Material Requisition Notes (MRN)** — formal requests from production floor for raw materials.

**MRN Fields:**
| Field | Description |
|-------|-------------|
| MRN Number | Auto-generated sequential number |
| Request Date | Date of requisition |
| Required By Date | When material is needed |
| Department | Requesting department |
| Items | List of materials needed with quantities |
| Status | Pending / Issued / Partial / Cancelled |
| Issued Date | Date store fulfilled the request |
| Issued By | Store staff who issued materials |

**Workflow:**
```
Production raises MRN
        │
        ▼
Store receives MRN (Requisitions tab)
        │
        ▼ Material available?
     ┌──┴──┐
   Yes     No
     │      │
  Issue   Raise Purchase
Materials  Requisition
     │
     ▼
Update Raw Material stock (deduct issued qty)
Production Material Tab (confirm receipt)
```

**Database Table:** `material_requisitions`

---

### 4. Quality Marked Stock (`StoreQualityMarkedTab.jsx`)

Displays material that has been **flagged by Quality** for special handling — materials in quarantine, under reinspection, or conditionally accepted.

**Status types:**
| Status | Meaning |
|--------|---------|
| Quarantine | Segregated, pending decision |
| Conditionally Accepted | Usable with restrictions |
| Under Reinspection | Sent back to Quality |
| Rejected - Return | To be returned to supplier |
| Rejected - Scrap | To be scrapped |

---

### 5. Pipeline (`StorePipelineTab.jsx`)

A **kanban / status board** view showing material movement through the store's pipeline.

**Pipeline columns:**
1. Received from Supplier (GRN stage)
2. Under Quality Inspection
3. Available in Store
4. Issued to Production
5. In Production
6. Completed / Finished Goods

Useful for supervisors to get a real-time overview of material flow.

---

### 6. Returns (`StoreReturnsTab.jsx`)

Manages **material returns** — from production back to store, or from store back to supplier.

**Return types:**
| Type | Description |
|------|-------------|
| Production Return | Excess/unused material returned from floor |
| Supplier Return | Rejected GRN materials returned to vendor |

**Return note fields:**
| Field | Description |
|-------|-------------|
| Return Date | Date of return |
| Return Type | Production / Supplier |
| Item | Material being returned |
| Quantity | Returned quantity |
| Reason | Why it's being returned |
| Original GRN / MRN | Reference document |
| Debit Note No | For supplier returns (triggers Accounts entry) |

---

### Store Utilities (`storeUtils.jsx`)

Shared helper functions across store tabs:
- Stock calculation helpers (`computeClosingStock`)
- Low-stock threshold comparison
- Unit conversion utilities
- Export to Excel shared function
- Status badge component (green/amber/red for stock levels)

---

## Inventory Flow Diagram

```
Supplier delivers
        │
        ▼
   GRN Entry (Purchase)
        │
        ▼
Quality Inspection
        │
   ┌────┴────┐
Accept     Reject
   │            │
   ▼            ▼
Raw Material   Return / Scrap
Stock Added    (StoreReturnsTab)
   │
   ▼
MRN Raised (by Production)
   │
   ▼
Store Issues Material
   │
   ▼
Production uses material → makes parts
   │
   ▼
Finished Goods added to stock
   │
   ▼
Customer PO triggers dispatch
   │
   ▼
Finished Goods deducted → Dispatched
```

---

## Database Schema

```sql
-- Raw material inventory
CREATE TABLE raw_material_stock (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    item_code       text,
    item_name       text NOT NULL,
    unit            text,
    opening_stock   numeric DEFAULT 0,
    min_stock       numeric DEFAULT 0,
    reorder_qty     numeric DEFAULT 0,
    location        text,
    created_at      timestamptz DEFAULT now()
);

-- Finished goods inventory
CREATE TABLE finished_goods_stock (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    part_no         text,
    part_name       text NOT NULL,
    unit            text DEFAULT 'pcs',
    opening_stock   numeric DEFAULT 0,
    location        text,
    created_at      timestamptz DEFAULT now()
);

-- Material requisitions
CREATE TABLE material_requisitions (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    mrn_number      text UNIQUE,
    request_date    date NOT NULL,
    required_by     date,
    department      text,
    status          text DEFAULT 'pending',
    issued_date     date,
    issued_by       uuid REFERENCES auth.users(id),
    created_by      uuid REFERENCES auth.users(id),
    created_at      timestamptz DEFAULT now()
);

-- MRN line items
CREATE TABLE mrn_items (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    mrn_id          uuid REFERENCES material_requisitions(id) ON DELETE CASCADE,
    item_name       text,
    requested_qty   numeric,
    issued_qty      numeric DEFAULT 0,
    unit            text
);
```

> [!NOTE]
> Historical DDL: [material requisitions](../erp/database/legacy/material_requisition_schema.sql).
> See [database safety](../erp/database/README.md) before applying SQL.

