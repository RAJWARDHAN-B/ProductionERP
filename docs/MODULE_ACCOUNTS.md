# Module: Accounts

**Layout Component:** [`AccountsLayout.jsx`](../erp/frontend/src/components/AccountsLayout.jsx)  
**Theme Color:** Teal  
**Accessible by roles:** `accounts`  

---

## Overview

The Accounts module provides financial management capabilities including ledgers, vouchers, billing, receivables, payables, bank reconciliation, and integration with purchase/sales workflows.

---

## Tabs

### 1. Ledgers (`AccountsLedgersTab.jsx`)

Manages the **Chart of Accounts** — the master ledger structure.

**Ledger Groups (seed data from `seed_ledger_groups.sql`):**
- Assets (Current Assets, Fixed Assets, Bank Accounts, Cash in Hand)
- Liabilities (Current Liabilities, Capital Account)
- Income (Sales Accounts, Other Income)
- Expenses (Purchase Accounts, Indirect Expenses, Direct Expenses)

**Fields:**
| Field | Description |
|-------|-------------|
| Ledger Name | Account name |
| Ledger Group | Parent group classification |
| Opening Balance | Balance brought forward |
| Dr / Cr | Debit or Credit nature |

**Database Tables:** `ledgers`, `ledger_groups`

---

### 2. Vouchers (`AccountsVouchersTab.jsx`)

Records financial transactions — the core bookkeeping interface.

**Voucher Types:**
| Type | Use Case |
|------|----------|
| Payment | Cash/bank outflows |
| Receipt | Cash/bank inflows |
| Journal | Adjustment entries |
| Contra | Bank-to-cash or cash-to-bank transfers |
| Purchase | Purchase invoices booked |
| Sales | Sales invoices booked |

**Fields:**
| Field | Description |
|-------|-------------|
| Voucher No | Auto-sequential |
| Date | Transaction date |
| Voucher Type | From types above |
| Narration | Description |
| Dr Ledger | Debit account |
| Cr Ledger | Credit account |
| Amount | Transaction amount |
| Reference | Cheque/invoice/PO number |

---

### 3. Debtors (`AccountsDebtorsTab.jsx`)

Tracks **Accounts Receivable** — money owed by customers.

**Features:**
- Outstanding invoice list per customer
- Ageing analysis (0–30, 31–60, 61–90, 90+ days)
- Payment receipt entry
- Customer-wise ledger balance

---

### 4. Creditors (`AccountsCreditorsTab.jsx`)

Tracks **Accounts Payable** — money owed to suppliers.

**Features:**
- Outstanding payables per supplier
- Ageing analysis
- Payment scheduling
- 3-way match status (PO → GRN → Invoice)

---

### 5. Bank Reconciliation (`AccountsBankReconciliationTab.jsx`)

Reconciles bank statement entries against book entries.

**Fields:**
| Field | Description |
|-------|-------------|
| Bank Account | The account being reconciled |
| Statement Date | Bank statement date |
| Book Balance | Balance per accounting records |
| Bank Balance | Balance per bank statement |
| Difference | Unreconciled items |

**Features:**
- Mark entries as reconciled
- Flag outstanding deposits and outstanding cheques
- Generate BRS (Bank Reconciliation Statement)

---

### 6. Pending Invoices (`AccountsPendingInvoicesTab.jsx`)

Displays GRN entries awaiting supplier invoice processing.

**Workflow:**
```
GRN Created (by Purchase team)
       │
       ▼
Appears in "Pending Invoices"
       │
       ▼ Accounts team receives physical invoice
AccountsPendingInvoicesTab → select GRN → pass to Billing
       │
       ▼
AccountsPurchaseBillingTab → create supplier invoice entry
```

**Data Source:** `grn_entries` joined with `purchase_orders` and `supplier_invoices`

---

### 7. Purchase Billing (`AccountsPurchaseBillingTab.jsx`)

Books **supplier invoices** against GRN entries.

**Fields:**
| Field | Description |
|-------|-------------|
| GRN Reference | Linked GRN |
| Invoice Number | Supplier's invoice number |
| Invoice Date | Date on supplier invoice |
| Invoice Amount | Total invoice value |
| GST Amount | Tax component |
| TDS | Tax Deducted at Source (if applicable) |
| Net Payable | Final amount to pay |
| Payment Due Date | Computed from payment terms |

**Database Tables:** `supplier_invoices`

---

### 8. Customer POs (`AccountsCustomerPOsTab.jsx`)

Manages **sales orders** received from customers.

**Fields:**
| Field | Description |
|-------|-------------|
| Customer | From customers master |
| PO Number | Customer's purchase order reference |
| PO Date | Date received |
| Items | Finished goods with quantities and rates |
| Total Value | Order value |
| Status | Open / Partially Dispatched / Closed |

**Database Tables:** `customer_pos`, `customer_po_items`

