-- Create the production_reports table
CREATE TABLE public.production_reports (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    date date NOT NULL,
    shift text NOT NULL CHECK (shift IN ('1st', '2nd')),
    machine_no integer NOT NULL CHECK (machine_no >= 1 AND machine_no <= 25),
    operator_name text NOT NULL,
    part_no text NOT NULL,
    barcode text,
    prod_per_hr integer NOT NULL,
    actual_production integer NOT NULL,
    available_hours numeric NOT NULL CHECK (available_hours >= 0 AND available_hours <= 12),
    why_reason text,
    rejection integer DEFAULT 0,
    end_pieces integer DEFAULT 0,
    output_hours numeric,
    utilization numeric,
    machine_status text,
    remarks text,
    absent_operators text[] DEFAULT '{}',
    created_at timestamp with time zone DEFAULT now(),
    user_id uuid REFERENCES auth.users(id)
);

-- Row Level Security
ALTER TABLE public.production_reports ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to insert their reports
CREATE POLICY "Users can insert their own reports"
ON public.production_reports FOR INSERT
TO authenticated
WITH CHECK (true);

-- Allow authenticated users to view all reports (or you can restrict to user_id = auth.uid())
CREATE POLICY "Users can view all reports"
ON public.production_reports FOR SELECT
TO authenticated
USING (true);

-- Allow authenticated users to update all reports
CREATE POLICY "Users can update all reports"
ON public.production_reports FOR UPDATE
TO authenticated
USING (true);

-- Allow authenticated users to delete all reports
CREATE POLICY "Users can delete all reports"
ON public.production_reports FOR DELETE
TO authenticated
USING (true);
