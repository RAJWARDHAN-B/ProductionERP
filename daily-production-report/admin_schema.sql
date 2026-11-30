-- Alter existing production_reports to allow text for machine_no (e.g. M1, M2)
ALTER TABLE public.production_reports DROP CONSTRAINT IF EXISTS production_reports_machine_no_check;
ALTER TABLE public.production_reports ALTER COLUMN machine_no TYPE text USING machine_no::text;

-- Table for Operators
CREATE TABLE IF NOT EXISTS public.operators (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL UNIQUE,
    created_at timestamp with time zone DEFAULT now()
);

-- Table for Parts Master
CREATE TABLE IF NOT EXISTS public.parts (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    part_no text NOT NULL UNIQUE,
    part_name text,
    barcode text,
    standard_prod integer NOT NULL DEFAULT 0,
    created_at timestamp with time zone DEFAULT now()
);

-- Drop unique constraint if it already got created in previous errors
ALTER TABLE public.parts DROP CONSTRAINT IF EXISTS parts_barcode_key;

-- Table for Machines
CREATE TABLE IF NOT EXISTS public.machines (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL UNIQUE,
    created_at timestamp with time zone DEFAULT now()
);

-- Table for Operations (Optional Master Data)
CREATE TABLE IF NOT EXISTS public.operations (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL UNIQUE,
    created_at timestamp with time zone DEFAULT now()
);

-- Row Level Security
ALTER TABLE public.operators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operations ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to view
CREATE POLICY "Users can view operators" ON public.operators FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can view parts" ON public.parts FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can view machines" ON public.machines FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can view operations" ON public.operations FOR SELECT TO authenticated USING (true);

-- Allow authenticated users to modify
CREATE POLICY "Users can modify operators" ON public.operators FOR ALL TO authenticated USING (true);
CREATE POLICY "Users can modify parts" ON public.parts FOR ALL TO authenticated USING (true);
CREATE POLICY "Users can modify machines" ON public.machines FOR ALL TO authenticated USING (true);
CREATE POLICY "Users can modify operations" ON public.operations FOR ALL TO authenticated USING (true);

-- Truncate existing to prevent duplicates during testing
TRUNCATE TABLE public.operators CASCADE;
TRUNCATE TABLE public.parts CASCADE;
TRUNCATE TABLE public.machines CASCADE;
TRUNCATE TABLE public.operations CASCADE;

-- Insert initial operators
INSERT INTO public.operators (name) VALUES 
('A'), ('B'), ('C'), ('D'), ('E');

-- Insert initial machines
INSERT INTO public.machines (name) VALUES 
('M1'), ('M2'), ('M3');

-- Insert initial operations
INSERT INTO public.operations (name) VALUES 
('OP1'), ('OP2'), ('OP3');

-- Insert initial parts
INSERT INTO public.parts (part_no, barcode, standard_prod) VALUES 
('B001-027 Aoy', '260112SE502', 600),
('371548-B', '260107UY600', 200),
('35752-D', '260112SE502', 150),
('0647-019 Aoy', '251125SE293', 420),
('674-019s', '251217UY498', 150),
('2022840', '251114UY400', 70),
('2022045', '251114UY400', 108),
('B001-19aoy', '260105SE300', 600),
('572112', '572112', 150),
('2021992', '260105SE400', 108),
('57654-C', '260105SE340', 150),
('5430', '250823SE350', 150),
('2202380', '251205SE597', 100),
('32001-00-00', '251228SE340', 120),
('A-025759-015F', '260125ACC1150', 200),
('101152', '2024524E700', 200);