---

### 9. Sale Billing (`AccountsSaleBillingTab.jsx`)

Creates **sales invoices** (tax invoices) against dispatched goods.

**Fields:**
| Field | Description |
|-------|-------------|
| Customer PO | Linked customer order |
| Invoice Number | Auto-generated |
| Invoice Date | Date of invoice |
| Items | Finished goods shipped, quantities, rates |
| Subtotal | Sum of line items |
| GST % | Tax rate |
| CGST / SGST or IGST | Based on customer state |
| Grand Total | Total invoice amount |

**Database Tables:** `sale_bills`, `sale_bill_items`

---

### 10. Billing Accounts (`AccountsBillingAccountsTab.jsx`)

Manages the bank/cash accounts used for payment and receipt transactions.

**Fields:**
| Field | Description |
|-------|-------------|
| Account Name | Bank or cash account name |
| Account Number | Bank account number |
| Bank Name | Name of bank |
| IFSC | Bank routing code |
| Opening Balance | Starting balance |
| Current Balance | Live running balance |

**Database Table:** `billing_accounts`

---

### 11. Payments (`AccountsPaymentsTab.jsx`)

Records payments made to suppliers or received from customers.

**Fields:**
| Field | Description |
|-------|-------------|
| Payment Date | Date of payment |
| Party | Supplier or Customer |
| Payment Mode | NEFT / RTGS / Cheque / Cash |
| Amount | Payment amount |
| Reference | UTR / Cheque number |
| Against Invoice | Linked invoice(s) |
| Bank Account | From billing accounts |

---

### 12. PO Advances (`AccountsPOAdvancesTab.jsx`)

Tracks advance payments made to suppliers before goods delivery.

**Fields:**
| Field | Description |
|-------|-------------|
| Supplier | Supplier name |
| PO Reference | Linked purchase order |
| Advance Amount | Amount paid in advance |
| Payment Date | Date of advance payment |
| Adjusted Against | Invoice(s) this advance is offset against |
| Remaining Balance | Unadjusted advance balance |

---

## Data Flow

```
Customer sends PO
      │
      ▼
AccountsCustomerPOsTab
(customer_pos table)
      │
      ▼ Goods dispatched
AccountsSaleBillingTab
(sale_bills table)
      │
      ▼ Payment received
AccountsDebtorsTab / AccountsPaymentsTab

──────────────────────────────────────

PurchaseLayout creates PO
      │
      ▼
GRN received
      │
      ▼
AccountsPendingInvoicesTab
      │
      ▼ Invoice received from supplier
AccountsPurchaseBillingTab
(supplier_invoices table)
      │
      ▼ Payment to supplier
AccountsCreditorsTab / AccountsPaymentsTab
```

---

## Database Schema (Key Tables)

```sql
-- Ledger groups
CREATE TABLE ledger_groups (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name    text NOT NULL UNIQUE,
    parent  text  -- for nested group hierarchy
);

-- Ledgers (accounts)
CREATE TABLE ledgers (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            text NOT NULL,
    group_id        uuid REFERENCES ledger_groups(id),
    opening_balance numeric DEFAULT 0,
    dr_cr           text CHECK (dr_cr IN ('Dr','Cr')),
    created_at      timestamptz DEFAULT now()
);

-- Customers
CREATE TABLE customers (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name    text NOT NULL,
    gst_no  text,
    state   text,
    address text,
    created_at timestamptz DEFAULT now()
);

-- Finished goods (for sale billing)
CREATE TABLE finished_goods (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name    text NOT NULL,
    unit    text,
    std_price numeric DEFAULT 0
);

-- Customer POs
CREATE TABLE customer_pos (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id uuid REFERENCES customers(id),
    po_number   text,
    po_date     date,
    status      text DEFAULT 'open',
    created_at  timestamptz DEFAULT now()
);

-- Sale bills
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

-- Supplier invoices (from GRN)
CREATE TABLE supplier_invoices (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    grn_id          uuid REFERENCES grn_entries(id),
    invoice_number  text,
    invoice_date    date,
    invoice_amount  numeric,
    gst_amount      numeric,
    tds_amount      numeric DEFAULT 0,
    net_payable     numeric,
    payment_due     date,
    created_at      timestamptz DEFAULT now()
);

-- Billing accounts (bank/cash accounts)
CREATE TABLE billing_accounts (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    account_name    text NOT NULL,
    account_number  text,
    bank_name       text,
    ifsc            text,
    opening_balance numeric DEFAULT 0,
    created_at      timestamptz DEFAULT now()
);
```

> [!NOTE]
> Historical DDL: [purchase/accounts](../erp/database/legacy/purchase_accounts_schema.sql)
> and [sale bills](../erp/database/legacy/sale_bills_schema.sql).
> These are not a complete migration baseline; see [database safety](../erp/database/README.md).

