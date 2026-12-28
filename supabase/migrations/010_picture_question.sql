-- Picture guess: "When" and "Custom" kinds. Custom photos carry the host's own question.
alter table public.pictures add column if not exists question text not null default '';

create or replace function public.host_upsert_picture(p text, pic jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin perform _require_host(p);
  v_id := nullif(pic->>'id','')::uuid;
  if v_id is null then
    insert into pictures (kind, question, answer, image_id, sort)
    values (coalesce(pic->>'kind','Who'), coalesce(pic->>'question',''), coalesce(pic->>'answer',''), nullif(pic->>'image_id','')::uuid, coalesce((pic->>'sort')::int, 0))
    returning id into v_id;
  else
    update pictures set kind = coalesce(pic->>'kind','Who'), question = coalesce(pic->>'question',''), answer = coalesce(pic->>'answer',''),
      image_id = nullif(pic->>'image_id','')::uuid, sort = coalesce((pic->>'sort')::int, 0) where id = v_id;
  end if; return v_id; end $$;
