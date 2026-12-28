# Family Night 🌴

A party game you can run in your own living room. One laptop shows the game on the TV, and each team (say, one adult and one child) plays on one phone.

**[Play the demo in your browser](https://familynight.sheraj.org)**. No sign-up, nothing to install.

![Family Night in action: joining with a QR code, answering on a phone, the scoreboard, the podium and picture guess](docs/demo.gif)

## Let an AI agent build it for you

Give this to a coding agent that can run commands on your computer (Claude Code, Codex, Cursor or similar):

```text
Clone https://github.com/sherajdev/family-night, read PROMPT.md and do what the prompt in it says. Start by asking me the group A questions.
```

It asks about your family, your evening and the games you like, shows you a plan, then sets everything up and tests it with you. You can read or edit the [full prompt](PROMPT.md) first.

It can also build a version that runs only on your laptop, without Supabase or Cloudflare. That version is [designed](docs/local-architecture.md) but not included here yet.

Prefer to do it yourself? Read on.

## What it does

- **Quiz:** teams join with a PIN or QR code, answer against the clock, and faster right answers score more. Scoreboard after each question, podium at the end.
- **Picture guess:** a hidden photo is revealed step by step and teams shout the answer.
- **Team builder:** drag names into teams and show them on the big screen.
- **Schedule slide:** the plan for the evening.
- **Highlights video:** play a video from an earlier family night on the TV.

It comes with sample questions (2026 trivia, Singapore fun, and more), five sample photos and a made-up family, so you can try it before adding your own.

## What you need

### On the night

- A laptop with a recent Chrome or Edge browser
- A TV or projector the laptop can cast or plug into (HDMI, Chromecast, Android TV)
- One phone per team
- Wi-Fi with internet for the laptop and the phones

### Accounts and tools

| What | Why | Cost |
|---|---|---|
| [Supabase](https://supabase.com) account | Database and live updates between host and phones | Free tier is enough |
| [Cloudflare](https://cloudflare.com) account | Puts the site online so phones can open it | Free tier is enough |
| [GitHub](https://github.com) account | Holds your copy of the code and deploys it | Free |
| [Node.js](https://nodejs.org) 18 or newer | Uploads your questions and photos | Free |
| Your own domain | Optional. Without one you get a free `*.workers.dev` address | Paid |

Free tiers and dashboards change over time, so check each provider's current terms.

You should be comfortable copying commands into a terminal. There is no build step and nothing to install for the app itself.

## Setup (about 30 to 45 minutes)

### 1. Get your own copy

On GitHub, press **Fork** or **Use this template**, then clone your copy. Keep your copy **private** once you add family names or photos.

### 2. Create the database (Supabase)

1. Create a new project. Pick the region closest to you.
2. Open the **SQL Editor**. Run each file in `supabase/migrations/`, one at a time, **in number order** (`001` to `011`).
3. Set your host passcode. Run this with your own long passcode in place of `CHOOSE-A-PASSCODE`:

   ```sql
   insert into host_config (id, pass_hash)
   values (1, extensions.crypt('CHOOSE-A-PASSCODE', extensions.gen_salt('bf')))
   on conflict (id) do update set pass_hash = excluded.pass_hash;
   ```

4. Copy your **Project URL** and **publishable key** (`sb_publishable_...`) from **Project Settings → API Keys**.

### 3. Connect the app

Edit `public/assets/js/config.js`:

```js
export const SUPABASE_URL = 'https://YOUR-PROJECT-REF.supabase.co';
export const SUPABASE_ANON_KEY = 'YOUR-PUBLISHABLE-KEY';
export const HOSTS = 'Alex & Sam';   // your names
```

The publishable key is designed to be public: the database rules stop phones from reading answers or photos. **Never** put a secret or `service_role` key in this file, and never commit your host passcode.

### 4. Load the sample content

From the project folder (macOS or Linux):

```bash
HOST_PASS='your-passcode' node scripts/load-pictures.mjs   # five sample photos, run once
HOST_PASS='your-passcode' node scripts/sync-content.mjs    # schedule, questions, photo answers
```

On Windows PowerShell:

```powershell
$env:HOST_PASS='your-passcode'
node scripts/load-pictures.mjs
node scripts/sync-content.mjs
```

### 5. Put it online (Cloudflare)

1. Commit and push your `config.js` change.
2. Cloudflare dashboard → **Workers & Pages** → **Create** → import your GitHub repository.
3. Leave the build command empty and use `npx wrangler deploy` as the deploy command.
4. Optional: add your own domain under the Worker's **Settings → Domains & Routes**.

The Worker name comes from `name` in `wrangler.jsonc`; change it there if you like. Each push to your main branch redeploys.

### Just want to try it first?

```bash
python3 -m http.server -d public 8080
```

Open `http://<your-laptop-ip>:8080/host.html` (not `localhost`, or the QR code will not work on phones). Phones must be on the same Wi-Fi.

## Running the night

| Page | Who opens it |
|---|---|
| `/host.html` | The host, on the laptop (asks for the passcode) |
| `/play.html` | Each team's phone (the QR code opens it) |

1. Open `/host.html` on the laptop and sign in.
2. Press **TV screen**, drag that new tab to the TV (or cast just that tab) and click **Start**. You keep the controls; the TV shows only what players should see.
3. **Schedule** to welcome everyone, **Team builder** to sort teams.
4. **Quiz**: choose rounds and create a game. Teams scan the QR code and type their team name.
5. **Picture guess** between quiz rounds or at the end.

Keys on the host screen: `Space` or `→` next, `F` full screen, `M` mute, `V` host voice.

## Make it yours

Everything you read on screen lives in one file, `content/GAMES.md`: schedule, rounds, questions and picture answers. The rules are explained at the top of that file. After editing:

```bash
HOST_PASS='your-passcode' node scripts/sync-content.mjs --dry   # check only
HOST_PASS='your-passcode' node scripts/sync-content.mjs         # upload
```

Uploading replaces all quiz questions and **ends any open game**, so do it before the party.

- **Family round:** the two questions are placeholders. Replace them with your own. This is usually the favourite round.
- **Team builder:** change the example names in `public/assets/js/host/teams.js`, or type names on the night.
- **Photos:** Picture guess → **Manage photos**. You can blur or cover parts of a photo and reveal them one by one.
- **Highlights video:** open **Watch highlights** and pick a video file from your laptop. It is not uploaded anywhere. A YouTube link also works.
- **Look and music:** each round can take a `theme:` line (`general`, `kids-movies`, `tamil-hindi`, `islamic`, `family`).

Trivia goes out of date. The sample questions describe 2026, so check them before you play.

## The day before (checklist)

- [ ] Sign in to Supabase and check the project is not paused (free projects pause after a period of inactivity)
- [ ] Play a full test game with two phones on the Wi-Fi you will use
- [ ] Check the TV shows the picture and plays sound
- [ ] Charge the laptop and phones

## Privacy

- Photos you upload are stored in your own Supabase project and are only shown on the host and TV screens.
- After the party, use **Questions → Delete ALL photos**.
- Do not commit family names, birthdays or photos to a public repository. Git keeps old versions even after you delete a file.
- Anyone who knows your site address can open the host sign-in page, so use a long passcode.

## Troubleshooting

| Problem | Try |
|---|---|
| "Wrong host passcode" | Run the passcode SQL in step 2 again |
| Upload script fails | Check the URL and key in `config.js`, and that all migrations ran |
| Phones cannot join | Check the PIN is from the current game and the phone has internet |
| No sound on the TV | Click once on the TV tab; browsers block sound until you do |

## Testing (optional)

`HOST_PASS='your-passcode' node scripts/simulate.mjs 8` plays a game with 8 pretend phones. It ends any open game, so do not run it during the party.

## The browser demo

`node scripts/build-demo.mjs` builds the demo into `dist/demo`: the same app with a small game engine in the browser instead of Supabase, a pretend phone and three computer teams. It is only static files, so you can host it anywhere. Real phones cannot join it.

## How it is built

Plain HTML and JavaScript modules in `public/` (no build step), Supabase for data and live updates, and Web Audio for music made in the browser. Libraries load from jsDelivr and fonts from Google Fonts.

Sample photo sources are listed in [content/pictures/CREDITS.md](content/pictures/CREDITS.md).

## License

[MIT](LICENSE). The sample photos are public domain or CC0.
