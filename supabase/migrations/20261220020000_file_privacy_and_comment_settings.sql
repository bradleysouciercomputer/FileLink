-- FileLink file privacy and per-file comment controls.
-- The files bucket must be private so public Storage URLs cannot bypass
-- the application's per-file privacy checks.
alter table public.files
  add column if not exists is_private boolean not null default false,
  add column if not exists comments_enabled boolean not null default true;

update storage.buckets
set public = false
where id = 'files';

-- The manage-file Edge Function uses the server-only service role to update
-- settings and rotate the Storage object path when privacy changes.
grant update on table public.files to service_role;
