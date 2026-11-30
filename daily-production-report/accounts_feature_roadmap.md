# Gabril Industries ERP — Accounts Feature Roadmap

> Inspired by Tally Prime, tailored for Gabril Industries manufacturing operations.
> Features are sorted **P1 → P4** (critical → nice-to-have).
> Each feature includes a **layman description** (what the team member experiences) and a **technical description** (how it works under the hood).

---

## ✅ Already Implemented

| Feature | Where |
|---|---|
| 3-Way Match (GRN → Invoice → Payment) | Accounts → Pending Invoices |
| Supplier Invoice Billing | Accounts → Purchase Billing |
| Payment Approvals with partial payments | Accounts → Payments |
| Advance Payments against POs | Accounts → PO Advances |
| Billing Accounts (bank master) | Accounts → Billing Accounts |
| Customer POs & Sale Billing | Accounts → Customer POs / Sale Billing |
| Payment Status tracker (45-day cycle) | Accounts → Payment Status |

---

## P1 — Critical / Foundation (Do First)

---

### 1.1 Ledger / Chart of Accounts

**Layman:** Think of this as the company's master list of all money buckets — like "Cash Account," "Bank Account (HDFC)," "Sundry Creditors" (money owed to suppliers), "Sundry Debtors" (money owed by customers). Every single rupee that comes in or goes out must be assigned to one of these buckets. This is the backbone of all accounting — without it, nothing else makes sense.

**Technical:** Create a `ledgers` table with fields: `name`, `group` (enum: Capital, Loans, Fixed Assets, Current Assets, Current Liabilities, Income, Expenses, etc.), `opening_balance`, `opening_balance_type` (`Dr`/`Cr`), `gstin` (for party ledgers), `parent_group_id` (for sub-ledgers). All vouchers (payments, receipts, purchases, sales) will debit/credit ledger pairs to maintain a running balance. The UI should support CRUD operations with search/filter.

**Supabase Tables:** `ledgers`, `ledger_groups`

---

### 1.2 Double-Entry Journal / Voucher Engine

**Layman:** In proper accounting, every transaction has two sides. If you pay ₹5,000 cash to a supplier, your "Cash" bucket goes down by ₹5,000 and the "Supplier" bucket also goes down by ₹5,000 (you owe them less). This feature makes the system automatically record both sides of every payment, receipt, and expense — just like Tally does — so the books always balance.

**Technical:** Create a `vouchers` table (type: `Payment`, `Receipt`, `Purchase`, `Sales`, `Journal`, `Contra`, `Debit Note`, `Credit Note`) and a `voucher_entries` table (each row = one Dr or Cr leg: `ledger_id`, `amount`, `type: Dr|Cr`). A voucher is valid only if `SUM(Dr) === SUM(Cr)`. Existing payment_approvals flow should automatically generate a `Payment` voucher when marked paid. Trigger or RLS hook in Supabase to validate balance.

**Supabase Tables:** `vouchers`, `voucher_entries`

---

### 1.3 Balance Sheet (Real-Time)

**Layman:** The Balance Sheet is the big picture summary — at any point in time, it shows everything the company owns (Assets: cash, machinery, money customers owe) vs. everything the company owes (Liabilities: bank loans, supplier dues). This matches exactly what you see in the Tally screenshot. The numbers should update automatically as payments are made.

**Technical:** A computed view that aggregates ledger balances grouped by `ledger_group`. Assets = Cash + Bank + Debtors + Fixed Assets + Investments. Liabilities = Capital + Loans + Creditors + P&L. Render as a two-column layout. Use Supabase view or a client-side reduction over all `voucher_entries` grouped by `ledger.group`. Needs `opening_balance` support to carry forward from a financial year start.

**UI Component:** `BalanceSheetTab` in AccountsLayout

---

### 1.4 Profit & Loss Statement

**Layman:** This tells you whether the company made money or lost money in a given time period. On one side, all income (money from selling goods). On the other side, all expenses (raw material costs, salaries, electricity, etc.). The difference is Profit or Loss. Management looks at this every month.

**Technical:** P&L is a filtered ledger group view: Income groups (Sales, Other Income) minus Expense groups (Purchase, Direct Expenses, Indirect Expenses). Computed from `voucher_entries` filtered by `financial_year` date range. Support period selector (monthly, quarterly, yearly). Closing stock adjustments hook into production reports.

**UI Component:** `ProfitLossTab` in AccountsLayout

---

### 1.5 GST Ledger & Tax Reports (GSTR-1, GSTR-3B)

