-- Which teams have answered the current question (names only, no choices). Lights the lock-in chips
-- on the host even if a phone's live signal is lost.
create or replace function public.host_answered(p text, gid uuid) returns text[]
language plpgsql stable security definer set search_path = public, extensions as $$
declare g games; v text[];
begin perform _require_host(p);
  select * into g from games where id = gid;
  select coalesce(array_agg(t.name), '{}') into v from answers a join teams t on t.id = a.team_id
  where a.game_id = gid and a.q_index = g.q_index;
  return v; end $$;
