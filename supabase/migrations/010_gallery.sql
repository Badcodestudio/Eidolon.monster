-- Eidolon: gallery rebuild (Phase 1).
-- Safe to run more than once. Run in Supabase: SQL Editor -> New query -> paste -> Run.
-- Adds: title / tags / category / favourite / archive columns and a few fields reserved for later phases
-- (batches, uploads, 3D back-links, featured), plus a collections table.
-- Pricing, plans and credit costs are NOT touched.

-- 1. Collections (created first because generations points at it).
create table if not exists public.collections (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  cover_generation_id bigint,
  created_at timestamptz not null default now()
);

alter table public.collections enable row level security;

drop policy if exists "own collections" on public.collections;
create policy "own collections" on public.collections
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. New columns on generations.
alter table public.generations add column if not exists title text;
alter table public.generations add column if not exists description text;
alter table public.generations add column if not exists category text;
alter table public.generations add column if not exists tags text[] not null default '{}';
alter table public.generations add column if not exists favorite boolean not null default false;
alter table public.generations add column if not exists archived_at timestamptz;
alter table public.generations add column if not exists collection_id bigint references public.collections(id) on delete set null;
alter table public.generations add column if not exists batch_id uuid;
alter table public.generations add column if not exists variant_index integer;
alter table public.generations add column if not exists width integer;
alter table public.generations add column if not exists height integer;
alter table public.generations add column if not exists thumbnail_url text;
alter table public.generations add column if not exists source_generation_id bigint references public.generations(id) on delete set null;
alter table public.generations add column if not exists source_kind text not null default 'generated';
alter table public.generations add column if not exists settings jsonb;
alter table public.generations add column if not exists featured boolean not null default false;

-- 3. Constraints that need a "does it already exist" check so the file can be re-run.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'collections_cover_fk') then
    alter table public.collections
      add constraint collections_cover_fk
      foreign key (cover_generation_id) references public.generations(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'generations_source_kind_check') then
    alter table public.generations
      add constraint generations_source_kind_check
      check (source_kind in ('generated', 'uploaded', 'variation'));
  end if;
end $$;

-- 4. Indexes.
create index if not exists generations_user_archive_time on public.generations (user_id, archived_at, created_at desc);
create index if not exists generations_batch on public.generations (batch_id);
create index if not exists generations_source on public.generations (source_generation_id);
create index if not exists generations_tags_gin on public.generations using gin (tags);
create index if not exists generations_featured_time on public.generations (featured, created_at desc);
create index if not exists collections_user on public.collections (user_id, created_at desc);

-- 5. Backfill: every existing piece gets a title (the share title, else the first 48 characters of the prompt).
--    Categories are NOT guessed; they stay empty and show as "Uncategorized" until the owner sets one.
update public.generations
   set title = coalesce(share_title, left(prompt, 48))
 where title is null
   and (share_title is not null or prompt is not null);

-- 6. Let the API pick up the new columns straight away.
notify pgrst, 'reload schema';