**Layman:** Every sale and purchase has GST attached to it (18%, 12%, 5% etc.). The government requires Gabril to file monthly reports showing: how much GST they collected from customers, how much GST they paid to suppliers, and how much they need to actually pay to the government (the difference). This feature organizes all those numbers automatically.

**Technical:** Tag every `supplier_invoice` and `sale_bill` with `hsn_code`, `gst_rate`, `cgst_amount`, `sgst_amount`, `igst_amount`. Create a monthly aggregation view for GSTR-1 (outward supplies) and GSTR-3B (summary). Input Tax Credit (ITC) = sum of GST on purchase invoices. Output Tax = sum of GST on sales. Net payable = Output - ITC. Export to Excel (using ExcelJS, already installed).

**Supabase Tables:** Add GST columns to `supplier_invoices`, `sale_bills`

---

## P2 — High Priority (Build After P1)

---

### 2.1 Accounts Receivable (Debtors Aging)

**Layman:** When Gabril sells goods to a customer, the customer doesn't always pay immediately. This feature tracks all money that customers owe Gabril — and for how long. It shows you buckets like "Overdue 0-30 days," "Overdue 31-60 days," "Overdue 60+ days" so the accounts team knows who to call and follow up with.

**Technical:** Query `sale_bills` where `payment_status != 'paid'`. Calculate aging buckets based on `invoice_date` + agreed payment terms. Show per-customer outstanding, total across company, and overdue flags. A "Mark Received" button should create a `Receipt` voucher, credit the customer's ledger, debit the bank/cash ledger, and update `sale_bills.payment_status`.

**UI Component:** `DebtorsTab` in AccountsLayout

---

### 2.2 Accounts Payable (Creditors Aging)

**Layman:** The flip side of the above — this tracks all money Gabril owes to its suppliers. The existing 45-day payment status tracker is a basic version of this. A full Creditors Aging view shows overdue payments sorted by urgency so the accounts team can prioritize who to pay first and never miss a deadline.

**Technical:** Extend the existing `supplier_invoices` query. Calculate aging from `grn_entries.grn_date + 45 days`. Bucket into: Not Due, 0-15 days, 16-30 days, 30+ days overdue. Integrate with existing `payment_approvals` flow. Show total outstanding per supplier. Add a "Schedule Payment" feature that creates a future-dated payment entry.

**Enhancement to:** existing `Payment Status` tab

---

### 2.3 Bank Reconciliation

**Layman:** At the end of every month, the accounts person downloads the bank statement and manually matches each entry to what's recorded in the system. This is extremely tedious. This feature lets them upload the bank statement as a CSV/Excel file, and the system automatically matches entries to existing vouchers — highlighting any gaps or mismatches.

**Technical:** Parse uploaded CSV/Excel bank statement (using ExcelJS). Create a `bank_transactions` table with: `date`, `narration`, `debit`, `credit`, `balance`. Auto-match against `vouchers` by `amount + date ± 2 days + narration similarity (fuzzy match)`. Show matched/unmatched pairs side by side. Allow manual linking. Generate a reconciliation report.

**Supabase Tables:** `bank_transactions`, `bank_reconciliations`

---

### 2.4 Expense Voucher Entry (with Categories)

**Layman:** Not everything goes through the formal invoice route. The factory has daily expenses — electricity bills, transport, courier, miscellaneous purchases. Right now there's no way to log these. This feature lets accounts enter any expense quickly: choose the category (Electricity, Transport, etc.), enter the amount and date, attach a bill photo, and save it.

**Technical:** Create a simple voucher entry form for `Journal` and `Payment` type vouchers. User selects: debit ledger (Expense category), credit ledger (Cash or Bank), date, amount, narration, optional attachment (Supabase Storage). This flows into P&L as Indirect Expenses. Add a dropdown seeded with common categories from the `ledgers` table.

**Supabase Tables:** `vouchers`, `voucher_entries`, `voucher_attachments`

---

### 2.5 TDS Management

**Layman:** When Gabril pays certain suppliers above a threshold, the government requires Gabril to deduct a small percentage (usually 1-2%) from the payment and deposit it with the government on the supplier's behalf. This is called TDS. The accounts team needs to track which payments had TDS deducted, how much was deducted, and generate reports for quarterly TDS filing.

**Technical:** Add `tds_applicable` (boolean), `tds_percent`, `tds_amount` fields to `payment_approvals`. When approving a payment, if `tds_applicable` is true, actual payment = `amount - tds_amount`, and a separate TDS payable ledger entry is created. Monthly aggregation for Form 26Q. TAN number stored in company settings.

