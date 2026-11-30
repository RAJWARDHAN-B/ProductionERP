# Database Schema Reference

> Historical schema reference, not a verified inventory of the deployed database.
> SQL files moved to [erp/database/legacy](../erp/database/legacy/); they do not
> contain every table or subsequent alteration. Read the
> [database safety notes](../erp/database/README.md) before applying anything.

---

## Table Index

| Table | Module | SQL File |
|-------|--------|----------|
| `production_reports` | Production | `supabase.sql` |
| `user_approvals` | Auth/Admin | `supabase.sql` |
| `machines` | Admin | `admin_schema.sql` |
| `parts` | Admin | `admin_schema.sql` |
| `operators` | Admin | `admin_schema.sql` |
| `why_reasons` | Admin | `admin_schema.sql` |
| `remarks_master` | Admin | `admin_schema.sql` |
| `suppliers` | Purchase | `purchase_accounts_schema.sql` |
| `purchase_items` | Purchase | `purchase_accounts_schema.sql` |
| `purchase_orders` | Purchase | `purchase_accounts_schema.sql` |
| `po_items` | Purchase | `purchase_accounts_schema.sql` |
| `po_logs` | Purchase | `purchase_accounts_schema.sql` |
| `grn_entries` | Purchase | `purchase_accounts_schema.sql` |
| `grn_items` | Purchase | `purchase_accounts_schema.sql` |
| `supplier_invoices` | Accounts | `purchase_accounts_schema.sql` |
| `ledger_groups` | Accounts | `purchase_accounts_schema.sql` |
| `ledgers` | Accounts | `purchase_accounts_schema.sql` |
| `customers` | Accounts | `purchase_accounts_schema.sql` |
| `finished_goods` | Accounts/Store | `purchase_accounts_schema.sql` |
| `customer_pos` | Accounts | `sale_bills_schema.sql` |
| `customer_po_items` | Accounts | `sale_bills_schema.sql` |
| `sale_bills` | Accounts | `sale_bills_schema.sql` |
| `sale_bill_items` | Accounts | `sale_bills_schema.sql` |
| `billing_accounts` | Accounts | `purchase_accounts_schema.sql` |
| `inspection_reports` | Quality | `inspection_schema.sql` |
| `quality_rejections` | Quality | `quality_schema.sql` |
| `material_requisitions` | Store | `material_requisition_schema.sql` |
| `mrn_items` | Store | `material_requisition_schema.sql` |
| `dispatch_entries` | Dispatch | `dispatch_schema.sql` |
| `dispatch_items` | Dispatch | `dispatch_schema.sql` |
| `employees` | HR | `admin_schema.sql` |
| `shifts` | HR | `admin_schema.sql` |
| `employee_shift_overrides` | HR | `shift_overrides_migration.sql` |
| `attendance_logs` | HR/Bridge | (from bridge) |
| `attendance_daily` | HR/Bridge | (from bridge) |
| `company_holidays` | HR | `admin_schema.sql` |
| `employee_leaves` | HR | `admin_schema.sql` |

---

## Core Auth Tables

### `user_approvals`
Controls which users can log in and what role they have.

```sql
CREATE TABLE user_approvals (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email           text NOT NULL UNIQUE,
    is_approved     boolean DEFAULT false,
    role            text DEFAULT 'production',
    telegram_chat_id text,
    created_at      timestamptz DEFAULT now()
);
```

**Roles:** `production`, `purchase`, `accounts`, `store`, `quality`, `hr`, `dispatch`, `npd`, `material`

---

## Production Tables

### `production_reports`
```sql
CREATE TABLE production_reports (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    date             date NOT NULL,
    shift            text CHECK (shift IN ('1st', '2nd')),
    machine_no       text, -- admin_schema.sql changes the original integer column
    operator_name    text NOT NULL,
    part_no          text NOT NULL,
    barcode          text,
    prod_per_hr      integer,
    actual_production integer,
    available_hours  numeric CHECK (available_hours BETWEEN 0 AND 12),
    why_reason       text,
    rejection        integer DEFAULT 0,
    end_pieces       integer DEFAULT 0,
    output_hours     numeric,
    utilization      numeric,
    machine_status   text,
    remarks          text,
    absent_operators text[] DEFAULT '{}',
    created_at       timestamptz DEFAULT now(),
    user_id          uuid REFERENCES auth.users(id)
);
```

---

## Admin Master Tables

### `machines`
```sql
CREATE TABLE machines (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    machine_no       integer UNIQUE,
    machine_name     text,
    machine_type     text,
    make_model       text,
    status           text DEFAULT 'active',
    installation_date date,
    last_maintenance  date
);
```

