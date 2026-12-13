-- Eidolon: gallery phase 2 - group variants made from the same prompt.
-- Safe to run more than once. Run in Supabase: SQL Editor -> New query -> paste -> Run.
-- Pictures one person made from the exact same prompt form one batch (oldest = variant 0).
-- 1) Existing pictures get a batch (a picture with a unique prompt is simply a batch of one).
-- 2) New pictures are put in their batch automatically as they are saved.
-- The trigger can never stop a picture from being saved: if anything inside it fails, the picture is saved without a batch.
-- No prices, plans, credits or usage counts are touched.

-- 1. Backfill existing generated pictures that have no batch yet.
with grouped as (
  select id,
         md5(user_id::text || '|' || prompt)::uuid as bid,
         row_number() over (partition by user_id, prompt order by created_at, id) - 1 as vi
    from public.generations
   where kind = 'image'
     and blocked = false
     and batch_id is null
     and source_kind = 'generated'
     and result_url is not null
     and prompt is not null
     and length(prompt) > 0
)
update public.generations g
   set batch_id = grouped.bid,
       variant_index = grouped.vi
  from grouped
 where g.id = grouped.id;

-- 2. Automatic batch for new pictures.
create or replace function public.assign_generation_batch()
returns trigger
language plpgsql
as $$
begin
  begin
    if new.batch_id is null then
      new.batch_id := md5(new.user_id::text || '|' || new.prompt)::uuid;
      new.variant_index := coalesce(
        (select max(variant_index) from public.generations where batch_id = new.batch_id), -1
      ) + 1;
    end if;
  exception when others then
    new.batch_id := null;
    new.variant_index := null;
  end;
  return new;
end;
$$;

drop trigger if exists generations_assign_batch on public.generations;
create trigger generations_assign_batch
  before insert on public.generations
  for each row
  when (
    new.kind = 'image'
    and new.blocked = false
    and new.source_kind = 'generated'
    and new.result_url is not null
    and new.prompt is not null
    and length(new.prompt) > 0
  )
  execute function public.assign_generation_batch();

notify pgrst, 'reload schema';
