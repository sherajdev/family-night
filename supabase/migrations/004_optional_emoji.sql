-- Teams pick their own emoji (optional).
alter table public.teams alter column emoji set default '';

create or replace function public.join_game(pin text, team_name text, emoji text)
 returns jsonb language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare g games; t teams; v_tok uuid; v_name text;
begin
  v_name := left(btrim(regexp_replace(coalesce(team_name,''), '\s+', ' ', 'g')), 24);
  if length(v_name) < 1 then raise exception 'Please type a team name'; end if;
  select * into g from games where games.pin = btrim(join_game.pin) and active;
  if g.id is null then raise exception 'That PIN did not work. Check the big screen.'; end if;
  if exists (select 1 from teams where game_id = g.id and lower(name) = lower(v_name)) then
    raise exception 'That team name is taken. Try another!'; end if;
  insert into teams (game_id, name, emoji) values (g.id, v_name, coalesce(left(emoji, 8), '')) returning * into t;
  insert into team_tokens (team_id) values (t.id) returning token into v_tok;
  return jsonb_build_object('team_id', t.id, 'token', v_tok, 'game_id', g.id, 'name', t.name, 'emoji', t.emoji);
end $function$;
