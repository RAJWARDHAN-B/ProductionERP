-- Add qc_status to grn_entries table
ALTER TABLE public.grn_entries ADD COLUMN IF NOT EXISTS qc_status text DEFAULT 'pending' CHECK (qc_status IN ('pending', 'approved', 'hold'));

-- Update any existing GRNs to 'pending' if they don't have a status
UPDATE public.grn_entries SET qc_status = 'pending' WHERE qc_status IS NULL;
