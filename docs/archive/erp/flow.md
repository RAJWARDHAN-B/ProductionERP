# 🚶‍♂️ Walkthrough of the Entire Completed Flow

Now that all modules (Purchase, Receipt, Accounts, QC, Store, Production, HRMS, and Admin) are fully built and integrated, here is the complete end-to-end operational flow of the **Gabril Industries MES/ERP System**:

---

## Phase 1: Purchase & Receipt (Materials Procurement)

1. **Log in as Purchase Role**:
   - Navigate to the **Create PO** tab.
   - Create a new Purchase Order (PO) for raw materials. The PO is saved in a locked `created` status.
2. **GRN Entry (Material Receipt)**:
   - Simulate the supplier delivering the goods. Receive the items and record a Goods Receipt Note (GRN).
   - **Normal Flow**: If the received quantity matches the PO quantity, the PO cleanly closes.
   - **Excess Flow**: If the store logs a received quantity greater than the PO quantity, the system issues a warning and flags the PO as `amended`, locking it for admin review.

---

## Phase 2: Administrative Review (If Excess Receipt)

3. **Log in as Admin Role**:
   - Navigate to the **PO Amendments** tab.
   - Review the excess receipt reason submitted by the store.
   - Click **Approve** to authorize the amendment, allowing the billing process to proceed.

---

## Phase 3: Accounts 3-Way Match (Financial Audit)

4. **Log in as Accounts Role**:
   - **Invoice Entry**: Select the PO to book a supplier invoice.
     - *Strict Block*: Attempting to book an invoice against an unapproved excess PO is violently blocked by the database constraints.
     - *Quantity Cap*: Accounts cannot enter an invoice quantity higher than the quantity cleared in the GRN.
   - **3-Way Match**: Select the booked invoice. The system displays a side-by-side mathematical comparison of:
     1. Purchase Order Quantity & Rate
     2. GRN Received Quantity
     3. Supplier Invoice Billed Quantity & Rate
   - If all balances match (indicated by green checks), click **Approve Invoice & Close PO**. This sets the invoice status to `approved`.

---

## Phase 4: Quality Control & Store Transfer (Inventory Receipt)

5. **Log in as Quality Role**:
   - Navigate to the **Pending Quality Checks** queue. The QC portal automatically displays all approved invoices awaiting inspection.
   - **Item Inspection**: Inspect each item on the invoice. Mark individual items as `OK` or `NOT OK`.
   - **Store Transfer**: If all items pass inspection, click **ALL OK - ADD TO STORE**.
     - This automatically increments the raw materials inventory in the **Store** (`items` table) and marks the invoice's QC status as `completed`.

---

## Phase 5: Store Management, Requisitions & Returns (Material Issuing)

6. **Store Inventory & Alerts**:
   - The Store tracks current stock and low-stock alerts based on user-defined minimum stock thresholds (`min_stock`).
7. **Material Requisitions (Shift Incharge)**:
   - Shift Incharges request materials for their shift via the integrated **Material Requests** tab (under the DPR login).
   - The storekeeper reviews the pending requests in the **Store Portal**, inputs the actual issued quantity, and clicks **Approve**.
   - This automatically decrements the raw material stock (`items` table).
8. **Material Returns**:
   - Shift Incharges return excess raw materials back to the store.
   - Once approved by the storekeeper, the returned quantity is added back to the store stock (`items` table).

---

## Phase 6: Daily Production Control (DPR), OEE & Analytics

9. **Log in as Production Role**:
   - **Production Registry**: Operators record daily production reports (Machine No, Part No, Barcode, Operator Name, Target/Actual Production, Rejections, End Pieces, and Available/Output Hours).
   - **Material Balance Dashboard**: The system calculates the raw material consumption in real-time using part weights and production volumes:
     $$\text{Remaining Stock} = \text{Approved Issued Qty} - \text{Consumed Material (Actual + Rejection + End Pieces)}$$
   - **OEE & Inspection**: Track machine utilization, OEE metrics, and secondary inspection operations.
   - **Excel Export**: Generate and download formatted production registry reports for any selected date and shift.

---

## Phase 7: Final Payment Clearance

10. **Log in as Admin Role**:
    - Navigate to the **Payments** tab.
    - View the queue of invoices that have cleared the 3-way match.
    - Input the payment method details (bank UTR, check number, or payment date) and approve the transaction.
    - The invoice is officially cleared and marked as `paid`.

---

## Phase 8: HRMS (Workforce & Attendance Control)

11. **Log in as HR Role**:
    - **Employee Master**: Add and manage employees, assign departments/designations, and bind biometric IDs.
    - **Biometric Sync**: Real-time sync with eSSL biometric hardware. Punch data determines daily attendance status:
      - **Present**: Worked $\ge 12$ hours.
      - **Half Day**: Worked between $6$ and $12$ hours.
      - **Absent**: Worked $< 6$ hours or missed punches.
      - **Late**: First punch-in recorded after 9:00 AM.
    - **Payroll Management**: Process wages and track attendance summaries by month or year-to-date (YTD).

---

### Summary of System Guardrails
- **PO Guard**: Purchase cannot be over-received without Admin approval.
- **Invoice Guard**: Accounts cannot book invoices for unapproved excess materials, nor bill for more than received.
- **QC Guard**: Items only enter store inventory after explicit quality clearance.
- **Stock Guard**: Production cannot request materials beyond current store availability.