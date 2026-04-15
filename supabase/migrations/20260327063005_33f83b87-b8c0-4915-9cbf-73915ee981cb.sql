-- Drop the overly permissive policy that exposes credentials to all users
DROP POLICY IF EXISTS "Authenticated can view active sites" ON public.sites;

-- Create a restricted policy: regular users can only see non-sensitive metadata via a secure view
-- Admins already have full access via "Admins can manage sites" policy

-- Create a secure view that excludes sensitive columns for regular users
CREATE OR REPLACE VIEW public.sites_public AS
SELECT 
  id, name, description, url, icon_url, category_id, 
  credential_type, is_active, proxy_enabled, extra_urls,
  sort_order, created_at, updated_at
FROM public.sites
WHERE is_active = true;

-- Grant access to the view for authenticated users
GRANT SELECT ON public.sites_public TO authenticated;

-- Add a policy so regular authenticated users can SELECT from sites_public
-- (The view runs as the view owner, but we need a policy on the base table for admin access)
-- Regular users now use the view or edge function, not the base table directly

-- Create a new restrictive policy: only admins can SELECT from the base sites table
CREATE POLICY "Authenticated can view active sites metadata"
  ON public.sites
  FOR SELECT
  TO authenticated
  USING (
    is_active = true 
    AND has_role(auth.uid(), 'admin'::app_role)
  );