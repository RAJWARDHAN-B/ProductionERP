-- Run this in your Supabase SQL Editor
-- Adds late_mins and early_mins columns to attendance_daily table

ALTER TABLE public.attendance_daily
  ADD COLUMN IF NOT EXISTS late_mins  integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS early_mins integer NOT NULL DEFAULT 0;
