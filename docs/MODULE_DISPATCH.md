# Module: Dispatch

**Layout Component:** [`DispatchLayout.jsx`](../erp/frontend/src/components/DispatchLayout.jsx)  
**Theme Color:** Purple  
**Accessible by roles:** `dispatch`  

---

## Overview

The Dispatch module handles outbound logistics — shipping finished goods to customers against their purchase orders. It bridges the Store module (finished goods inventory) with the Accounts module (sales billing).

---

## Responsibilities

| Responsibility | Description |
|---------------|-------------|
| Dispatch planning | Schedule which orders to dispatch and when |
| Packing list | Record what's being shipped in each consignment |
| Delivery challan | Generate delivery document for the transporter |
| E-way bill reference | Track e-way bill numbers for GST compliance |
| Dispatch confirmation | Confirm goods have left the facility |
| Update inventory | Deduct dispatched quantities from finished goods stock |

---

## Workflow

```
Customer PO exists (Accounts module)
              │
              ▼
Finished Goods available in Store
              │
              ▼
Dispatch team creates Dispatch Entry
              │
              ▼
  ┌───────────┴────────────┐
  │                        │
Packing List          Delivery Challan
(internal)            (accompanies truck)
  │                        │
  └───────────┬────────────┘
              │
              ▼
Goods dispatched → truck leaves
              │
              ▼
Finished Goods stock updated (Store)
              │
              ▼
Accounts module creates Sale Invoice
```

---

## Key Documents

### Delivery Challan
An internal transport document that accompanies every shipment. Contains:
- Challan number and date
- From address (factory)
- To address (customer site)
- Vehicle number
- Items, quantities, and weights
- Driver details

### E-Way Bill
Required under GST for movement of goods above ₹50,000. The e-way bill number is logged for compliance.

---

## Database Schema

```sql
-- Dispatch entries
CREATE TABLE dispatch_entries (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    dispatch_number text UNIQUE,
    dispatch_date   date NOT NULL,
    customer_po_id  uuid REFERENCES customer_pos(id),
    vehicle_number  text,
    driver_name     text,
    challan_number  text,
    eway_bill_no    text,
    status          text DEFAULT 'in_transit',  -- in_transit / delivered / cancelled
    remarks         text,
    created_by      uuid REFERENCES auth.users(id),
    created_at      timestamptz DEFAULT now()
);

-- Dispatch line items
CREATE TABLE dispatch_items (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    dispatch_id     uuid REFERENCES dispatch_entries(id) ON DELETE CASCADE,
    part_no         text,
    part_name       text,
    dispatched_qty  numeric,
    unit            text DEFAULT 'pcs'
);
```

> [!NOTE]
> Historical DDL: [dispatch](../erp/database/legacy/dispatch_schema.sql).
> See [database safety](../erp/database/README.md) before applying SQL.

---

# Module: NPD (New Product Development)

**Layout Component:** [`NpdLayout.jsx`](../erp/frontend/src/components/NpdLayout.jsx)  
**Theme Color:** Orange  
**Accessible by roles:** `npd`  

---

## Overview

The NPD module supports the **New Product Development** process — tracking prototype development, trials, and new part qualification from customer enquiry through approval.

---

## Tabs

### 1. Gantt Chart (`NpdGanttTab.jsx`)

Visual project timeline for all active NPD projects.

**Features:**
- Horizontal bar timeline (Gantt chart)
- One row per NPD project / part
- Milestones: Customer drawing received → Design → Prototype → Trial → Customer approval → Production
- Color coding: On-track (green) / At-risk (amber) / Delayed (red)
- Drag-to-adjust planned dates
- Filter by project status

**Fields per project:**
| Field | Description |
|-------|-------------|
| Part Name | New part under development |
| Customer | End customer |
| Project Start | Kickoff date |
| Planned Completion | Target date |
| Current Stage | Active milestone |
| Status | Active / On Hold / Completed |
| Owner | Responsible engineer |

---

### 2. Remarks (`NpdRemarksTab.jsx`)

Chronological log of comments, decisions, and status updates for each NPD project.

**Fields:**
| Field | Description |
|-------|-------------|
| Project | Linked NPD project |
| Date | Remark date |
| Remark | Freeform text |
| Posted By | User who added the remark |
| Category | Action / Decision / Info / Issue |

**Use cases:**
- Record customer feedback on samples
- Log trial results
- Note design changes
- Track customer approval status

---

## NPD Stage Gates

```
Stage 1: Customer Enquiry / RFQ received
         ↓
Stage 2: Feasibility review (can we make it?)
         ↓
Stage 3: Design / Drawing (internal / customer provided)
         ↓
Stage 4: Prototype production
         ↓
Stage 5: Customer sample submission
         ↓
Stage 6: Customer feedback / revision
         ↓
Stage 7: Customer approval / PPAP
         ↓
Stage 8: Production ready (hand-off to Production module)
```

---

## Database Schema

```sql
-- NPD projects
CREATE TABLE npd_projects (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    part_name       text NOT NULL,
    customer        text,
    start_date      date,
    planned_end     date,
    actual_end      date,
    current_stage   text,
    status          text DEFAULT 'active',
    owner           text,
    created_at      timestamptz DEFAULT now()
);

-- NPD remarks / activity log
CREATE TABLE npd_remarks (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id  uuid REFERENCES npd_projects(id) ON DELETE CASCADE,
    remark_date date NOT NULL,
    remark      text,
    category    text CHECK (category IN ('action','decision','info','issue')),
    posted_by   uuid REFERENCES auth.users(id),
    created_at  timestamptz DEFAULT now()
);
```

