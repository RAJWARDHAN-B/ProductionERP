const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

async function runSQL() {
    const sql = `
    CREATE TABLE IF NOT EXISTS public.user_approvals (
        id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
        email text NOT NULL UNIQUE,
        is_approved boolean NOT NULL DEFAULT false,
        created_at timestamp with time zone DEFAULT now()
    );

    ALTER TABLE public.user_approvals ENABLE ROW LEVEL SECURITY;

    -- Admin can read all
    CREATE POLICY "Admins can view all approvals" ON public.user_approvals 
    FOR SELECT TO authenticated 
    USING (auth.jwt() ->> 'email' = 'admin@gabril.com');

    -- Admin can update all
    CREATE POLICY "Admins can update all approvals" ON public.user_approvals 
    FOR UPDATE TO authenticated 
    USING (auth.jwt() ->> 'email' = 'admin@gabril.com');
    
    -- Admin can delete all
    CREATE POLICY "Admins can delete all approvals" ON public.user_approvals 
    FOR DELETE TO authenticated 
    USING (auth.jwt() ->> 'email' = 'admin@gabril.com');

    -- Anyone can insert (to request approval)
    CREATE POLICY "Anyone can insert an approval request" ON public.user_approvals 
    FOR INSERT TO public 
    WITH CHECK (true);

    -- Also, we should probably add the hardcoded operators to avoid them needing approval if they already exist
    INSERT INTO public.user_approvals (email, is_approved) 
    VALUES 
    ('admin@gabril.com', true),
    ('operator@gabril.in', true),
    ('production@gabril.in', true)
    ON CONFLICT (email) DO UPDATE SET is_approved = true;
    `;

    const { error } = await supabase.rpc('execute_sql', { sql_query: sql }); // Note: This requires a custom rpc function if it doesn't already exist. 
    // Wait, Supabase doesn't expose an 'execute_sql' rpc by default.
    // I should probably try to see if there's a better way or just use the dashboard if I had it.
    // However, I can try to find if they have a 'run_sql' thing or just insert manually via table.
    
    // Alternative: Just try to create the table using standard JS if possible (not possible for create table).
    // Let's assume the user can run the SQL or I'll provide it.
    // Actually, I'll use the 'rest' api to check if the table exists, but I can't create it.
    
    console.log("SQL to run in Supabase SQL Editor:");
    console.log(sql);
};

runSQL();
