-- Supabase's API role rejects DELETE without a WHERE clause ("DELETE requires a WHERE clause").
create or replace function public.host_sync_content(p text, data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare q jsonb; i int := 0; v_img uuid; n_q int := 0; n_p int := 0; pic record; slot jsonb;
begin perform _require_host(p);
  update games set active = false, phase = 'ended', updated_at = now() where active;
  create temp table _old on commit drop as select text, image_id from questions where image_id is not null;
  delete from questions where true;
  for q in select * from jsonb_array_elements(coalesce(host_sync_content.data->'questions', '[]'::jsonb)) loop
    i := i + 1;
    select image_id into v_img from _old where _old.text = q->>'text' limit 1;
    insert into questions (category, text, choices, correct, time_limit, points, image_id, sort, enabled)
    values (q->>'category', q->>'text', array(select jsonb_array_elements_text(q->'choices')),
      (q->>'correct')::int, coalesce((q->>'time_limit')::int, 20), coalesce((q->>'points')::int, 1000),
      v_img, coalesce((q->>'sort')::int, i), coalesce((q->>'enabled')::boolean, true));
    n_q := n_q + 1;
  end loop;
  i := 0;
  for pic in select id from pictures order by sort, created_at loop
    slot := host_sync_content.data->'pictures'->i;
    exit when slot is null;
    update pictures set kind = coalesce(slot->>'kind', kind), answer = coalesce(slot->>'answer', answer), sort = i + 1 where id = pic.id;
    i := i + 1; n_p := n_p + 1;
  end loop;
  update content set data = jsonb_build_object('schedule', coalesce(host_sync_content.data->'schedule', '[]'::jsonb),
    'whoami', coalesce(host_sync_content.data->'whoami', '[]'::jsonb), 'pictures', coalesce(host_sync_content.data->'pictures', '[]'::jsonb)), updated_at = now() where id = 1;
  delete from images im where not exists (select 1 from questions where image_id = im.id) and not exists (select 1 from pictures where image_id = im.id);
  return jsonb_build_object('questions', n_q, 'pictures_updated', n_p);
end $$;

create or replace function public.host_delete_all_photos(p text) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin perform _require_host(p);
  delete from pictures where true;
  update questions set image_id = null where image_id is not null;
  delete from images where true; get diagnostics n = row_count; return n; end $$;
