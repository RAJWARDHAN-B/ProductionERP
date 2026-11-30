# Gabril ERP - Consolidated Todo List

This document consolidates all planned tasks, feature requests, and questions for the Gabril ERP application.

## 1. Deployment & General
- [x] Deploy frontend on Vercel
- [x] Deploy backend on Render
- [x] Add a cronjob to backend
- [ ] Change deployed link name to "gabrilerp"
- [ ] All data to be visible on the admin panel

## 2. Authentication & Users
- [ ] When a user registers, they should only be able to login if an admin approves it.
- [ ] Only add 2-3 emails to login as operator for now (e.g., `operator@gabril.in`, `production@gabril.in`), bypassing the need for admin approval initially.
- [ ] Give change password option to admin *(NOT NEEDED)*

## 3. General UI/UX & Formatting
- [ ] Fix dropdowns throughout the app.
- [ ] Show barcodes using `react-barcode` in DPR (Daily Production Report).
- [ ] Add text representation for amount below the numeric amount (e.g., amount in words).
- [ ] When "numbers" is selected as unit, quantity should only be integers; when "kgs" is selected, allow decimals.
- [ ] Give gram option for "kgs" and accept decimals.
- [ ] Show detailed view of where the raw material is consumed (on which machine).

## 4. Purchase & Invoicing
- [ ] **Purchase Service Flow:** Verify flow.
- [ ] **Item Types:** Add option for raw material or others: `GIPL/PUR/F07` for others, `06` for raw material.
- [ ] **Reference Number:** Prefill with PO number by default, but keep it editable.
- [ ] Add a text field to enter "Repeat PO" or other custom remarks.
- [ ] Handle dynamic rates (rate keeps changing for items).
- [ ] Add "AS" terms and conditions.
- [ ] Add shipping info: "Dispatched through Supplier Transport, Mode/Terms of Payment: 45 Days".
- [ ] **GST Logic:**
  - If GSTIN starts with `27`, apply CGST/SGST (NO IGST). Otherwise, apply IGST.
  - If IGST: Apply direct INPUT IGST @ (e.g., 18%).
  - If CGST/SGST: Divide the GST percentage into INPUT CGST and INPUT SGST (e.g., 18% becomes 9% and 9%).
- [ ] **PO Amendments:**
  - Verify if multiple amendments are recorded and stored for a PO, and if they are visible to the admin.
  - Require admin approval after 2 amendments.
- [ ] **Invoice Verification:** The user should enter the quantity and rate, and the system should only accept it if it matches the GRN. *Do not show GRN data to the user to prevent copying; just indicate match/no match.*
- [ ] **Flow Update:** Quality check comes before invoice (invoice is not in that flow).

## 5. Production & Operations
- [ ] Handle parts that may require third and fourth operations.
- [ ] Create machine-wise lots.
- [ ] Define Daily Work In Progress (WIP) report fields and required inputs.
- [ ] Define the flow after secondary operations.

## 6. Quality & Inspection
- [ ] **Inspection:** Add PDI (Pre-Dispatch Inspection) report.
- [ ] Implement daily inspection from the second tab in Quality.

## 7. Dispatch
- [ ] Implement general dispatch flow.
- [ ] Create a profile for dispatch showing dispatch details and WIP.
- [ ] Handle daily work in progress report routing to dispatch (entire process managed by Gahwale sir).

## 8. HRMS (Salary, Leave, Attendance, Roles)
- [ ] Build HRMS platform for salary, leave, attendance, etc.
- [ ] **Employee Profiles:** Enter employee details once, and the name auto-populates elsewhere.
- [ ] **Attendance & Leaves:**
  - Handle exceptions: site visit (punching miss), missed punch, late mark deduction.
  - Leave types: emergency leave, manual leave, sick leave, casual leave.
  - Define rules: probation period applicability for leaves, leave approval workflow.
  - Gate passes: general gate pass and office gate pass.
- [ ] **Payroll & Salary:**
  - Define how payroll is calculated and how base pay is assigned.
  - Handle salary increases.
  - Manage salary deductions, and salary advance requests/approvals.
- [ ] **Roles:** Define roles and their specific attendance criteria.

## 9. Future Enhancements
- [ ] WhatsApp chatbot integration for purchase, etc.
- [ ] Integration with Tally Prime.

