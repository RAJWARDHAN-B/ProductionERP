-- Run this in your Supabase SQL Editor to add barcode columns to existing table.
-- This is safe to re-run (IF NOT EXISTS prevents errors).

ALTER TABLE public.inspection_secondary_reports
  ADD COLUMN IF NOT EXISTS insp_barcode TEXT,
  ADD COLUMN IF NOT EXISTS sec_barcode TEXT;
