-- FileLink public comment threads with authenticated posting.
create table if not exists public.file_comments (
  id uuid primary key default gen_random_uuid(),
  file_id uuid not null references public.files(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 3000),
  created_at timestamptz not null default now()
);

create index if not exists file_comments_file_created_at_idx
  on public.file_comments (file_id, created_at asc);

alter table public.file_comments enable row level security;

-- Only the file-comments Edge Function accesses this table. It verifies the
-- caller's Auth JWT before accepting writes and only exposes comments by share ID.
revoke all on table public.file_comments from anon, authenticated;
grant usage on schema public to service_role;
grant select, insert, delete on table public.file_comments to service_role;
