-- Drop the security barrier view (flagged by linter)
DROP VIEW IF EXISTS public.sites_safe;

-- Drop the current policy for regular users
DROP POLICY IF EXISTS "Authenticated can view active sites metadata" ON public.sites;

-- Create a new policy: only admins can access the sites table directly
-- Regular users will use the get-sites edge function which uses service_role
-- This prevents any credential leakage through direct table access