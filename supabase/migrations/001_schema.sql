-- Family Night: tables.
create extension if not exists pgcrypto with schema extensions;

create table public.host_config (id int primary key default 1 check (id = 1), pass_hash text not null);

create table public.images (
  id uuid primary key default gen_random_uuid(),
  data text not null,                 -- data: URL (JPEG, resized in the browser)
  created_at timestamptz not null default now()
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  category text not null,             -- round name: Movies, Islamic, Family, or anything new
  text text not null,
  choices text[] not null,            -- 2 to 4 answers
  correct int not null,               -- index into choices
  time_limit int not null default 20, -- seconds
  points int not null default 1000,   -- max points; a correct answer earns 50-100% of this by speed
  image_id uuid references public.images(id) on delete set null,
  sort int not null default 0,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.pictures (          -- picture guess (Who / What / Where), host screen only
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'Who',
  answer text not null default '',
  image_id uuid references public.images(id) on delete cascade,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  pin text not null unique,
  active boolean not null default true,
  phase text not null default 'lobby', -- lobby | question | reveal | leaderboard | podium | ended
  q_index int not null default -1,
  q_total int not null default 0,
  question_ids uuid[] not null default '{}',
  question jsonb,                      -- PUBLIC copy of the current question (no correct answer until reveal)
  answer_count int not null default 0,
  q_starts_at timestamptz,
  q_ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  name text not null,
  emoji text not null default '🌴',
  score int not null default 0,
  streak int not null default 0,
  last_points int not null default 0,
  last_correct boolean,
  joined_at timestamptz not null default now()
);
create unique index teams_game_name on public.teams (game_id, lower(name));

create table public.team_tokens (       -- secret per phone; kept out of the readable teams table
  team_id uuid primary key references public.teams(id) on delete cascade,
  token uuid not null unique default gen_random_uuid()
);

create table public.answers (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.games(id) on delete cascade,
  team_id uuid not null references public.teams(id) on delete cascade,
  q_index int not null,
  choice int not null,
  correct boolean not null,
  points int not null,
  elapsed_ms int not null,
  created_at timestamptz not null default now(),
  unique (team_id, q_index)
);

-- RLS everywhere. Only games and teams are readable by the browser (anon); nothing is writable directly.
alter table public.host_config enable row level security;
alter table public.images enable row level security;
alter table public.questions enable row level security;
alter table public.pictures enable row level security;
alter table public.games enable row level security;
alter table public.teams enable row level security;
alter table public.team_tokens enable row level security;
alter table public.answers enable row level security;

create policy games_read on public.games for select to anon, authenticated using (true);
create policy teams_read on public.teams for select to anon, authenticated using (true);

alter publication supabase_realtime add table public.games, public.teams;
