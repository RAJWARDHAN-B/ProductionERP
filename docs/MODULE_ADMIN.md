# Module: Admin Panel

**Layout Component:** [`AdminPanel.jsx`](../daily-production-report/frontend/src/components/AdminPanel.jsx)  
**Theme Color:** Emerald  
**Accessible by:** `admin@gabril.com` only (hardcoded bypass, no role DB check)  

---

## Overview

The Admin Panel is the system control center. The admin user has access to every piece of master data, all production submissions, analytics, and user management. It is intentionally restricted to a single hardcoded admin account.

---

## Tabs

### 1. Analytics (`AdminAnalyticsTab.jsx`)

Executive dashboard with cross-module KPIs and charts.

**Metrics displayed:**
| Metric | Source |
|--------|--------|
| Total production today / this week / this month | `production_reports` |
| Utilization % by machine (bar chart) | `production_reports` |
| OEE trend (line chart) | Computed from production data |
| Rejection rate trend | `inspection_reports` |
| Purchase spend this month | `purchase_orders` |
| Open POs count | `purchase_orders` |
| Attendance summary today | `attendance_daily` |

**Libraries used:**
- Recharts (bar charts, line charts, pie charts)

---

### 2. Submissions / Reports (`AdminReportsTab.jsx`)

Shows all production report submissions across all operators.

**Features:**
- Filter by: date range, shift, machine number, operator, part number
- Edit any submission
- Delete any submission
- View raw data table
- Bulk export to Excel (via `/export-excel` backend endpoint)

---

### 3. Purchase Orders (`AdminPoManagementTab.jsx`)

Admin-level view of all purchase orders across the system.

**Features:**
- View all POs regardless of status
- Approve POs (change status from `pending` → `approved`)
- Cancel POs
- View PO audit log (`po_logs`)
- Filter by supplier, status, date range

---

### 4. Machines (`AdminMachinesTab.jsx`)

Master data for factory machines.

**Fields:**
| Field | Description |
|-------|-------------|
| Machine No | 1–25 |
| Machine Name | Descriptive name |
| Type | CNC / VMC / Press / etc. |
| Make / Model | Manufacturer and model |
| Status | Active / Under Maintenance / Retired |
| Installation Date | When commissioned |
| Last Maintenance | Most recent service date |

**Features:**
- Add / Edit / Delete machines
- Used as dropdown options in Production Report form

---

### 5. Parts & Barcodes (`AdminPartsTab.jsx`)

Master data for manufactured parts.

**Fields:**
| Field | Description |
|-------|-------------|
| Part No | Unique identifier |
| Part Name | Description |
| Barcode | Barcode value |
| Standard Prod/Hr | Expected production rate |
| Machine Assignment | Which machines run this part |
| Drawing No | Engineering drawing reference |
| Customer | End customer for this part |

**Features:**
- Add / Edit / Delete parts
- Parts appear in Production Report dropdowns
- Barcode lookup

---

### 6. Operators (`AdminSimpleListTab.jsx` — "operators")

Master list of machine operators.

**Fields:**
| Field | Description |
|-------|-------------|
| Operator Name | Full name |
| Employee Code | Optional link to HR module |
| Department | Production area |
| Status | Active / Inactive |

**Features:**
- Add / Edit / Delete operators
- Inactive operators are hidden from Production Report dropdowns

---

### 7. Why Reasons (`AdminSimpleListTab.jsx` — "why")

Master list of "Why Reasons" — root causes for below-target production.

**Examples:**
- Machine Breakdown
- Power Failure
- Material Shortage
- Tool Breakage
- Operator Absent
- Quality Issue

**Usage:** Dropdown in Production Report form's "Why Reason" field.

---

### 8. Remarks (`AdminRemarksTab.jsx`)

Master list of common **shift remarks** templates.

**Examples:**
- Production running smoothly
- Preventive maintenance done
- Material received late
- New part setup done

**Usage:** Autocomplete suggestions in Production Report remarks field.

---

### 9. User Access (`AdminApprovalsTab.jsx`)

Manages user accounts and role assignments.

**Fields:**
| Field | Description |
|-------|-------------|
| Email | User email |
| Is Approved | true / false |
| Role | production / purchase / accounts / store / quality / hr / dispatch / npd |
| Telegram Chat ID | For HR/admin notification alerts |

**Workflow:**
1. User registers via "Authorized Personnel Sign Up"
2. Record appears here with `is_approved = false`
3. Admin sets `is_approved = true` and assigns `role`
4. User can now log in

**Admin can also:**
- Revoke access (set `is_approved = false`)
- Change role
- Configure Telegram chat ID for notifications

---

### 10. Suppliers (`AdminSuppliersTab.jsx`)

Admin-level view of supplier master — same data as Purchase module's Suppliers tab, but accessible to admin for oversight.

---

## Admin-Only Capabilities Summary

| Capability | Tab |
|-----------|-----|
| View all production submissions | Submissions |
| Edit/delete any production record | Submissions |
| Approve purchase orders | Purchase Orders |
| Manage all master data | Machines, Parts, Operators, Why, Remarks |
| Approve/revoke user access | User Access |
| Assign user roles | User Access |
| Configure Telegram notifications | User Access |
| Cross-module analytics | Analytics |

---

## Security Note

> [!CAUTION]
> The admin account (`admin@gabril.com`) bypasses the `user_approvals` table check entirely. This means if an attacker gains access to this email+password in Supabase Auth, they have full system access. Ensure strong password and 2FA is configured in Supabase for this account.

The check in `App.jsx`:
```javascript
if (currentSession.user.email === 'admin@gabril.com') {
  setIsApproved(true);
  setSession(currentSession);
  setLoading(false);
  return; // ← skips user_approvals check
}
```