## 10. Questions to Clarify
- [ ] What specific filters are needed across the app?
- [ ] Any other doubts or specific requirements?



in production dashboard, we can currently create as many items as we want, but that should be limited by the material, production has, like it has to request material if they have to use it. and show that material quantity in production dashboard too.

## 11. Attendance Bridge — Future Improvement
- [ ] **Local Attendance Processing:** Currently, after any shift override (per-day shift change via HR calendar), `recalculate_attendance.py` must be re-run manually to recompute attendance_daily rows.
  - **Future goal:** Fetch biometric punch logs (raw timestamps) directly from the ESSL device/API and process all attendance calculations (shift detection, OT, late/early deductions, status) locally in the browser — eliminating the dependency on the Python bridge script for recalculation.
  - This will allow real-time shift overrides with instant recalculated results without any manual script runs.



setup this
FactoryOS/
├── AGENTS.md
├── PLAN.md
├── README.md
├── docs/
│   ├── ARCHITECTURE.md
│   ├── PRODUCT.md
│   └── DECISIONS.md
└── ...


skills/
├── supabase-schema.md
├── supabase-table.md
├── add-crud-module.md
├── add-dashboard.md
├── production-domain.md
├── attendance.md
├── customer-customization.md
├── database-migration.md
└── deployment.md


# FactoryOS Skills

| Skill | Use when |
|---|---|
| Supabase Schema | Database investigation |
| Supabase Table | Investigating a specific table |
| CRUD Module | Adding an entity/module |
| Dashboard | Adding analytics |
| Production | Modifying production logic |
| Attendance | Modifying HRMS/eSSL |
| Customer Customization | Adding customer-specific behavior |
| Migration | Changing database schema |
| Deployment | Preparing a customer deployment |

attendance less than 1 hr i.e. total time less than 1 hr that would be absent
leaves can only be used like 0.5 hrs, 

show weekly off and paid leaves too in the payroll table
show late time, how many total minutes late, or early
paid leaves should be editable 
last row is total of all columns in payroll
OT amount Calculations is applicable only for First & Evening shift not for general & Post general shift

monthly backup sent to hr telegram bot.

different telegram bots, production, hr, store, purchase, admin etc. 




OT should not be visible on one login id

doj + date of confirmation to be added, system notify the pending confirmation activities
7 day limit to confirm before and after
the hr will confirm if probation period is over or not.

late coming/early going deductions to be auto filled acc. to rule

training plan

contractual bonus should be 200
remove OT from rules


Stores:
min stock approval needed for rm
and min stock not editable

quality steps diff colour in stores part lifecycle

NPD:
instead of diff. divs for each part, have a dropdown and expand the gantt chart visual a bit, like horizontal graphs and customizable.

two different tabs in payroll only, staff and contractual

CFT Team Mtg (Exp)CFT Team MtgQuote Submitted (Exp)Customer PO (Exp)Customer PORM Enquiry/Order (Exp)RM Receipt (Exp)Tooling E

paid leave
every month 1.5 days added, starting after probation period.

also those who attend office on Thursdays
if staff -> they can take leave on any other day
if contractual -> added in OT

leave apply too many days, in manual entry

shift wise employees should also be visible


okayy, so now in [HrLayout.jsx](file;file:///d%3A/PROGRAMMING/Internships_assignments/GabrilDPR/daily-production-report/frontend/src/components/HrLayout.jsx) these are the rules for attendance:
1. the present mark should only be given when the person punches in before or at shift start time and punches out after or on shift end time
2. if the person leaves before 1, then show half day, but show the working hours too
3. if condition 1 is not satisfied, like a person punches in after the shift in time, then that is shown as late mark.

when clicked on rework quantity it should show in detailed view 
how many rework for total length
how many rework for facing, whatever, polishing or plating, etc.


job work supplier
ishika metals... items go there for plating.


arrange all the tabs in sidebar, just like admin panel, and only keep relevant tabs in relevant roles.
keep the UI consistent and intuitive

change the initial invoice flow, create a tree or flowchart for the entire process from initial till end.


attendance condition.

e-way bill api -> accounts

calculate weekly off after that day is over, like after 1st week 1 weekly off, then after 2nd week 2nd weekly off
same for holiday
