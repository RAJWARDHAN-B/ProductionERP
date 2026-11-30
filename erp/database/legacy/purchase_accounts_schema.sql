-- 1. Add role to existing user_approvals table
ALTER TABLE public.user_approvals ADD COLUMN IF NOT EXISTS role text DEFAULT 'production';

-- 2. SUPPLIERS MASTER TABLE
CREATE TABLE IF NOT EXISTS public.suppliers (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL UNIQUE,
    current_balance numeric DEFAULT 0,
    gst_number text,
    contact text,
    supplier_code text UNIQUE,
    category text DEFAULT 'Raw Material',
    created_at timestamp with time zone DEFAULT now()
);

-- 3. PURCHASE ORDERS TABLE
CREATE TABLE IF NOT EXISTS public.purchase_orders (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    po_number text NOT NULL UNIQUE,
    po_date date NOT NULL,
    supplier_name text NOT NULL,
    purchase_ledger text,
    gst_percent numeric DEFAULT 18,
    status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'received', 'closed')),
    narration text,
    total_amount numeric DEFAULT 0,
    tax_amount numeric DEFAULT 0,
    grand_total numeric DEFAULT 0,
    created_by uuid REFERENCES auth.users(id),
    created_at timestamp with time zone DEFAULT now(),
    updated_at timestamp with time zone DEFAULT now()
);

-- 4. PO LINE ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.po_items (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    po_id uuid REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
    item_name text NOT NULL,
    item_description text,
    quantity numeric NOT NULL,
    unit text DEFAULT 'NOS',
    rate numeric NOT NULL,
    discount_percent numeric DEFAULT 0,
    amount numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

-- 5. GOODS RECEIPT NOTES (GRN) TABLE
CREATE TABLE IF NOT EXISTS public.grn_entries (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    grn_number text NOT NULL,
    reference_no text,
    grn_date date NOT NULL,
    po_id uuid REFERENCES public.purchase_orders(id),
    supplier_name text NOT NULL,
    purchase_ledger text,
    narration text,
    total_quantity numeric DEFAULT 0,
    total_amount numeric DEFAULT 0,
    qc_status text DEFAULT 'pending' CHECK (qc_status IN ('pending', 'approved', 'hold')),
    created_by uuid REFERENCES auth.users(id),
    created_at timestamp with time zone DEFAULT now()
);

-- 6. GRN LINE ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.grn_items (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    grn_id uuid REFERENCES public.grn_entries(id) ON DELETE CASCADE,
    item_name text NOT NULL,
    item_description text,
    quantity numeric NOT NULL,
    unit text DEFAULT 'NOS',
    rate numeric NOT NULL,
    amount numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

-- 7. SUPPLIER INVOICES TABLE
CREATE TABLE IF NOT EXISTS public.supplier_invoices (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    invoice_number text NOT NULL,
    invoice_date date NOT NULL,
    po_id uuid REFERENCES public.purchase_orders(id),
    grn_id uuid REFERENCES public.grn_entries(id),
    supplier_name text NOT NULL,
    purchase_ledger text,
    subtotal numeric DEFAULT 0,
    tax_amount numeric DEFAULT 0,
    grand_total numeric DEFAULT 0,
    status text DEFAULT 'pending' CHECK (status IN ('pending', 'matched', 'discrepancy', 'approved')),
    discrepancy_notes text,
    verified_by uuid REFERENCES auth.users(id),
    verified_at timestamp with time zone,
    created_by uuid REFERENCES auth.users(id),
    created_at timestamp with time zone DEFAULT now()
);

-- 8. INVOICE LINE ITEMS TABLE
CREATE TABLE IF NOT EXISTS public.invoice_items (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    invoice_id uuid REFERENCES public.supplier_invoices(id) ON DELETE CASCADE,
    item_name text NOT NULL,
    item_description text,
    quantity numeric NOT NULL,
    unit text DEFAULT 'NOS',
    rate numeric NOT NULL,
    amount numeric NOT NULL,
    created_at timestamp with time zone DEFAULT now()
);

-- ENABLE RLS
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.po_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grn_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grn_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;

-- SIMPLE POLICIES (Allow authenticated users to read/write)
-- For a strict production environment, we would separate policies by role, 
-- but this follows the existing pattern for quick operations.

CREATE POLICY "Allow auth all on suppliers" ON public.suppliers FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow auth all on purchase_orders" ON public.purchase_orders FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow auth all on po_items" ON public.po_items FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow auth all on grn_entries" ON public.grn_entries FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow auth all on grn_items" ON public.grn_items FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow auth all on supplier_invoices" ON public.supplier_invoices FOR ALL TO authenticated USING (true);
CREATE POLICY "Allow auth all on invoice_items" ON public.invoice_items FOR ALL TO authenticated USING (true);

-- UPDATE PURCHASE ORDERS STATUS CONSTRAINT
ALTER TABLE public.purchase_orders DROP CONSTRAINT IF EXISTS purchase_orders_status_check;
-- Fix any existing invalid statuses before applying the constraint
UPDATE public.purchase_orders SET status = 'open' WHERE status NOT IN ('pending', 'open', 'approved', 'partial', 'received', 'closed', 'amended');
ALTER TABLE public.purchase_orders ADD CONSTRAINT purchase_orders_status_check CHECK (status IN ('pending', 'open', 'approved', 'partial', 'received', 'closed', 'amended'));
ALTER TABLE public.purchase_orders ALTER COLUMN status SET DEFAULT 'open';

-- PO LOGS TABLE
CREATE TABLE IF NOT EXISTS public.po_logs (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    po_id uuid REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
    updated_by uuid REFERENCES auth.users(id),
    action text NOT NULL,
    details text,
    created_at timestamp with time zone DEFAULT now()
);
ALTER TABLE public.po_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow auth all on po_logs" ON public.po_logs FOR ALL TO authenticated USING (true);
