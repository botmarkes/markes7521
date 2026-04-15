-- Restaurar a política original que permite usuários autenticados verem sites ativos
DROP POLICY IF EXISTS "Authenticated can view active sites metadata" ON public.sites;

CREATE POLICY "Authenticated can view active sites"
ON public.sites
FOR SELECT
TO authenticated
USING (is_active = true);

-- Remover a view que foi criada desnecessariamente
DROP VIEW IF EXISTS public.sites_safe;