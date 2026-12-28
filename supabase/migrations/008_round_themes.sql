-- Round themes: content.data.themes = {round: theme}; host_next puts it in the question.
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
    'whoami', coalesce(host_sync_content.data->'whoami', '[]'::jsonb), 'pictures', coalesce(host_sync_content.data->'pictures', '[]'::jsonb),
    'themes', coalesce(host_sync_content.data->'themes', '{}'::jsonb)), updated_at = now() where id = 1;
  delete from images im where not exists (select 1 from questions where image_id = im.id) and not exists (select 1 from pictures where image_id = im.id);
  return jsonb_build_object('questions', n_q, 'pictures_updated', n_p);
end $$;

create or replace function public.host_next(p text, gid uuid) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare g games; q questions; prev_cat text; next_cat text; v_lead numeric; v_new_round boolean; v_round int;
  v_last_of_round boolean; v_final boolean; v_mult int := 1; v_theme text;
begin perform _require_host(p);
  select * into g from games where id = gid for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.q_index + 1 >= g.q_total then
    update games set phase = 'podium', updated_at = now() where id = gid returning * into g; return g;
  end if;
  select * into q from questions where id = g.question_ids[g.q_index + 2];
  if g.q_index >= 0 then select category into prev_cat from questions where id = g.question_ids[g.q_index + 1]; end if;
  if g.q_index + 3 <= g.q_total then select category into next_cat from questions where id = g.question_ids[g.q_index + 3]; end if;
  v_new_round := prev_cat is distinct from q.category;
  v_final := g.q_index + 2 = g.q_total;
  v_last_of_round := v_final or next_cat is distinct from q.category;
  select count(distinct c) into v_round from (
    select qq.category c from unnest(g.question_ids[1:g.q_index + 2]) as u(id) join questions qq on qq.id = u.id) s;
  if v_final and coalesce((g.twists->>'final_triple')::boolean, false) then v_mult := 3;
  elsif g.twists->>'double' = 'last' and v_last_of_round then v_mult := 2;
  elsif g.twists->>'double' = 'random' and g.q_index >= 0 and random() < 0.25 then v_mult := 2;
  end if;
  select data->'themes'->>q.category into v_theme from content where id = 1;
  v_lead := case when v_new_round then 9 when v_mult > 1 then 8 else 6 end;
  update games set phase = 'question', q_index = g.q_index + 1, answer_count = 0,
    q_starts_at = now() + make_interval(secs => v_lead),
    q_ends_at = now() + make_interval(secs => v_lead + q.time_limit),
    question = jsonb_build_object(
      'n', g.q_index + 2, 'total', g.q_total, 'category', q.category, 'text', q.text,
      'choices', to_jsonb(q.choices), 'time_limit', q.time_limit, 'points', q.points * v_mult,
      'image_id', q.image_id, 'new_round', v_new_round, 'round', v_round, 'mult', v_mult, 'final', v_final, 'theme', v_theme),
    updated_at = now()
  where id = gid returning * into g;
  return g; end $$;

-- Themes from GAMES.md, applied without touching questions.
update content set data = data || jsonb_build_object('themes', jsonb_build_object('Movies','kids-movies','Tamil & Hindi Movies','tamil-hindi','Islamic','islamic','Family','family')) where id = 1;
