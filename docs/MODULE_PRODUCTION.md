# Module: Production

**Layout Component:** [`ProductionLayout.jsx`](../daily-production-report/frontend/src/components/ProductionLayout.jsx)  
**Theme Color:** Indigo  
**Accessible by roles:** `production`, `material`  

---

## Overview

The Production module is the core of the ERP. It allows production floor operators to:
- Submit daily production shift reports per machine
- Log secondary/inspection operations
- View OEE (Overall Equipment Effectiveness) metrics
- Track raw material usage

---

## Tabs

### 1. Production Report (`ProductionReportTab.jsx`)

The primary data-entry screen for shift-level machine production.

**Fields captured per entry:**
| Field | Type | Description |
|-------|------|-------------|
| Date | date | Shift date |
| Shift | select | 1st / 2nd |
| Machine No | number | 1–25 |
| Operator Name | text | From operator master |
| Part No | text/select | Part number |
| Barcode | text | Part barcode |
| Prod/Hr | number | Standard production rate |
| Actual Production | number | Actual pieces produced |
| Available Hours | number | 0–12 hours |
| Rejection | number | Pieces rejected (recorded) |
| End Pieces | number | Leftover pieces at shift end |
| Machine Status | select | Running / Breakdown / etc. |
| Why Reason | text | Root cause for below-target |
| Remarks | text | Freeform shift notes |
| Absent Operators | multi-select | Operators absent that shift |

**Computed Fields (auto-calculated):**
- `output_hours = actual_production / prod_per_hr`
- `utilization = (output_hours / available_hours) × 100`

**Database Table:** `production_reports`

**Key Features:**
- Form validation before submission
- Edit existing entries
- Filter by date range, shift, machine
- Export to Excel via backend API (`GET /export-excel`)
- Print-friendly view

---

### 2. Secondary Operations (`ProductionSecOpsTab.jsx`)

Tracks secondary/post-production operations (deburring, washing, inspection, etc.) on parts that go through additional processing after primary machining.

**Fields:**
| Field | Description |
|-------|-------------|
| Date | Operation date |
| Part No | Part being processed |
| Operation Type | Type of secondary operation |
| Operator | Operator performing the operation |
| Quantity | Pieces processed |
| Rejection | Pieces rejected in this operation |
| Remarks | Notes |

**Database Table:** `secondary_ops` / `inspection_reports`

> [!NOTE]
> This tab is also embedded inside the Quality module's `QualityInspectionTab` for cross-departmental inspection logging.

---

### 3. OEE Report (`ProductionOEETab.jsx`)

Displays **Overall Equipment Effectiveness** metrics aggregated from production report data.

**OEE Formula:**
```
OEE = Availability × Performance × Quality

Availability  = Actual Run Time / Planned Production Time
Performance   = (Ideal Cycle Time × Total Count) / Run Time
Quality       = Good Count / Total Count
```

**Visualizations:**
- Bar charts per machine (using Recharts)
- Trend lines over selected date range
- Machine-wise utilization heatmap

---

### 4. Material Tab (`ProductionMaterialTab.jsx`)

Tracks raw material issued to the production floor.

**Features:**
- View material requisitions raised from Store
- Confirm material receipt on the floor
- Link materials to specific production batches

---

## Data Flow

```
Operator logs in
       │
       ▼
ProductionLayout (tab selection)
       │
  ┌────┴────────────┐
  │                 │
  ▼                 ▼
Production       Secondary Ops
Report Form      Form
  │                 │
  └────┬────────────┘
       │  supabase.from('production_reports').insert()
       ▼
  Supabase DB
       │
       ├──► Excel Export (via Node.js backend)
       └──► Admin Analytics Tab
```

---

## Excel Export

**Endpoint:** `GET http://localhost:5000/export-excel`  
**Auth:** None (internal service)

**Output Columns:**
Date, Shift, Machine, Operator, Part No, Barcode, Prod/Hr, Actual Prod, Avail Hrs, Rec. Rej, End Pcs, Output Hrs, Util %, Why Reason, Remarks

**Sheet includes:**
- Title row (merged A1:O2)
- Styled header row (blue background)
- Data rows
- Summary row: totals for Prod/Hr, Actual Production; averages for Output Hrs, Utilization
- Absent Operators section

---

## Database Table: `production_reports`

```sql
CREATE TABLE production_reports (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    date             date NOT NULL,
    shift            text CHECK (shift IN ('1st', '2nd')),
    machine_no       integer CHECK (machine_no BETWEEN 1 AND 25),
    operator_name    text NOT NULL,
    part_no          text NOT NULL,
    barcode          text,
    prod_per_hr      integer NOT NULL,
    actual_production integer NOT NULL,
    available_hours  numeric CHECK (available_hours BETWEEN 0 AND 12),
    why_reason       text,
    rejection        integer DEFAULT 0,
    end_pieces       integer DEFAULT 0,
    output_hours     numeric,         -- computed: actual_production / prod_per_hr
    utilization      numeric,         -- computed: output_hours / available_hours * 100
    machine_status   text,
    remarks          text,
    absent_operators text[] DEFAULT '{}',
    created_at       timestamptz DEFAULT now(),
    user_id          uuid REFERENCES auth.users(id)
);
```

**RLS Policies:**
- All authenticated users can INSERT, SELECT, UPDATE, DELETE their own or all reports (factory-wide visibility)

