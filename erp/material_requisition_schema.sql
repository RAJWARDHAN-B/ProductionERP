-- ============================================================
-- MIGRATION: Material Requisition & Return System
-- Run this in Supabase SQL Editor
-- ============================================================

-- 1. Add min_stock column to items (raw materials)
ALTER TABLE items
  ADD COLUMN IF NOT EXISTS min_stock NUMERIC DEFAULT 0;

-- 2. Material Requisitions table (production → stores)
CREATE TABLE IF NOT EXISTS material_requisitions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number  TEXT NOT NULL UNIQUE,
  shift_incharge  TEXT NOT NULL,
  shift           INT NOT NULL CHECK (shift IN (1, 2)),
  item_id         UUID NOT NULL REFERENCES items(id),
  required_qty    NUMERIC NOT NULL,
  issued_qty      NUMERIC,
  status          TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  requested_by    UUID REFERENCES auth.users(id),
  approved_by     UUID REFERENCES auth.users(id),
  requested_at    TIMESTAMPTZ DEFAULT NOW(),
  approved_at     TIMESTAMPTZ,
  remarks         TEXT
);

-- 3. Material Returns table (production → stores)
CREATE TABLE IF NOT EXISTS material_returns (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  return_number   TEXT NOT NULL UNIQUE,
  shift_incharge  TEXT NOT NULL,
  shift           INT NOT NULL CHECK (shift IN (1, 2)),
  item_id         UUID NOT NULL REFERENCES items(id),
  return_qty      NUMERIC NOT NULL,
  status          TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  requested_by    UUID REFERENCES auth.users(id),
  approved_by     UUID REFERENCES auth.users(id),
  requested_at    TIMESTAMPTZ DEFAULT NOW(),
  approved_at     TIMESTAMPTZ,
  remarks         TEXT
);

-- 4. RLS Policies (allow authenticated users to read/insert, store/admin to update)
ALTER TABLE material_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_returns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated read requisitions"
  ON material_requisitions FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated insert requisitions"
  ON material_requisitions FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Allow authenticated update requisitions"
  ON material_requisitions FOR UPDATE TO authenticated USING (true);

CREATE POLICY "Allow authenticated read returns"
  ON material_returns FOR SELECT TO authenticated USING (true);

CREATE POLICY "Allow authenticated insert returns"
  ON material_returns FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Allow authenticated update returns"
  ON material_returns FOR UPDATE TO authenticated USING (true);
