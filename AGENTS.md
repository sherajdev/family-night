# Agent guide: set up Family Night

You are setting up this app for a family. They may not be technical: explain each step in plain words, and do the commands yourself.

## Rules

- Ask before creating anything in the user's accounts (projects, deployments) and before anything that costs money. Free tiers are enough.
- Never commit or print secrets: the host passcode, database password, `sb_secret_...` or `service_role` keys. Only the **publishable** key goes in `config.js`.
- Before pushing family names, birthdays or photos anywhere, check the repository is **private**.
- `scripts/sync-content.mjs` and `scripts/simulate.mjs` **end any open game**. Never run them during a party.
- Commands and dashboards change. If one fails, check `--help` or the current official docs instead of guessing.

## Ask the user first

If the user wants the full experience (interview, personalised questions, or the local version), follow the prompt in [PROMPT.md](PROMPT.md) and use this file for the commands. For a plain setup, ask:

1. Host names to show on screen.
2. Which region they are in.
3. A host passcode (long, no quote characters). Ask them to put it in the `HOST_PASS` environment variable themselves so it stays out of the chat, if your tool allows.
4. Whether they want the site online (Cloudflare) or only to try it on their own computer.

## Check the tools

`node -v` (18 or newer) and `git --version`. The CLIs run through `npx`, so nothing else needs installing.

## Human-only steps

Signing up and browser sign-ins: `npx supabase login` and `npx wrangler login`. Ask the user to run these and tell you when done.

## 1. Database

```bash
npx supabase init                       # keep the existing supabase/ files
npx supabase orgs list
npx supabase projects create family-night --org-id <ORG_ID> --region <REGION> --db-password "$DB_PASSWORD"
npx supabase link --project-ref <REF>
npx supabase db push                    # applies supabase/migrations/ in order
npx supabase db query "insert into host_config (id, pass_hash) values (1, extensions.crypt('$HOST_PASS', extensions.gen_salt('bf'))) on conflict (id) do update set pass_hash = excluded.pass_hash;" --remote
npx supabase projects api-keys          # copy the publishable key
```

Generate `DB_PASSWORD` yourself, and tell the user to save it in a password manager. Without the CLI, follow "Setup" in the README (SQL editor in the dashboard).

## 2. Configure

In `public/assets/js/config.js` set `SUPABASE_URL` (`https://<REF>.supabase.co`), `SUPABASE_ANON_KEY` (the publishable key) and `HOSTS`.

## 3. Content

```bash
node scripts/sync-content.mjs --dry     # expect: no errors
node scripts/load-pictures.mjs          # only when picture guess is empty
node scripts/sync-content.mjs           # expect: "Uploaded: N questions"
```

Offer to personalise `content/GAMES.md` (the Family round especially) and the example names in `public/assets/js/host/teams.js`. The format rules are at the top of `GAMES.md`. Check any new trivia against a reliable source.

## 4. Put it online

```bash
npx wrangler deploy                     # prints the site address
```

This deploys `public/` directly. Change `name` in `wrangler.jsonc` if the name is taken.

## 5. Verify, then report

1. `node scripts/simulate.mjs 3` should end with a podium and `ended test game` (takes a few minutes).
2. Open `<site>/host.html` and have the user sign in.
3. Have them create a game and join from a real phone.

Report the site address, what you verified, and what you could not. Do not say it works if you only deployed it.

## Code map

| Path | What |
|---|---|
| `public/` | The whole app. Plain ES modules, no build step |
| `public/assets/js/client.js` | Connects to the backend. `api.js` and `live.js` use it |
| `demo/` | Browser demo. `engine.js` is the game rules in JavaScript; if you change the SQL rules, change it too. Built by `scripts/build-demo.mjs` |
| `supabase/migrations/` | Tables, row level security and the game logic (SQL functions). Add new files, do not edit old ones |
| `content/GAMES.md` | Schedule, questions, picture answers |
| `scripts/` | Upload content and photos, simulate a game |
| `docs/local-architecture.md` | Design for running without cloud services (not built yet) |
