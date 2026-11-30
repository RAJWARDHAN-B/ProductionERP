-- ============================================================
-- DISPATCH PROFILE SCHEMA
-- Run this in your Supabase SQL editor
-- ============================================================

-- Dispatch Records Table
-- Tracks each challan/dispatch entry made by the Dispatch user
CREATE TABLE IF NOT EXISTS public.dispatch_records (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date            DATE NOT NULL DEFAULT CURRENT_DATE,
  part_no         TEXT NOT NULL,
  challan_no      TEXT,
  party_name      TEXT,
  schedule_qty    INTEGER DEFAULT 0,
  dispatched_qty  INTEGER DEFAULT 0,
  remarks         TEXT,
  user_id         UUID REFERENCES auth.users(id),
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.dispatch_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow auth all on dispatch_records"
  ON public.dispatch_records
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- WIP Opening Balance Table
-- Stores the manually-set opening balance per part per date for the WIP report
CREATE TABLE IF NOT EXISTS public.wip_opening_balance (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date            DATE NOT NULL,
  part_no         TEXT NOT NULL,
  opening_balance INTEGER DEFAULT 0,
  user_id         UUID REFERENCES auth.users(id),
  created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(date, part_no)
);

ALTER TABLE public.wip_opening_balance ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow auth all on wip_opening_balance"
  ON public.wip_opening_balance
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