**Supabase Tables:** Alter `payment_approvals`, add `tds_payments` table

---

## P3 — Important (Build After P2)

---

### 3.1 Cash Flow Statement

**Layman:** The Balance Sheet and P&L are great, but they don't tell you the most important thing for a growing company: "Do we have enough cash right now?" The Cash Flow statement shows exactly how much real money came in and went out each month — and predicts upcoming payments so you never run out of cash unexpectedly.

**Technical:** Three-section report: Operating (collections from customers, payments to suppliers, salaries), Investing (machinery purchases, asset sales), Financing (loan repayments, capital infusion). Derived from `voucher_entries` filtered by cash/bank ledgers. Optional: a "Cash Forecast" module that shows upcoming `payment_approvals` (pending) as outflow projections.

---

### 3.2 Budget vs Actuals

**Layman:** Management sets a budget at the start of the year — for example, "We plan to spend ₹5 lakhs on raw materials this quarter." This feature lets you enter those budget targets, and then automatically compares them against what was actually spent. A big red number tells the team they're overspending; a green one means they're on track.

**Technical:** Create a `budgets` table: `ledger_id`, `period` (month/quarter/year), `amount`. Compute `actuals` from `voucher_entries` for the same period and ledger. Display as a comparison table with variance (`actual - budget`) and variance % columns. Color-code overspend in red, underspend in green.

**Supabase Tables:** `budgets`

---

### 3.3 Multi-Currency Support

**Layman:** If Gabril imports raw materials from overseas or exports goods, they deal in foreign currencies (USD, EUR, etc.). This feature lets invoices and payments be recorded in a foreign currency while automatically converting to Indian Rupees using the exchange rate on that day — and tracking any gain or loss when the exchange rate moves.

**Technical:** Add `currency` and `exchange_rate` fields to `supplier_invoices` and `sale_bills`. Store a `forex_rates` table (date, currency, rate vs INR). All ledger balances are maintained in INR. On payment, compare the invoice exchange rate vs payment-day rate — the difference is booked to a `Forex Gain/Loss` ledger (as seen in the Tally screenshot).

**Supabase Tables:** `forex_rates`, alter invoices

---

### 3.4 Loan & Liability Tracker

**Layman:** From the Tally screenshot, Gabril has ₹4.26 crore in loans. This feature creates a dedicated section to track all loans — who the lender is, the principal amount, interest rate, monthly EMI, and how much has been repaid. It also reminds the accounts team when the next EMI is due.

**Technical:** Create a `loans` table: `lender_name`, `loan_account_ledger_id`, `principal`, `interest_rate`, `emi_amount`, `disbursement_date`, `tenure_months`, `repayment_day`. Generate an amortization schedule. Each EMI payment creates a `Payment` voucher splitting principal vs interest. Dashboard widget shows total outstanding debt.

**Supabase Tables:** `loans`, `loan_repayments`

---

### 3.5 Fixed Assets Register

**Layman:** Every machine, computer, vehicle, and piece of equipment Gabril owns is a "Fixed Asset." Over time, these lose value — this is called depreciation. This feature keeps a register of all assets, tracks their current value after depreciation, and tells the accounts team how much to record as a depreciation expense each year.

**Technical:** Create an `assets` table: `name`, `category` (Machinery, Furniture, Vehicle), `purchase_date`, `purchase_value`, `depreciation_method` (SLM / WDV), `rate_percent`, `useful_life_years`. Compute current book value = `purchase_value × (1 - rate)^years`. Generate annual depreciation vouchers automatically. Display current net block value (matches "Fixed Assets" in Balance Sheet).

**Supabase Tables:** `assets`, `asset_depreciation`

---

### 3.6 Payroll Integration with HR

**Layman:** HR manages salaries and attendance. Accounts need to actually make the salary payments and record them. Right now these two sections don't talk to each other. This feature pulls the approved salary data from HR (salaries already calculated based on attendance) and lets accounts process the payment in one click — generating the proper accounting entries.

**Technical:** After HR finalizes a monthly payroll, expose a `payroll_runs` record. Accounts sees a "Process Payroll" button that: (1) fetches all `payroll_entries` for that run, (2) creates a batch `Payment` voucher — Dr: Salary Expense ledger, Cr: Bank/Cash, (3) creates individual `payslip` records per employee. Integration point: `payroll_runs.status = 'processed'` flag.

**Supabase Tables:** Link `payroll_runs` → `vouchers`

---

## P4 — Value-Add (Future / Nice to Have)

