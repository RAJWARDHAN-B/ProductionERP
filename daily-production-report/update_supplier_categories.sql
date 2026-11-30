-- The 'category' column in the 'suppliers' table is already of type 'text'
-- and has no strict constraints, so Supabase will automatically accept the new categories
-- without requiring an SQL migration. 

-- However, if you would like to enforce strict validation on the database level 
-- to ONLY allow these specific categories, you can run the following SQL command:

ALTER TABLE public.suppliers DROP CONSTRAINT IF EXISTS suppliers_category_check;
ALTER TABLE public.suppliers ADD CONSTRAINT suppliers_category_check 
CHECK (category IN ('Raw Material', 'Service', 'Tooling', 'Packaging', 'Job Work', 'Consumable'));
