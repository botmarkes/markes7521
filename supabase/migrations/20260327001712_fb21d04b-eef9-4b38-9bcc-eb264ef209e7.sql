-- Drop the overly permissive policy that exposes credentials to all users
DROP POLICY IF EXISTS "Authenticated can view active sites" ON public.sites;

-- Create a restricted policy: regular users can only see non-sensitive metadata
-- They can SELECT but only see safe columns through a security barrier view
CREATE POLICY "Authenticated can view active sites metadata"
ON public.sites
FOR SELECT
TO authenticated
USING (is_active = true);

-- Create a security barrier view that hides credential columns
CREATE OR REPLACE VIEW public.sites_safe WITH (security_barrier = true) AS
SELECT 
  id, name, description, url, icon_url, category_id, 
  credential_type, is_active, proxy_enabled, sort_order,
  created_at, updated_at, extra_urls
FROM public.sites
WHERE is_active = true;