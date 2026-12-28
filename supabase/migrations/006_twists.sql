-- Party twists: Double Points, triple-points final, comeback bonus.
-- games.twists = {"double": "off"|"last"|"random", "final_triple": bool, "comeback": bool}
alter table public.games add column if not exists twists jsonb not null default '{}'::jsonb;
alter table public.teams add column if not exists last_bonus int not null default 0;

create or replace function public.host_set_twists(p text, gid uuid, tw jsonb) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare g games;
begin perform _require_host(p);
  update games set twists = coalesce(tw, '{}'::jsonb), updated_at = now() where id = gid returning * into g;
  return g; end $$;

create or replace function public.host_next(p text, gid uuid) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare g games; q questions; prev_cat text; next_cat text; v_lead numeric; v_new_round boolean; v_round int;
  v_last_of_round boolean; v_final boolean; v_mult int := 1;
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
  v_lead := case when v_new_round then 9 when v_mult > 1 then 8 else 6 end;
  update games set phase = 'question', q_index = g.q_index + 1, answer_count = 0,
    q_starts_at = now() + make_interval(secs => v_lead),
    q_ends_at = now() + make_interval(secs => v_lead + q.time_limit),
    question = jsonb_build_object(
      'n', g.q_index + 2, 'total', g.q_total, 'category', q.category, 'text', q.text,
      'choices', to_jsonb(q.choices), 'time_limit', q.time_limit, 'points', q.points * v_mult,
      'image_id', q.image_id, 'new_round', v_new_round, 'round', v_round, 'mult', v_mult, 'final', v_final),
    updated_at = now()
  where id = gid returning * into g;
  return g; end $$;

create or replace function public.submit_answer(tok uuid, qi integer, pick integer) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t_id uuid; g games; q questions; v_el numeric; v_ok boolean; v_pts int; v_mult int;
begin
  select team_id into t_id from team_tokens where token = tok;
  if t_id is null then return jsonb_build_object('ok', false, 'reason', 'unknown team'); end if;
  select g2.* into g from games g2 join teams t on t.game_id = g2.id where t.id = t_id;
  if g.phase <> 'question' or g.q_index <> qi then return jsonb_build_object('ok', false, 'reason', 'too late'); end if;
  if now() < g.q_starts_at - interval '300 milliseconds' then return jsonb_build_object('ok', false, 'reason', 'too early'); end if;
  if now() > g.q_ends_at + interval '800 milliseconds' then return jsonb_build_object('ok', false, 'reason', 'too late'); end if;
  select * into q from questions where id = g.question_ids[qi + 1];
  v_mult := greatest(1, coalesce((g.question->>'mult')::int, 1));
  v_el := greatest(0, extract(epoch from (now() - g.q_starts_at)));
  v_ok := pick = q.correct;
  v_pts := case when v_ok then round(q.points * v_mult * (1 - least(1, v_el / q.time_limit) / 2.0)) else 0 end;
  begin
    insert into answers (game_id, team_id, q_index, choice, correct, points, elapsed_ms)
    values (g.id, t_id, qi, pick, v_ok, v_pts, (v_el * 1000)::int);
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'already answered');
  end;
  update games set answer_count = answer_count + 1, updated_at = now() where id = g.id;
  return jsonb_build_object('ok', true, 'elapsed_ms', (v_el * 1000)::int);
end $$;

create or replace function public.host_reveal(p text, gid uuid) returns games
language plpgsql security definer set search_path = public, extensions as $$
declare g games; q questions; v_counts jsonb; v_min int; v_max int; v_n int; v_fast text;
begin perform _require_host(p);
  select * into g from games where id = gid for update;
  if g.phase <> 'question' then return g; end if;
  select * into q from questions where id = g.question_ids[g.q_index + 1];
  select coalesce(jsonb_agg(c order by i), '[]'::jsonb) into v_counts from (
    select i, (select count(*) from answers a where a.game_id = gid and a.q_index = g.q_index and a.choice = i) c
    from generate_series(0, array_length(q.choices, 1) - 1) i) s;
  select min(score), max(score), count(*) into v_min, v_max, v_n from teams where game_id = gid;
  select t.name into v_fast from answers a join teams t on t.id = a.team_id
    where a.game_id = gid and a.q_index = g.q_index and a.correct order by a.elapsed_ms limit 1;
  update teams set last_bonus = 0 where game_id = gid;
  update teams t set score = t.score + a.points, last_points = a.points, last_correct = a.correct,
    streak = case when a.correct then t.streak + 1 else 0 end
  from answers a where a.team_id = t.id and a.game_id = gid and a.q_index = g.q_index;
  update teams t set last_points = 0, last_correct = null, streak = 0
  where t.game_id = gid and not exists (select 1 from answers a where a.team_id = t.id and a.q_index = g.q_index);
  -- Comeback bonus: the team(s) in last place before this question get +250 for a correct answer.
  if coalesce((g.twists->>'comeback')::boolean, false) and v_n >= 3 and v_min < v_max then
    update teams set score = score + 250, last_bonus = 250
    where game_id = gid and last_correct and score - last_points = v_min;
  end if;
  update games set phase = 'reveal', q_ends_at = least(q_ends_at, now()),
    question = question || jsonb_build_object('correct', q.correct, 'counts', v_counts, 'fastest', v_fast), updated_at = now()
  where id = gid returning * into g;
  return g; end $$;

-- my_status: also report the comeback bonus.
create or replace function public.my_status(tok uuid) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare t teams; g games; a answers; v_rank int; v_teams int; v_ahead teams;
begin
  select tm.* into t from teams tm join team_tokens k on k.team_id = tm.id where k.token = tok;
  if t.id is null then return null; end if;
  select * into g from games where id = t.game_id;
  select * into a from answers where team_id = t.id and q_index = g.q_index;
  select count(*) + 1 into v_rank from teams where game_id = t.game_id and score > t.score;
  select count(*) into v_teams from teams where game_id = t.game_id;
  select * into v_ahead from teams where game_id = t.game_id and score > t.score order by score asc limit 1;
  return jsonb_build_object('team_id', t.id, 'game_id', t.game_id, 'name', t.name, 'emoji', t.emoji,
    'score', t.score, 'streak', t.streak, 'last_points', t.last_points, 'last_correct', t.last_correct,
    'last_bonus', t.last_bonus, 'rank', v_rank, 'teams', v_teams, 'answered', a.id is not null, 'choice', a.choice,
    'elapsed_ms', a.elapsed_ms, 'q_index', g.q_index, 'game_active', g.active,
    'ahead_name', v_ahead.name, 'ahead_gap', v_ahead.score - t.score);
end $$;
