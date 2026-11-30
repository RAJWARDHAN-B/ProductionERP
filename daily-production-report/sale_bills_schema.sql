-- ============================================================
-- MIGRATION: Enhance sale_bills & sale_bill_items for Tax Invoice
-- Run this in Supabase SQL Editor
-- ============================================================

-- Add invoice/billing fields to sale_bills
ALTER TABLE sale_bills
  ADD COLUMN IF NOT EXISTS bill_number    TEXT,
  ADD COLUMN IF NOT EXISTS invoice_date  DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS gst_percent   NUMERIC DEFAULT 18,
  ADD COLUMN IF NOT EXISTS subtotal      NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_amount   NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_amount   NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grand_total   NUMERIC DEFAULT 0;

-- Add amount field to sale_bill_items (qty * rate)
ALTER TABLE sale_bill_items
  ADD COLUMN IF NOT EXISTS amount NUMERIC DEFAULT 0;

-- Optional: unique index on bill_number
CREATE UNIQUE INDEX IF NOT EXISTS idx_sale_bills_bill_number ON sale_bills(bill_number) WHERE bill_number IS NOT NULL;
