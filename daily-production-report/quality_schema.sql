-- 1. Add quality_operations to parts
ALTER TABLE parts ADD COLUMN IF NOT EXISTS quality_operations JSONB DEFAULT '[]'::jsonb;

-- 2. Create quality_reports table to track steps
CREATE TABLE IF NOT EXISTS quality_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    part_no TEXT NOT NULL,
    operation_type TEXT NOT NULL,
    prod_qty NUMERIC DEFAULT 0,
    rejection_qty NUMERIC DEFAULT 0,
    rework_qty NUMERIC DEFAULT 0,
    shift TEXT,
    operator_name TEXT,
    rejection_reasons JSONB DEFAULT '{}'::jsonb,
    date DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Add new columns to existing table in case it was already created
ALTER TABLE quality_reports 
    ADD COLUMN IF NOT EXISTS rework_qty NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS shift TEXT,
    ADD COLUMN IF NOT EXISTS operator_name TEXT,
    ADD COLUMN IF NOT EXISTS rejection_reasons JSONB DEFAULT '{}'::jsonb;

-- 4. Enable RLS
ALTER TABLE quality_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow auth all on quality_reports" ON quality_reports FOR ALL TO authenticated USING (true);
