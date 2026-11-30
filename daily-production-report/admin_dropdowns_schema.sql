-- ============================================================
-- NEW TABLES: Dynamic Dropdown Options for Admin Management
-- Run this in your Supabase SQL Editor
-- ============================================================

-- Table for WHY reasons (why available hours < 12)
CREATE TABLE IF NOT EXISTS public.why_reasons (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    value text NOT NULL UNIQUE,
    created_at timestamp with time zone DEFAULT now()
);

-- Table for Remarks Options (maintenance, tooling, action_taken)
CREATE TABLE IF NOT EXISTS public.remark_options (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    category text NOT NULL CHECK (category IN ('maintenance', 'tooling', 'action_taken')),
    value text NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    UNIQUE(category, value)
);

-- RLS
ALTER TABLE public.why_reasons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.remark_options ENABLE ROW LEVEL SECURITY;

-- Policies
CREATE POLICY "Auth users view why_reasons" ON public.why_reasons FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth users modify why_reasons" ON public.why_reasons FOR ALL TO authenticated USING (true);

CREATE POLICY "Auth users view remark_options" ON public.remark_options FOR SELECT TO authenticated USING (true);
CREATE POLICY "Auth users modify remark_options" ON public.remark_options FOR ALL TO authenticated USING (true);

-- Seed default WHY reasons
INSERT INTO public.why_reasons (value) VALUES
('Breakdown'),
('Power Cut'),
('No Operator'),
('Material Issue'),
('Setup / Changeover'),
('Quality Issue'),
('Planned Maintenance')
ON CONFLICT (value) DO NOTHING;

-- Seed default Remark Options
INSERT INTO public.remark_options (category, value) VALUES
('maintenance', 'Preventive'),
('maintenance', 'Breakdown'),
('maintenance', 'Lubrication'),
('maintenance', 'Calibration'),
('tooling', 'Changeover'),
('tooling', 'Breakage'),
('tooling', 'Wear & Replace'),
('tooling', 'New Tooling Setup'),
('action_taken', 'Fixed'),
('action_taken', 'Pending'),
('action_taken', 'Escalated'),
('action_taken', 'Temporary Fix')
ON CONFLICT (category, value) DO NOTHING;