---

### 4.1 Audit Trail & Voucher Numbering

**Layman:** Every voucher should have a unique, sequential number (e.g., PV/2025-26/001, RV/2025-26/001). And nobody should be able to delete or silently change a historical entry. If something is corrected, there should be a clear record of who changed it, when, and what the original value was.

**Technical:** Auto-generate voucher numbers by type and financial year using a `voucher_sequences` table with a Supabase function (`nextval`). Enable Supabase's built-in audit logging (via `pg_audit` or a `change_log` trigger on key tables). Soft-delete only — no hard deletes on vouchers. Show change history in a modal.

---

### 4.2 Document Attachments on Every Transaction

**Layman:** The accounts team currently handles physical bills, receipts, and documents. This feature lets them scan or photograph any document and attach it directly to the corresponding transaction in the system — so everything is digital and searchable, and the physical paper becomes optional.

**Technical:** Use Supabase Storage with a bucket `transaction-docs`. Add a `documents` table: `entity_type` (invoice, voucher, payment), `entity_id`, `file_path`, `uploaded_by`, `uploaded_at`. UI: a file upload component on each form, showing thumbnails of attached PDFs/images. Max size: 5MB per file.

---

### 4.3 Notifications & Alerts Engine

**Layman:** The system should proactively warn the accounts team about important deadlines — like "This payment to Supplier X is due in 3 days," or "GST filing deadline is tomorrow," or "Customer ABC hasn't paid their invoice in 60 days." These alerts show as a notification bell in the portal.

**Technical:** A `notifications` table: `type`, `entity_type`, `entity_id`, `message`, `due_date`, `is_read`, `user_id`. A Supabase Edge Function (cron) runs daily to: check `supplier_invoices` for upcoming 45-day dues, check `sale_bills` for overdue receivables, check GST filing deadlines, insert notification records. Frontend polls with `useEffect` and shows a badge count on the bell icon.

---

### 4.4 Financial Year Management & Opening Balances

**Layman:** In India, the financial year runs April to March. At the start of each new year (April 1st), all account balances from the previous year need to be "carried forward" as opening balances for the new year. This feature handles that process automatically, so the new year starts with the correct starting balances without any manual data entry.

**Technical:** A `financial_years` table: `label` (e.g., "2025-26"), `start_date`, `end_date`, `is_active`. A "Year Close" function that: (1) computes closing balance per ledger, (2) inserts them as opening balances for the next year's `ledgers.opening_balance`. All date-range queries filter by active financial year. UI shows a year selector in the header.

---

### 4.5 Excel / PDF Report Exports

**Layman:** The accountant needs to share reports with the auditor, bank, or management in Excel or PDF format. This feature adds an "Export" button on every major report — Balance Sheet, P&L, Ledger Statements, GST reports — so the data can be downloaded and shared instantly.

**Technical:** Use ExcelJS (already installed in DispatchLayout) for Excel exports with proper formatting, headers, and totals. Use `window.print()` with `@media print` CSS for PDF generation (already used in invoice printing). Add a `jsPDF` library for programmatic PDF generation for reports that need custom layout.

---

### 4.6 Cost Centre / Project-wise P&L

**Layman:** Gabril may run multiple product lines or projects simultaneously. Cost centres let you see the profit and loss for each product line separately. For example: "How much profit did the Brake Disc line make this quarter vs the Shaft Collar line?" This helps management make product decisions.

**Technical:** Create a `cost_centres` table. Add optional `cost_centre_id` to `voucher_entries`. Filter P&L aggregations by cost centre. This effectively creates a mini-P&L per product line. Display as a comparative column view (one column per cost centre, plus "Total" column).

---

## Implementation Order Summary

```
PHASE 1 (Month 1-2):  P1.1 Ledger Master → P1.2 Voucher Engine → P1.3 Balance Sheet → P1.4 P&L
PHASE 2 (Month 3):    P1.5 GST → P2.1 Debtors → P2.2 Creditors → P2.4 Expense Entry
PHASE 3 (Month 4):    P2.3 Bank Recon → P2.5 TDS → P3.6 Payroll Integration
PHASE 4 (Month 5-6):  P3.x Loans, Fixed Assets, Cash Flow, Budget
PHASE 5 (Ongoing):    P4.x Audit Trail, Notifications, Export, FY Management
```

> [!IMPORTANT]
> **P1.1 (Ledger Master) and P1.2 (Voucher Engine) are prerequisites for everything else.**
> They should be built first before any reporting feature, as all reports derive their data from the ledger/voucher structure.
