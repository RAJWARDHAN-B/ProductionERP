# Gabril ERP - Accounts Module User Guide

Welcome to the Accounts Module! This guide will walk you through how to use the different sections of the Accounts dashboard to manage your company's billing, ledgers, vouchers, and bank reconciliation.

## 1. Purchase Billing (Processing Supplier Invoices)
This section is used to process bills from your suppliers for materials that have been received and approved by Quality Control (QC).

**How to use it:**
1. Navigate to the **Purchase Billing** or **Pending GRNs** tab.
2. You will see a list of all Goods Receipt Notes (GRNs) that are approved and waiting for an invoice.
3. Click on a GRN to process it.
4. **Enter Invoice Details:** Type in the Supplier's Invoice Number and the Date.
5. **3-Way Match Verification:** The system automatically checks your invoice against the original Purchase Order (PO) and the GRN. 
   - *Important:* Ensure the quantities you enter exactly match what was received (GRN), and the rates exactly match what was agreed upon (PO). If they do not match, the system will not allow you to save the invoice.
6. Click **Submit**. The system will create the invoice, automatically calculate taxes, and send it for Payment Approval. You can also print a verified copy for your records.

## 2. Sales Billing (Creating Customer Bills)
This section handles selling your finished goods, dispatching them, and generating tax invoices.

**How to use it:**
1. **Add a Customer (if new):** Go to the Sales section and click **Add Customer**. Fill in their Name, GSTIN, Address, and Bank Details.
2. **Create a Customer PO:** Click **Add Customer PO**. Select the customer, enter their PO number, and add the finished goods they are ordering along with quantities and rates.
3. **Dispatch Goods (Generate Bill):** 
   - Select a pending Customer PO from the list.
   - Enter the **Give Quantity** (how much you are dispatching right now). You cannot dispatch more than what you have in stock or more than what was ordered.
   - Enter the applicable GST percentage.
4. Click **Approve & Dispatch**. The system will reduce your finished goods stock and generate a Sale Bill.
5. You can now click **Print** to generate a standard e-Invoice format bill to send to your customer.

## 3. Billing Accounts
This is a simple list of your company's own bank accounts.

**How to use it:**
- Go to the **Billing Accounts** tab.
- Click **Add Account** to enter a new bank account (Company Name, Bank Name, Account No, IFSC Code, Address).
- You can Edit or Delete these accounts at any time using the icons on the right side of the list.

## 4. Ledger Master
Before you can record manual accounting entries, you need to set up your Chart of Accounts (Ledgers).

**How to use it:**
1. Go to the **Ledger Master** tab.
2. To create a new group (like "Direct Expenses"), use the Group section.
3. To create a new ledger (like "Electricity Bill" or a Supplier's account), select the parent Group, enter the Ledger Name, and provide any opening balance (Debit or Credit).
4. If it's a business ledger, you can also enter their GSTIN.

## 5. Voucher Entry (Daybook)
Use this tab to record manual journal entries and expenses.

**How to use it:**
1. Navigate to the **Voucher Entry** tab.
2. **Select Date & Type:** Choose the voucher date and type (e.g., Journal, Payment, Receipt, Contra).
3. **Add Entries:**
   - Add a row for the **Debit (Dr)** side. Select the appropriate ledger and enter the amount.
   - Add a row for the **Credit (Cr)** side. Select the ledger and enter the amount.
4. *Important Rule:* The Total Debit amount must exactly equal the Total Credit amount. The system will block saving if it doesn't match.
5. **Attachments:** You can paste a link (like a Google Drive URL) in the "Attachment URL" box to link a photo of the physical bill.
6. Click **Save Voucher**.

## 6. Accounts Payable (Creditors)
This section helps you see who you owe money to, and when it is due.

**How to use it:**
1. Open the **Accounts Payable** tab.
2. You will see a list of all unpaid supplier invoices.
3. The system automatically categorizes them by aging (e.g., Not Due, 1-30 days overdue) based on a 45-day payment cycle.
4. **Request Payment:** When you are ready to pay an invoice, click the **Request Payment** button. This sends the invoice to the management for final payment approval.

## 7. Accounts Receivable (Debtors)
This section tracks customers who owe you money for dispatched goods.

**How to use it:**
1. Go to the **Accounts Receivable** tab.
2. Here you will see all your unpaid Sale Bills, sorted by how overdue they are.
3. **Mark Received:** When a customer pays you, find their bill on this list and click the **Mark Received** button to close out the invoice.

## 8. Bank Reconciliation
This tool helps you ensure that the system's records match your actual physical bank statement.

**How to use it:**
1. Go to the **Bank Reconciliation** tab.
2. **Enter Bank Statement:** Manually type in lines from your actual bank statement (Date, Narration, Withdrawals/Deposits).
3. **Match Entries:** For every line you entered, click the **Match** button. This opens a window showing all your system Vouchers. Select the voucher that corresponds to the bank transaction to link them together.
4. Keep matching until all your bank lines show a green "Matched" badge.

## 9. TDS Management (During Payment Approval)
When you are approving a payment, you have the option to deduct TDS.

**How to use it:**
1. When viewing a pending payment request, look for the **TDS Applicable?** checkbox.
2. Check the box if TDS applies.
3. Enter the TDS percentage. The system will instantly calculate the TDS amount and show you the newly reduced **Net Payable** amount.
4. Approve the payment, and the TDS is automatically recorded in the system.
