# Module: Quality

**Layout Component:** [`QualityLayout.jsx`](../erp/frontend/src/components/QualityLayout.jsx)  
**Theme Color:** Rose / Red  
**Accessible by roles:** `quality`  

---

## Overview

The Quality module handles incoming material inspection, rejection tracking, visual inspection records, and supplier quality reporting. It bridges Purchase (inbound materials) and Production (process quality).

---

## Tabs

### 1. Inspection (`QualityInspectionTab.jsx`)

Logs **secondary operations and inspection records** for parts that require additional quality checks after primary machining.

**Re-uses `ProductionSecOpsTab`** as the entry form — both modules share the same form component, since secondary operations are part of quality verification.

**Features:**
- Record new inspection / secondary operation entry
- Edit existing entries
- Filter records by date range, part, operator
- Export to Excel

**Display fields:**
| Field | Description |
|-------|-------------|
| Date | Inspection date |
| Part No | Part being inspected |
| Operation | Type of secondary operation |
| Operator | Who performed it |
| Input Qty | Pieces received for inspection |
| OK Qty | Pieces accepted |
| Rejection Qty | Pieces rejected |
| Rejection Reason | Defect classification |
| Remarks | Additional notes |

**Database Table:** `inspection_reports` / `secondary_ops`

---

### 2. Rejection Pipeline (`QualityPipelineTab.jsx`)

Tracks the lifecycle of rejected parts — from identification through disposition.

**Pipeline Stages:**
```
Rejection Identified
        │
        ▼
   Under Review
        │
   ┌────┴────┐
   │         │
Rework    Scrap
   │         │
Returned  Write-off
to Floor
```

**Fields:**
| Field | Description |
|-------|-------------|
| Rejection Date | When rejection was identified |
| Part No | Rejected part |
| Source | Incoming (GRN) / In-process / Final |
| Quantity | Number of pieces |
| Defect Type | Dimension / Surface / Material / Other |
| Disposition | Rework / Scrap / Return to Supplier |
| Status | Open / Resolved |
| Resolved Date | When closed |
| Cost Impact | Estimated scrap/rework cost |

---

### 3. Entry Form (`QualityEntryTab.jsx`)

General quality data entry interface for logging inspection results against specific batches or GRN entries.

**Linked workflow:**
- Select a GRN → inspect received materials
- Record accepted and rejected quantities
- Update GRN quality status (`pending → accepted / rejected`)

---

### 4. Setup / Parameters (`QualitySetupTab.jsx`)

Configure quality inspection parameters and control limits.

**Configuration includes:**
- Defect type master list
- Inspection checkpoints per part
- Rejection threshold percentages
- USL / LSL (Upper/Lower Specification Limits) per part dimension — feeds into SPC tool

---

### 5. Supplier QA (`QualitySupplierTab.jsx`)

Tracks supplier-wise quality performance.

**Metrics per supplier:**
| Metric | Description |
|--------|-------------|
| Total GRNs | Number of receipts |
| Total Received | Total pieces received |
| Total Rejected | Total pieces rejected |
| Rejection % | Reject rate |
| PPM | Parts Per Million defect rate |
| Quality Rating | A / B / C classification |

**Features:**
- Trend charts per supplier over time
- CAPA (Corrective Action / Preventive Action) tracking
- Export supplier quality report

---

### 6. Quality Utilities (`qualityUtils.jsx`)

Shared helper components used across all quality tabs:

**`SectionHeader` component:**
```jsx
<SectionHeader icon={SomeIcon} title="Section Title" />
// Renders: bg-slate-100 header bar with icon + uppercase title
```

**Other utilities:**
- Status badge renderer (`present/accepted = green`, `rejected = red`, etc.)
- Date formatting helpers
- Excel export function (`exportInspExcel`)

---

## Integration Points

```
Purchase (GRN created)
        │
        ▼
Quality Inspection
  - Accept → GRN quality_status = 'accepted'
  - Reject → GRN quality_status = 'rejected'
                 + Rejection Pipeline entry
        │
        ▼
If Accepted:
  Store Module (raw material added to stock)
  
If Rejected:
  Supplier QA Tab (rejection stats updated)
  Accounts (debit note / return to supplier)
```

---

## Database Schema

```sql
-- Inspection reports
CREATE TABLE inspection_reports (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    report_date     date NOT NULL,
    part_no         text,
    operation_type  text,
    operator_id     uuid REFERENCES auth.users(id),
    input_qty       integer DEFAULT 0,
    ok_qty          integer DEFAULT 0,
    rejection_qty   integer DEFAULT 0,
    rejection_reason text,
    remarks         text,
    grn_id          uuid REFERENCES grn_entries(id),
    created_at      timestamptz DEFAULT now()
);

-- Quality rejection pipeline
CREATE TABLE quality_rejections (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    rejection_date  date NOT NULL,
    part_no         text,
    source          text CHECK (source IN ('incoming','in-process','final')),
    quantity        integer,
    defect_type     text,
    disposition     text CHECK (disposition IN ('rework','scrap','return')),
    status          text DEFAULT 'open',
    resolved_date   date,
    cost_impact     numeric DEFAULT 0,
    created_at      timestamptz DEFAULT now()
);
```

> [!NOTE]
> Historical DDL: [quality](../erp/database/legacy/quality_schema.sql) and
> [inspection](../erp/database/legacy/inspection_schema.sql).
> See [database safety](../erp/database/README.md) before applying SQL.

