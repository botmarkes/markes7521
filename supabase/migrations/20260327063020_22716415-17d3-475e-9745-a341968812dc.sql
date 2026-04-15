-- Fix the security definer view issue by recreating as security invoker
DROP VIEW IF EXISTS public.sites_public;

CREATE VIEW public.sites_public
WITH (security_invoker = true)
AS
SELECT 
  id, name, description, url, icon_url, category_id, 
  credential_type, is_active, proxy_enabled, extra_urls,
  sort_order, created_at, updated_at
FROM public.sites
WHERE is_active = true;

GRANT SELECT ON public.sites_public TO authenticated;

-- Now we need a policy that allows regular users to SELECT non-sensitive columns
-- Since the view uses security_invoker, the querying user's permissions apply
-- We need to allow regular authenticated users to read from the base table for the view to work
-- But we must restrict what they see - use the view as the interface

-- Re-add a policy for regular users but only for the view to work
DROP POLICY IF EXISTS "Authenticated can view active sites metadata" ON public.sites;

-- Allow all authenticated users to SELECT active sites (view filters columns)
CREATE POLICY "Authenticated can view active sites"
  ON public.sites
  FOR SELECT
  TO authenticated
  USING (is_active = true);