-- Run this in Supabase SQL Editor
CREATE TABLE IF NOT EXISTS public.employee_shift_overrides (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
    override_date date NOT NULL,
    shift_id bigint NOT NULL REFERENCES public.shifts(id) ON DELETE CASCADE,
    created_at timestamptz DEFAULT now(),
    UNIQUE(employee_id, override_date)
);

-- Allow HR users to read/write
ALTER TABLE public.employee_shift_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "allow_all_authenticated" ON public.employee_shift_overrides
    FOR ALL USING (auth.role() = 'authenticated');
