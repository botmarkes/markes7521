-- Fix: restrict sites table SELECT to admins only
-- Regular users get site data through the get-sites edge function (uses service_role)
DROP POLICY IF EXISTS "Authenticated can view active sites" ON public.sites;

CREATE POLICY "Only admins can view sites"
  ON public.sites
  FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

-- Drop the view since it's not needed - edge function handles regular user access
DROP VIEW IF EXISTS public.sites_public;