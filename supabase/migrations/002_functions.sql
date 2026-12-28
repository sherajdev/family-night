-- Family Night: RPC functions. All writes go through these SECURITY DEFINER functions.
-- host_* functions need the host passcode (bcrypt hash in host_config). Players use their team token.

create or replace function public._is_host(p text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from host_config where id = 1 and pass_hash = crypt(coalesce(p,''), pass_hash));
$$;

create or replace function public._require_host(p text) returns void
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not _is_host(p) then raise exception 'Wrong host passcode' using errcode = '28000'; end if;
end $$;

create or replace function public.server_now() returns timestamptz language sql stable as $$ select now() $$;

create or replace function public.host_login(p text) returns boolean
language sql stable security definer set search_path = public, extensions as $$ select _is_host(p) $$;

-- Questions
create or replace function public.host_list_questions(p text) returns setof questions
language plpgsql stable security definer set search_path = public, extensions as $$
begin perform _require_host(p);
  return query select * from questions order by category, sort, created_at; end $$;

create or replace function public.host_upsert_question(p text, q jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin perform _require_host(p);
  v_id := nullif(q->>'id','')::uuid;
  if v_id is null then
    insert into questions (category, text, choices, correct, time_limit, points, image_id, sort, enabled)
    values (q->>'category', q->>'text',
      array(select jsonb_array_elements_text(q->'choices')),
      (q->>'correct')::int, coalesce((q->>'time_limit')::int, 20), coalesce((q->>'points')::int, 1000),
      nullif(q->>'image_id','')::uuid, coalesce((q->>'sort')::int, 0), coalesce((q->>'enabled')::boolean, true))
    returning id into v_id;
  else
    update questions set category = q->>'category', text = q->>'text',
      choices = array(select jsonb_array_elements_text(q->'choices')),
      correct = (q->>'correct')::int, time_limit = coalesce((q->>'time_limit')::int, 20),
      points = coalesce((q->>'points')::int, 1000), image_id = nullif(q->>'image_id','')::uuid,
      sort = coalesce((q->>'sort')::int, 0), enabled = coalesce((q->>'enabled')::boolean, true)
    where id = v_id;
  end if;
  return v_id; end $$;

create or replace function public.host_delete_question(p text, qid uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_img uuid;
begin perform _require_host(p);
  delete from questions where id = qid returning image_id into v_img;
  if v_img is not null and not exists (select 1 from questions where image_id = v_img)
     and not exists (select 1 from pictures where image_id = v_img) then
    delete from images where id = v_img; end if; end $$;

-- Images
create or replace function public.host_save_image(p text, data text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin perform _require_host(p);
  if length(data) > 3000000 then raise exception 'Image too large'; end if;
  insert into images (data) values (data) returning id into v_id; return v_id; end $$;

create or replace function public.host_get_image(p text, iid uuid) returns text
language plpgsql stable security definer set search_path = public, extensions as $$
begin perform _require_host(p); return (select data from images where id = iid); end $$;

create or replace function public.host_delete_image(p text, iid uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin perform _require_host(p);
  update questions set image_id = null where image_id = iid;
  delete from images where id = iid; end $$;

-- Pictures (picture guess)
create or replace function public.host_list_pictures(p text) returns setof pictures
language plpgsql stable security definer set search_path = public, extensions as $$
begin perform _require_host(p); return query select * from pictures order by sort, created_at; end $$;

create or replace function public.host_upsert_picture(p text, pic jsonb) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid;
begin perform _require_host(p);
  v_id := nullif(pic->>'id','')::uuid;
  if v_id is null then
    insert into pictures (kind, answer, image_id, sort)
    values (coalesce(pic->>'kind','Who'), coalesce(pic->>'answer',''), nullif(pic->>'image_id','')::uuid, coalesce((pic->>'sort')::int, 0))
    returning id into v_id;
  else
    update pictures set kind = coalesce(pic->>'kind','Who'), answer = coalesce(pic->>'answer',''),
      image_id = nullif(pic->>'image_id','')::uuid, sort = coalesce((pic->>'sort')::int, 0) where id = v_id;
  end if; return v_id; end $$;

create or replace function public.host_delete_picture(p text, pid uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare v_img uuid;
begin perform _require_host(p);
  delete from pictures where id = pid returning image_id into v_img;
  if v_img is not null and not exists (select 1 from questions where image_id = v_img) then
    delete from images where id = v_img; end if; end $$;

create or replace function public.host_delete_all_photos(p text) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin perform _require_host(p);
  delete from pictures;
  update questions set image_id = null where image_id is not null;
  delete from images; get diagnostics n = row_count; return n; end $$;

-- Games
create or replace function public.host_create_game(p text, categories text[]) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare v_pin text; v_ids uuid[]; g games;
begin perform _require_host(p);
  select array_agg(q.id order by array_position(categories, q.category), q.sort, q.created_at) into v_ids
  from questions q where q.enabled and q.category = any(categories);
  if v_ids is null then raise exception 'No questions in those rounds'; end if;
  update games set active = false where active;
  loop
    v_pin := lpad((floor(random() * 900000) + 100000)::int::text, 6, '0');
    exit when not exists (select 1 from games where pin = v_pin);
  end loop;
  insert into games (pin, question_ids, q_total) values (v_pin, v_ids, array_length(v_ids, 1)) returning * into g;
  return g; end $$;

create or replace function public.host_current_game(p text) returns games
language plpgsql stable security definer set search_path = public, extensions as $$
declare g games;
begin perform _require_host(p);
  select * into g from games where active order by created_at desc limit 1; return g; end $$;

-- Moves to the next question (or the podium). Lead time = "get ready" seconds before answers open:
-- 9s when a new round starts (round banner + get ready), otherwise 6s.
create or replace function public.host_next(p text, gid uuid) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare g games; q questions; prev_cat text; v_lead numeric; v_new_round boolean; v_round int;
begin perform _require_host(p);
  select * into g from games where id = gid for update;
  if g.id is null then raise exception 'Game not found'; end if;
  if g.q_index + 1 >= g.q_total then
    update games set phase = 'podium', updated_at = now() where id = gid returning * into g; return g;
  end if;
  select * into q from questions where id = g.question_ids[g.q_index + 2];
  if g.q_index >= 0 then select category into prev_cat from questions where id = g.question_ids[g.q_index + 1]; end if;
  v_new_round := prev_cat is distinct from q.category;
  select count(distinct c) into v_round from (
    select qq.category c from unnest(g.question_ids[1:g.q_index + 2]) as u(id) join questions qq on qq.id = u.id) s;
  v_lead := case when v_new_round then 9 else 6 end;
  update games set phase = 'question', q_index = g.q_index + 1, answer_count = 0,
    q_starts_at = now() + make_interval(secs => v_lead),
    q_ends_at = now() + make_interval(secs => v_lead + q.time_limit),
    question = jsonb_build_object(
      'n', g.q_index + 2, 'total', g.q_total, 'category', q.category, 'text', q.text,
      'choices', to_jsonb(q.choices), 'time_limit', q.time_limit, 'points', q.points,
      'image_id', q.image_id, 'new_round', v_new_round, 'round', v_round),
    updated_at = now()
  where id = gid returning * into g;
  return g; end $$;

-- Ends the question: adds the correct answer + answer counts to the public question, applies scores.
create or replace function public.host_reveal(p text, gid uuid) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare g games; q questions; v_counts jsonb;
begin perform _require_host(p);
  select * into g from games where id = gid for update;
  if g.phase <> 'question' then return g; end if;
  select * into q from questions where id = g.question_ids[g.q_index + 1];
  select coalesce(jsonb_agg(c order by i), '[]'::jsonb) into v_counts from (
    select i, (select count(*) from answers a where a.game_id = gid and a.q_index = g.q_index and a.choice = i) c
    from generate_series(0, array_length(q.choices, 1) - 1) i) s;
  update teams t set score = t.score + a.points, last_points = a.points, last_correct = a.correct,
    streak = case when a.correct then t.streak + 1 else 0 end
  from answers a where a.team_id = t.id and a.game_id = gid and a.q_index = g.q_index;
  update teams t set last_points = 0, last_correct = null, streak = 0
  where t.game_id = gid and not exists (select 1 from answers a where a.team_id = t.id and a.q_index = g.q_index);
  update games set phase = 'reveal', q_ends_at = least(q_ends_at, now()),
    question = question || jsonb_build_object('correct', q.correct, 'counts', v_counts), updated_at = now()
  where id = gid returning * into g;
  return g; end $$;

create or replace function public.host_set_phase(p text, gid uuid, ph text) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare g games;
begin perform _require_host(p);
  if ph not in ('lobby','leaderboard','podium','ended') then raise exception 'Bad phase'; end if;
  update games set phase = ph, updated_at = now(), active = (ph <> 'ended') where id = gid returning * into g; return g; end $$;

create or replace function public.host_add_points(p text, tid uuid, delta int) returns int
language plpgsql security definer set search_path = public, extensions as $$
declare v int;
begin perform _require_host(p);
  update teams set score = greatest(0, score + delta) where id = tid returning score into v; return v; end $$;

create or replace function public.host_remove_team(p text, tid uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin perform _require_host(p); delete from teams where id = tid; end $$;

create or replace function public.host_change_pass(p text, newp text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin perform _require_host(p);
  if length(newp) < 6 then raise exception 'Passcode must be 6+ characters'; end if;
  update host_config set pass_hash = crypt(newp, gen_salt('bf')) where id = 1; end $$;

-- Players
create or replace function public.join_game(pin text, team_name text, emoji text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare g games; t teams; v_tok uuid; v_name text;
begin
  v_name := left(btrim(regexp_replace(coalesce(team_name,''), '\s+', ' ', 'g')), 24);
  if length(v_name) < 1 then raise exception 'Please type a team name'; end if;
  select * into g from games where games.pin = btrim(join_game.pin) and active;
  if g.id is null then raise exception 'That PIN did not work. Check the big screen.'; end if;
  if exists (select 1 from teams where game_id = g.id and lower(name) = lower(v_name)) then
    raise exception 'That team name is taken. Try another!'; end if;
  insert into teams (game_id, name, emoji) values (g.id, v_name, coalesce(nullif(left(emoji, 8), ''), '🌴')) returning * into t;
  insert into team_tokens (team_id) values (t.id) returning token into v_tok;
  return jsonb_build_object('team_id', t.id, 'token', v_tok, 'game_id', g.id, 'name', t.name, 'emoji', t.emoji);
end $$;

create or replace function public.my_status(tok uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare t teams; g games; a answers; v_rank int; v_teams int;
begin
  select tm.* into t from teams tm join team_tokens k on k.team_id = tm.id where k.token = tok;
  if t.id is null then return null; end if;
  select * into g from games where id = t.game_id;
  select * into a from answers where team_id = t.id and q_index = g.q_index;
  select count(*) + 1 into v_rank from teams where game_id = t.game_id and score > t.score;
  select count(*) into v_teams from teams where game_id = t.game_id;
  return jsonb_build_object('team_id', t.id, 'game_id', t.game_id, 'name', t.name, 'emoji', t.emoji,
    'score', t.score, 'streak', t.streak, 'last_points', t.last_points, 'last_correct', t.last_correct,
    'rank', v_rank, 'teams', v_teams, 'answered', a.id is not null, 'choice', a.choice,
    'q_index', g.q_index, 'game_active', g.active);
end $$;

-- Timing is done here, on the server: elapsed = now() - q_starts_at. Score = points * (1 - elapsed/limit/2).
create or replace function public.submit_answer(tok uuid, qi int, pick int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t_id uuid; g games; q questions; v_el numeric; v_ok boolean; v_pts int;
begin
  select team_id into t_id from team_tokens where token = tok;
  if t_id is null then return jsonb_build_object('ok', false, 'reason', 'unknown team'); end if;
  select g2.* into g from games g2 join teams t on t.game_id = g2.id where t.id = t_id;
  if g.phase <> 'question' or g.q_index <> qi then return jsonb_build_object('ok', false, 'reason', 'too late'); end if;
  if now() < g.q_starts_at - interval '300 milliseconds' then return jsonb_build_object('ok', false, 'reason', 'too early'); end if;
  if now() > g.q_ends_at + interval '800 milliseconds' then return jsonb_build_object('ok', false, 'reason', 'too late'); end if;
  select * into q from questions where id = g.question_ids[qi + 1];
  v_el := greatest(0, extract(epoch from (now() - g.q_starts_at)));
  v_ok := pick = q.correct;
  v_pts := case when v_ok then round(q.points * (1 - least(1, v_el / q.time_limit) / 2.0)) else 0 end;
  begin
    insert into answers (game_id, team_id, q_index, choice, correct, points, elapsed_ms)
    values (g.id, t_id, qi, pick, v_ok, v_pts, (v_el * 1000)::int);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'already answered');
  end;
  update games set answer_count = answer_count + 1, updated_at = now() where id = g.id;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public._is_host(text) from public, anon, authenticated;
revoke all on function public._require_host(text) from public, anon, authenticated;

-- Set the host passcode (run once, with your own value):
-- insert into host_config (id, pass_hash) values (1, crypt('YOUR-PASSCODE', gen_salt('bf')))
--   on conflict (id) do update set pass_hash = excluded.pass_hash;
