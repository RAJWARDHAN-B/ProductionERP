# Module: HR (Human Resources)

**Layout Component:** [`HrLayout.jsx`](../daily-production-report/frontend/src/components/HrLayout.jsx)  
**Theme Color:** Pink  
**Accessible by roles:** `hr`  

---

## Overview

The HR module handles the full employee lifecycle from master data management to daily attendance, leave management, shift configuration, and payroll processing. It is tightly integrated with the **eSSL biometric bridge** that syncs punch data automatically.

---

## Tabs

### 1. Employee Master (`HrEmployeesTab.jsx`)

The central registry of all employees.

**Fields:**
| Field | Description |
|-------|-------------|
| Biometric ID | Unique ID programmed in the eSSL device |
| Employee Name | Full name |
| Department | Production, Quality, Store, etc. |
| Designation | Job title |
| Date of Joining | Employment start date |
| Shift | Default shift assignment (FK to shifts table) |
| Phone | Contact number |
| Email | Email address |
| Bank Account | For payroll disbursement |
| IFSC Code | Bank routing code |
| PAN / Aadhaar | Tax & identity documents |

**Features:**
- Add / Edit / Delete employees
- Sorted by biometric ID (numeric sort, falls back to lexicographic)
- Link employee to a shift (drives attendance calculation)
- View shift name inline (joined from `shifts` table)

**Database Table:** `employees`

---

### 2. Attendance (`HrAttendanceTab.jsx`)

Displays attendance records synced from the eSSL biometric device.

**Two views:**
- **Daily View** — All employees' attendance for a specific date
- **Monthly View** — Employee-wise attendance summary for a month (calendar grid)

**Attendance Fields (from `attendance_daily`):**
| Field | Description |
|-------|-------------|
| Attendance Date | Date of record |
| First In | First punch-in timestamp |
| Last Out | Last punch-out timestamp |
| Total Hours | Gross hours (last_out − first_in) |
| Lunch Hours | Deducted lunch break |
| Normal Hours | Capped at shift duration (8 or 8.5h) |
| OT Hours | Hours beyond shift end (only for eligible shifts) |
| Status | Present / Half Day / Absent / Late |
| Late Mins | Minutes late from shift start |
| Early Mins | Minutes left early before shift end |
| All Punches | JSON array of all punch timestamps |

**Pagination:** Uses `fetchAllPages()` utility to handle Supabase's 1000-row limit.

---

### 3. Manual Entry (`HrManualEntryTab.jsx`)

Allows HR to manually add or correct attendance records for exceptional cases (forgot to punch, device offline, etc.).

**Fields:**
| Field | Description |
|-------|-------------|
| Employee | Select from employee master |
| Date | Attendance date |
| Check In Time | Manual start time |
| Check Out Time | Manual end time |
| Duration | Auto-calculated |
| Reason | Justification for manual entry |

**Notifications:**  
On submission, sends a **Telegram message** to all users with `role = hr` or `role = admin` who have a `telegram_chat_id` configured.

**API Call:** `POST http://localhost:5000/notify-manual-attendance`

**Telegram Message Format:**
```
⚠️ Manual Attendance Update ⚠️
Employee: [Name]
Date: [Date]
Time: [HH:MM] to [HH:MM]
Duration: X hours
Reason: [reason]
🔗 View in HR Portal: https://gabrildpr.vercel.app/
```

---

### 4. Shift Settings (`HrShiftsTab.jsx`)

Configure the shifts that employees work. Drives attendance status calculation in the bridge.

**Sub-components:**
- `ShiftModal.jsx` — Add/edit a shift
- `ShiftTable.jsx` — List all shifts
- `ShiftBulkAssign.jsx` — Assign a shift to multiple employees at once
- `ShiftOverrides.jsx` — Override an employee's shift for specific dates
- `shiftAttendance.jsx` — View attendance filtered by shift

**Shift Fields:**
| Field | Description |
|-------|-------------|
| Name | Shift name (e.g., "1st shift", "General") |
| Start Time | `HH:MM` (e.g., "08:00") |
| End Time | `HH:MM` (e.g., "17:00") |
| Crosses Midnight | Boolean — for night shifts spanning midnight |