### `parts`
```sql
CREATE TABLE parts (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    part_no          text UNIQUE NOT NULL,
    part_name        text,
    barcode          text,
    std_prod_per_hr  integer,
    drawing_no       text,
    customer         text
);
```

### `operators`
```sql
CREATE TABLE operators (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name    text NOT NULL,
    emp_code text,
    dept    text,
    active  boolean DEFAULT true
);
```

---

## Purchase Tables

### `suppliers`
```sql
CREATE TABLE suppliers (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        text NOT NULL,
    contact     text,
    phone       text,
    email       text,
    address     text,
    gst_number  text,
    category    text,
    payment_terms text,
    bank_details text,
    created_at  timestamptz DEFAULT now()
);
```

### `purchase_orders`
```sql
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
```

### `grn_entries`
```sql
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
```

---

## HR & Attendance Tables

### `employees`
```sql
CREATE TABLE employees (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    biometric_id    text UNIQUE NOT NULL,
    name            text NOT NULL,
    department      text,
    designation     text,
    date_of_joining date,
    shift_id        uuid REFERENCES shifts(id),
    phone           text,
    email           text,
    bank_account    text,
    ifsc_code       text,
    pan_number      text,
    created_at      timestamptz DEFAULT now()
);
```

### `shifts`
```sql
CREATE TABLE shifts (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name              text NOT NULL,
    start_time        text NOT NULL,   -- 'HH:MM' string
    end_time          text NOT NULL,
    crosses_midnight  boolean DEFAULT false,
    created_at        timestamptz DEFAULT now()
);
```

### `attendance_logs` (written by bridge)
```sql
CREATE TABLE attendance_logs (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    biometric_id    text NOT NULL,
    punch_time      timestamptz NOT NULL,
    punch_type      text CHECK (punch_type IN ('IN','OUT','OT')),
    UNIQUE (biometric_id, punch_time)
);
```

### `attendance_daily` (written by bridge)
```sql
CREATE TABLE attendance_daily (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    biometric_id    text NOT NULL,
    employee_id     uuid REFERENCES employees(id),
    attendance_date date NOT NULL,
    first_in        timestamptz,
    last_out        timestamptz,
    all_punches     jsonb,
    total_hours     numeric,
    lunch_hours     numeric,
    normal_hours    numeric,
    ot_hours        numeric,
    status          text CHECK (status IN ('Present','Half Day','Absent','Late')),
    late_mins       integer DEFAULT 0,
    early_mins      integer DEFAULT 0,
    UNIQUE (biometric_id, attendance_date)
);
```

### `employee_shift_overrides`
```sql
CREATE TABLE employee_shift_overrides (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id     uuid REFERENCES employees(id),
    override_date   date NOT NULL,
    shift_id        uuid REFERENCES shifts(id),
    UNIQUE (employee_id, override_date)
);
```

---

## Accounts Tables

### `ledger_groups`
```sql
CREATE TABLE ledger_groups (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name    text NOT NULL UNIQUE,
    parent  text
);
```

### `ledgers`
```sql
CREATE TABLE ledgers (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            text NOT NULL,
    group_id        uuid REFERENCES ledger_groups(id),
    opening_balance numeric DEFAULT 0,
    dr_cr           text CHECK (dr_cr IN ('Dr','Cr')),
    created_at      timestamptz DEFAULT now()
);
```

### `sale_bills`
```sql
CREATE TABLE sale_bills (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_po_id  uuid REFERENCES customer_pos(id),
    invoice_number  text UNIQUE,
    invoice_date    date,
    subtotal        numeric,
    gst_percent     numeric,
    tax_amount      numeric,
    grand_total     numeric,
    created_at      timestamptz DEFAULT now()
);
```

---

## Row Level Security (RLS) Overview

All tables have RLS enabled. General policy pattern:

```sql
-- Allow authenticated users to SELECT all rows
CREATE POLICY "Authenticated can read" ON some_table
  FOR SELECT TO authenticated USING (true);

-- Allow authenticated users to INSERT
CREATE POLICY "Authenticated can insert" ON some_table
  FOR INSERT TO authenticated WITH CHECK (true);

-- Allow users to UPDATE/DELETE their own rows
CREATE POLICY "Users own rows" ON some_table
  FOR UPDATE TO authenticated
  USING (created_by = auth.uid());
```

> [!NOTE]
> The backend uses the **Service Role Key** which bypasses RLS entirely. This is intentional for the Excel export and Telegram notification endpoints, which need unrestricted data access.

