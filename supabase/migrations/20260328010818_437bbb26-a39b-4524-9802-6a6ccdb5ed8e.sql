
-- Table to track admin extensions
CREATE TABLE public.admin_extensions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  file_path TEXT NOT NULL,
  file_size BIGINT DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.admin_extensions ENABLE ROW LEVEL SECURITY;

-- Only admins can manage extensions
CREATE POLICY "Admins can select extensions"
  ON public.admin_extensions FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can insert extensions"
  ON public.admin_extensions FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can update extensions"
  ON public.admin_extensions FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete extensions"
  ON public.admin_extensions FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Storage bucket for extension ZIP files (private, admin-only)
INSERT INTO storage.buckets (id, name, public) VALUES ('extensions', 'extensions', false);

-- Storage RLS: only admins can upload/read/delete extension files
CREATE POLICY "Admins can upload extensions"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'extensions' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can read extensions"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'extensions' AND public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete extensions"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'extensions' AND public.has_role(auth.uid(), 'admin'));
