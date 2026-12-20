-- FileLink: owner-private file index with public per-file sharing links.

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  share_id uuid not null unique default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  filename text not null,
  storage_path text not null unique,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null check (size_bytes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists files_owner_created_at_idx
  on public.files (owner_id, created_at desc);

alter table public.files enable row level security;

-- The public-link Edge Function uses the server-only service_role key.
-- Do not grant this permission to anon; the frontend never uses service_role.
grant select on table public.files to service_role;

revoke all on table public.files from anon, authenticated;
grant select, insert, delete on table public.files to authenticated;

drop policy if exists "File owners can view their own file records" on public.files;
create policy "File owners can view their own file records"
  on public.files
  for select
  to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "File owners can create their own file records" on public.files;
create policy "File owners can create their own file records"
  on public.files
  for insert
  to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "File owners can delete their own file records" on public.files;
create policy "File owners can delete their own file records"
  on public.files
  for delete
  to authenticated
  using ((select auth.uid()) = owner_id);

-- Public buckets allow downloads by URL, but do not expose object listing.
-- Uploads and deletes are limited to the authenticated owner's first path segment.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', true, 52428800, null)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = null;

drop policy if exists "File owners can upload into their own folder" on storage.objects;
create policy "File owners can upload into their own folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "File owners can view their own stored objects" on storage.objects;
create policy "File owners can view their own stored objects"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "File owners can delete their own stored objects" on storage.objects;
create policy "File owners can delete their own stored objects"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'files'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
