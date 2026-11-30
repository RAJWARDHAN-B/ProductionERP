-- 1. Create the table if it does not exist
CREATE TABLE IF NOT EXISTS public.ledger_groups (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL,
    nature text,
    is_primary boolean DEFAULT true,
    parent_id uuid REFERENCES public.ledger_groups(id) ON DELETE CASCADE,
    created_at timestamp with time zone DEFAULT now()
);

-- 2. Add missing columns and relax constraints if the table existed but was different
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ledger_groups' AND column_name='is_primary') THEN
        ALTER TABLE public.ledger_groups ADD COLUMN is_primary boolean DEFAULT true;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ledger_groups' AND column_name='parent_id') THEN
        ALTER TABLE public.ledger_groups ADD COLUMN parent_id uuid REFERENCES public.ledger_groups(id) ON DELETE CASCADE;
    END IF;
    
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ledger_groups' AND column_name='nature') THEN
        ALTER TABLE public.ledger_groups ADD COLUMN nature text;
    END IF;

    -- Drop NOT NULL constraint on nature if it exists, to avoid issues
    ALTER TABLE public.ledger_groups ALTER COLUMN nature DROP NOT NULL;
EXCEPTION
    WHEN OTHERS THEN
        -- Ignore errors if column doesn't have NOT NULL constraint
        NULL;
END $$;

-- 3. Ensure name is unique for UPSERT (ON CONFLICT)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'ledger_groups_name_key'
    ) THEN
        ALTER TABLE public.ledger_groups ADD CONSTRAINT ledger_groups_name_key UNIQUE (name);
    END IF;
END $$;

-- 4. Set up Row Level Security (RLS)
ALTER TABLE public.ledger_groups ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
    DROP POLICY IF EXISTS "Allow auth all on ledger_groups" ON public.ledger_groups;
    CREATE POLICY "Allow auth all on ledger_groups" ON public.ledger_groups FOR ALL TO authenticated USING (true);
END $$;

-- 5. Seed Primary Groups
INSERT INTO public.ledger_groups (name, is_primary, nature)
VALUES 
    ('Capital Account', true, 'Capital'),
    ('Current Assets', true, 'Asset'),
    ('Current Liabilities', true, 'Liability'),
    ('Direct Costs / Direct Expenses', true, 'Expense'),
    ('Direct Incomes', true, 'Income'),
    ('Fixed Assets', true, 'Asset'),
    ('Indirect Costs / Indirect Expenses', true, 'Expense'),
    ('Indirect Incomes', true, 'Income'),
    ('Investments', true, 'Asset'),
    ('Loans (Liability)', true, 'Liability'),
    ('Miscellaneous Expenses (Asset)', true, 'Asset'),
    ('Purchase Accounts', true, 'Expense'),
    ('Sales Accounts', true, 'Income'),
    ('Suspense Account', true, 'Liability'),
    ('Branch / Divisions', true, 'Liability')
ON CONFLICT (name) DO UPDATE SET is_primary = true, nature = EXCLUDED.nature, parent_id = null;

-- 6. Seed Sub-Groups
INSERT INTO public.ledger_groups (name, is_primary, nature, parent_id)
VALUES 
    ('Bank Accounts', false, 'Asset', (SELECT id FROM public.ledger_groups WHERE name = 'Current Assets')),
    ('Cash-in-Hand', false, 'Asset', (SELECT id FROM public.ledger_groups WHERE name = 'Current Assets')),
    ('Deposits', false, 'Asset', (SELECT id FROM public.ledger_groups WHERE name = 'Current Assets')),
    ('Loans & Advances', false, 'Asset', (SELECT id FROM public.ledger_groups WHERE name = 'Current Assets')),
    ('Stock-in-Hand', false, 'Asset', (SELECT id FROM public.ledger_groups WHERE name = 'Current Assets')),
    ('Sundry Debtors', false, 'Asset', (SELECT id FROM public.ledger_groups WHERE name = 'Current Assets')),
    
    ('Duties & Taxes', false, 'Liability', (SELECT id FROM public.ledger_groups WHERE name = 'Current Liabilities')),
    ('Provisions', false, 'Liability', (SELECT id FROM public.ledger_groups WHERE name = 'Current Liabilities')),
    ('Sundry Creditors', false, 'Liability', (SELECT id FROM public.ledger_groups WHERE name = 'Current Liabilities')),
    
    ('Secured Loans', false, 'Liability', (SELECT id FROM public.ledger_groups WHERE name = 'Loans (Liability)')),
    ('Unsecured Loans', false, 'Liability', (SELECT id FROM public.ledger_groups WHERE name = 'Loans (Liability)')),
    
    ('Reserves & Surplus', false, 'Capital', (SELECT id FROM public.ledger_groups WHERE name = 'Capital Account'))
ON CONFLICT (name) DO UPDATE 
SET is_primary = false, 
    nature = EXCLUDED.nature,
    parent_id = EXCLUDED.parent_id;

-- Ensure ledgers table exists so AccountsLedgersTab can save ledgers under these groups
CREATE TABLE IF NOT EXISTS public.ledgers (
    id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
    name text NOT NULL,
    group_id uuid REFERENCES public.ledger_groups(id),
    opening_balance numeric DEFAULT 0,
    opening_balance_type text DEFAULT 'Dr',
    gstin text,
    created_at timestamp with time zone DEFAULT now()
);

ALTER TABLE public.ledgers ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
    DROP POLICY IF EXISTS "Allow auth all on ledgers" ON public.ledgers;
    CREATE POLICY "Allow auth all on ledgers" ON public.ledgers FOR ALL TO authenticated USING (true);
END $$;
