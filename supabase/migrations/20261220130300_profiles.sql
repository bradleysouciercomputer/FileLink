-- FileLink public profiles, immutable usernames, and owner-only avatar uploads.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null
    check (
      username = lower(username)
      and username ~ '^[a-z0-9_]{3,24}$'
    ),
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 40),
  bio text not null default ''
    check (char_length(bio) <= 240),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_avatar_path_owner_check
    check (
      avatar_path is null
      or split_part(avatar_path, '/', 1) = id::text
    )
);

create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to anon, authenticated, service_role;
grant insert on table public.profiles to authenticated;
grant update (display_name, bio, avatar_path, updated_at)
  on table public.profiles to authenticated;

drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
create policy "Public profiles are viewable by everyone"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
  on public.profiles
  for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create or replace function public.prevent_profile_username_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.username is distinct from old.username then
    raise exception using
      errcode = '22000',
      message = 'Usernames cannot be changed after profile creation.';
  end if;
  return new;
end;
$$;

revoke all on function public.prevent_profile_username_change() from public, anon, authenticated;

drop trigger if exists profiles_username_immutable on public.profiles;
create trigger profiles_username_immutable
  before update of username on public.profiles
  for each row
  execute function public.prevent_profile_username_change();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can upload their own profile photos" on storage.objects;
create policy "Users can upload their own profile photos"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own profile photos" on storage.objects;
create policy "Users can delete their own profile photos"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
