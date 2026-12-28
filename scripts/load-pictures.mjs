// Uploads the sample photos in content/pictures/ to picture guess. Files are matched by number to the
// "## Picture guess" lines in content/GAMES.md (1-who.jpg is line 1).
// Usage: HOST_PASS=... node scripts/load-pictures.mjs
// Only runs when picture guess is empty, so it never overwrites your own photos.
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const config = readFileSync(new URL('public/assets/js/config.js', root), 'utf8');
const SUPABASE_URL = config.match(/SUPABASE_URL = '([^']+)'/)[1];
const KEY = process.env.SUPABASE_ANON_KEY || config.match(/SUPABASE_ANON_KEY =\s*'([^']+)'/)[1];
const p = process.env.HOST_PASS;
if (!p) { console.error('Set HOST_PASS'); process.exit(1); }

async function rpc(fn, args) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, ...(KEY.startsWith('eyJ') && { Authorization: `Bearer ${KEY}` }), 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn}: ${t}`);
  return t ? JSON.parse(t) : null;
}

const sync = fileURLToPath(new URL('scripts/sync-content.mjs', root));
const { pictures } = JSON.parse(execFileSync(process.execPath, [sync, '--json'], { encoding: 'utf8' }));
if ((await rpc('host_list_pictures', { p })).length) {
  console.error('Picture guess already has photos. Remove them in the app first (Picture guess → Manage photos).');
  process.exit(1);
}
const dir = new URL('content/pictures/', root);
const files = readdirSync(dir).filter((f) => /^\d+.*\.jpe?g$/i.test(f)).sort((a, b) => parseInt(a) - parseInt(b));
for (const f of files) {
  const n = parseInt(f);
  const line = pictures[n - 1];
  if (!line) { console.log(`Skipped ${f}: no line ${n} in GAMES.md`); continue; }
  const image_id = await rpc('host_save_image', { p, data: 'data:image/jpeg;base64,' + readFileSync(new URL(f, dir)).toString('base64') });
  await rpc('host_upsert_picture', { p, pic: { ...line, image_id, sort: n } });
  console.log(`Added ${f}: ${line.kind} (${line.answer})`);
}
