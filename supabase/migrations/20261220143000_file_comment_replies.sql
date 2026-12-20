-- Add reply threading to FileLink comment threads.
alter table public.file_comments
  add column if not exists parent_comment_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.file_comments'::regclass
      and conname = 'file_comments_id_file_id_key'
  ) then
    alter table public.file_comments
      add constraint file_comments_id_file_id_key unique (id, file_id);
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.file_comments'::regclass
      and conname = 'file_comments_parent_same_file_fkey'
  ) then
    alter table public.file_comments
      add constraint file_comments_parent_same_file_fkey
      foreign key (parent_comment_id, file_id)
      references public.file_comments (id, file_id)
      on delete cascade;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.file_comments'::regclass
      and conname = 'file_comments_parent_not_self_check'
  ) then
    alter table public.file_comments
      add constraint file_comments_parent_not_self_check
      check (parent_comment_id is null or parent_comment_id <> id);
  end if;
end;
$$;

create index if not exists file_comments_parent_thread_idx
  on public.file_comments (file_id, parent_comment_id, created_at asc);
