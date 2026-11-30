-- ============================================================
-- FIX: Allow users to read their own approval status
-- Run this in your Supabase SQL Editor
-- ============================================================

-- Drop any conflicting existing policies first
DROP POLICY IF EXISTS "Users can view their own approval" ON public.user_approvals;
DROP POLICY IF EXISTS "Auth users view approvals" ON public.user_approvals;

-- Allow any authenticated user to read their OWN row (matched by email in JWT)
CREATE POLICY "Users can view their own approval"
ON public.user_approvals FOR SELECT
TO authenticated
USING (email = auth.jwt() ->> 'email');

-- Admin can read ALL rows (for the approval panel)
DROP POLICY IF EXISTS "Admin can view all approvals" ON public.user_approvals;
CREATE POLICY "Admin can view all approvals"
ON public.user_approvals FOR SELECT
TO authenticated
USING (auth.jwt() ->> 'email' = 'admin@gabril.com' OR email = auth.jwt() ->> 'email');

-- Allow admin to update (approve) rows
DROP POLICY IF EXISTS "Admin can update approvals" ON public.user_approvals;
CREATE POLICY "Admin can update approvals"
ON public.user_approvals FOR UPDATE
TO authenticated
USING (auth.jwt() ->> 'email' = 'admin@gabril.com');

-- Allow admin to delete (reject) rows
DROP POLICY IF EXISTS "Admin can delete approvals" ON public.user_approvals;
CREATE POLICY "Admin can delete approvals"
ON public.user_approvals FOR DELETE
TO authenticated
USING (auth.jwt() ->> 'email' = 'admin@gabril.com');

-- Allow insert (signup creates a row)
DROP POLICY IF EXISTS "Users can insert approval request" ON public.user_approvals;
CREATE POLICY "Users can insert approval request"
ON public.user_approvals FOR INSERT
TO authenticated
WITH CHECK (email = auth.jwt() ->> 'email');
