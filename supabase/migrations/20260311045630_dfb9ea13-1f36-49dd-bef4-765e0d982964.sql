
ALTER TABLE public.sites
  ADD COLUMN proxy_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN proxy_type text NULL DEFAULT '',
  ADD COLUMN proxy_host text NULL DEFAULT '',
  ADD COLUMN proxy_port text NULL DEFAULT '',
  ADD COLUMN proxy_account text NULL DEFAULT '',
  ADD COLUMN proxy_password text NULL DEFAULT '';
