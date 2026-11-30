-- Migration: Add new columns to quality_reports (run this if quality_schema.sql was already applied)

ALTER TABLE quality_reports 
    ADD COLUMN IF NOT EXISTS rework_qty NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS shift TEXT,
    ADD COLUMN IF NOT EXISTS operator_name TEXT,
    ADD COLUMN IF NOT EXISTS rejection_reasons JSONB DEFAULT '{}'::jsonb;
