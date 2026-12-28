# Design: run Family Night entirely on one computer

**Status: design only. Not built yet.**

## Goal

`node server/index.mjs`, then phones on the home Wi-Fi join by QR code. No Supabase, no Cloudflare, no accounts, no internet on the night.

## Shape

```
 Phone ─┐
 Phone ─┼── home Wi-Fi ──►  Laptop: one Node process
 Phone ─┘                    ├─ serves public/
                             ├─ POST /rest/v1/rpc/<name>   game logic
                             ├─ GET  /api/events (SSE)     live updates
 TV ◄── HDMI / cast tab ──   └─ data/family-night.db (SQLite)
```

- **Node 22.5 or newer**, using the built-in `node:http` and `node:sqlite`, so there is nothing to `npm install`.
- **Server-Sent Events** push updates; browsers reconnect by themselves. Phones already send with normal requests, so WebSockets are not needed.
- Binds to the local network only. The terminal prints the address and a QR code for it.

## What the app needs from a backend

| Today (Supabase) | Local equivalent |
|---|---|
| About 30 SQL functions called through `rpc()` | Same names, arguments and results, written in JavaScript |
| Read `games` by id or PIN, `teams` by game | `GET /api/games`, `GET /api/teams` |
| Realtime on `games` and `teams` | SSE events `game` and `teams`, sent after each change |
| Broadcast channel for "lock" and reactions | `POST /api/live`, relayed over SSE, never stored |
| Row level security | The server never sends a table directly; each route picks the safe columns |

Keeping the `/rest/v1/rpc/<name>` path means `scripts/` work unchanged.

## One seam in the browser code

Every backend call goes through `public/assets/js/client.js`. The browser demo already swaps that file for its own (`demo/client.js`), and the local version should do the same with `fetch` and `EventSource`. The local server can serve its own `client.js`, so nothing needs editing.

## A head start

`demo/engine.js` already has the game rules in plain JavaScript, tested in the demo. Start `rpc.mjs` from it, then add what the demo leaves out: the passcode check, saving to SQLite, and never sending the correct answer before reveal.

## Server layout

```
server/
  index.mjs     http server, static files, routing
  db.mjs        SQLite tables (mirror of the migrations)
  rpc.mjs       game functions: create, join, next, reveal, submit, score
  events.mjs    SSE clients per game
data/           database and photos (ignored by git)
```

## Rules that must carry over

- The correct answer is not in the public question until reveal.
- Time and scoring are decided by the server: `points × (1 − elapsed / limit / 2)`; points are applied at reveal.
- Players act only with the secret token from `join_game`.
- Host functions need the passcode, stored as a salted `scrypt` hash. It is set on first run.
- One answer per team per question (a unique index).

## Offline libraries

The page loads Supabase JS, the QR generator and fonts from the internet. For true offline use, copy the QR generator and fonts into `public/vendor/`. Supabase JS is not loaded in local mode. The YouTube option for the highlights video still needs internet; a video file does not.

## Security

Plain HTTP on your own Wi-Fi: anyone on that network could see the traffic, including the host passcode. Fine at home; do not use it on public Wi-Fi or forward the port to the internet.

## Likely problems

| Problem | Answer |
|---|---|
| Phones cannot reach the laptop | Allow the port in the firewall; avoid guest networks that isolate devices |
| Laptop sleeps | Keep it plugged in and turn off sleep |
| No "screen stays on" on phones | Browsers only allow Wake Lock over HTTPS; set phones to a longer screen timeout |

## Build order

1. Server with static files, SQLite and the player functions, based on `demo/engine.js`.
2. Host functions and SSE.
3. Point `scripts/simulate.mjs` at both backends and compare scores. This is the acceptance test.
4. Vendor the libraries, then update the README.

## Available today, with Docker

`npx supabase start` runs the Supabase stack on your computer using these migrations. It is heavier (several containers) and you would set `config.js` to `http://<laptop-ip>:54321`. Setup and a simulated game work this way on the computer itself; joining from phones over Wi-Fi has not been tested.