**Special shift names (8.5h normal window):**
- `"general"`, `"post general shift"`, `"post general"`
- All others get an 8.0h normal window

**OT-eligible shifts:** `"1st shift"`, `"evening shift"`

**Database Tables:** `shifts`, `employee_shift_overrides`

---

### 5. Calendar (`HrCalendarTab.jsx`)

Visual monthly calendar showing:
- **Company holidays** — marked in red
- **Leave days** per employee
- Useful for planning and payroll cut-off

**Database Tables:** `company_holidays`, `employee_leaves`

---

### 6. Leaves & PL (`HrLeavesTab.jsx`)

Manages employee leave applications and Paid Leave (PL) balance.

**Leave Types:**
- CL (Casual Leave)
- SL (Sick Leave)
- PL (Paid Leave / Earned Leave)

**Features:**
- Apply leave for an employee
- Approve / Reject leave requests
- Track PL balance (earned vs. consumed)
- Leave history per employee

**Database Table:** `employee_leaves`

---

### 7. Payroll (`HrPayrollTab.jsx`)

Monthly payroll processing based on attendance data.

**Inputs from attendance:**
- Normal hours worked
- OT hours
- Absent days (drives deductions)
- Leave days

**Payroll computation:**
- Daily rate = monthly CTC / 26 working days
- Absent deduction = absent_days × daily_rate
- OT pay = OT hours × (hourly rate × 1.5 or 2.0)
- PF / ESI deductions (if applicable)

**Output:**
- Payslip per employee
- Monthly payroll register (Excel export)

---

## Attendance Calculation Logic

Attendance status is computed by the **eSSL Bridge** (`bridge.py`), not in the UI. The HR module only displays the results.

```
Punches for one employee-day (sorted)
              │
     ┌────────┴────────┐
     │                 │
 1 punch only      2+ punches
     │                 │
  "Absent"        first_in = punches[0]
                  last_out = punches[-1]
                  gross_hours = last_out - first_in
                       │
              4+ punches?
              Yes: lunch = punches[1] → punches[2]
                   (if 15min ≤ gap ≤ 3h)
                       │
              work_hours = gross_hours - lunch_hours
                       │
              Shift assigned?
              ├── Yes: shift-aware logic
              │     normal_hours = capped at 8 or 8.5h
              │     late_mins / early_mins computed
              │     Status: Present / Half Day / Late / Absent
              └── No: fallback
                    work_hours ≥ 7h → Present
                    work_hours ≥ 4h → Half Day
                    else → Absent
```

**Late/Early Deduction Rules:**
| Combined mins (late + early) | Action |
|------------------------------|--------|
| > 50 mins | Half Day (normal_hours capped at 4h) |
| 30–50 mins | Deduct 2h from normal_hours |
| < 30 mins | No deduction |

---

## Database Schema

```sql
-- Employee master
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

-- Shifts
CREATE TABLE shifts (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name              text NOT NULL,
    start_time        time NOT NULL,  -- stored as 'HH:MM'
    end_time          time NOT NULL,
    crosses_midnight  boolean DEFAULT false,
    created_at        timestamptz DEFAULT now()
);

-- Per-day shift override
CREATE TABLE employee_shift_overrides (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id     uuid REFERENCES employees(id),
    override_date   date NOT NULL,
    shift_id        uuid REFERENCES shifts(id),
    UNIQUE (employee_id, override_date)
);

-- Raw biometric punches (written by bridge)
CREATE TABLE attendance_logs (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    biometric_id    text NOT NULL,
    punch_time      timestamptz NOT NULL,
    punch_type      text CHECK (punch_type IN ('IN', 'OUT', 'OT')),
    UNIQUE (biometric_id, punch_time)
);

-- Computed daily summaries (written by bridge)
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

-- Company holidays
CREATE TABLE company_holidays (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    date    date NOT NULL,
    name    text NOT NULL
);

-- Employee leaves
CREATE TABLE employee_leaves (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    employee_id     uuid REFERENCES employees(id),
    leave_date      date NOT NULL,
    leave_type      text CHECK (leave_type IN ('CL','SL','PL')),
    status          text DEFAULT 'pending',
    reason          text,
    approved_by     uuid REFERENCES auth.users(id),
    created_at      timestamptz DEFAULT now()
);
```

