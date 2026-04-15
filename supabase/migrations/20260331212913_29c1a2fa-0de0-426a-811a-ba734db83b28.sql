
ALTER TABLE public.admin_extensions 
ADD COLUMN site_ids jsonb DEFAULT '[]'::jsonb,
ADD COLUMN visible_to_clients boolean DEFAULT false;
