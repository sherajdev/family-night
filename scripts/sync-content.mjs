// Reads content/GAMES.md and uploads it to the live Supabase backend.
//   HOST_PASS=... node scripts/sync-content.mjs           parse, show a summary, upload
//   HOST_PASS=... node scripts/sync-content.mjs --dry     parse and show only
//   node scripts/sync-content.mjs --json                  print the parsed JSON
// Replaces ALL quiz questions and ends any open game (create a new one after syncing).
import { readFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const md = readFileSync(new URL('content/GAMES.md', root), 'utf8');
const config = readFileSync(new URL('public/assets/js/config.js', root), 'utf8');
const SUPABASE_URL = config.match(/SUPABASE_URL = '([^']+)'/)[1];
const KEY = process.env.SUPABASE_ANON_KEY || config.match(/SUPABASE_ANON_KEY =\s*'([^']+)'/)[1];
const THEME_KEYS = ['general', 'kids-movies', 'tamil-hindi', 'islamic', 'family'];

export function parse(text) {
  const out = { schedule: [], questions: [], pictures: [], whoami: [], themes: {} };
  const errors = [];
  let section = '';
  let round = '';
  let q = null;
  const lines = text.split(/\r?\n/);
  const finish = () => {
    if (!q) return;
    const right = q.opts.filter((o) => o.right).length;
    if (q.opts.length < 2 || q.opts.length > 4) errors.push(`"${q.text}": needs 2 to 4 answers (has ${q.opts.length})`);
    if (right !== 1) errors.push(`"${q.text}": needs exactly one [x] answer (has ${right})`);
    out.questions.push({
      category: q.category, text: q.text, choices: q.opts.map((o) => o.text), correct: q.opts.findIndex((o) => o.right),
      time_limit: q.time_limit, points: q.points, enabled: q.enabled, sort: q.sort,
    });
    q = null;
  };
  lines.forEach((raw, n) => {
    const line = raw.replace(/\s+$/, '');
    let m;
    if ((m = line.match(/^##\s+(.+)$/)) && !line.startsWith('###')) { finish(); section = m[1].trim().toLowerCase(); round = ''; return; }
    if (section === 'schedule') {
      if ((m = line.match(/^\d+\.\s+(.+)$/))) out.schedule.push(m[1].trim());
      return;
    }
    if (section === 'quiz') {
      if ((m = line.match(/^###\s+Round:\s*(.+)$/i))) { finish(); round = m[1].trim(); return; }
      if (round && !q && (m = line.match(/^theme:\s*([a-z-]+)\s*$/i))) {
        const th = m[1].toLowerCase();
        if (!THEME_KEYS.includes(th)) errors.push(`line ${n + 1}: theme "${th}" is not one of ${THEME_KEYS.join(', ')}`);
        out.themes[round] = th;
        return;
      }
      if ((m = line.match(/^\d+\.\s+(.+)$/))) {
        finish();
        if (!round) errors.push(`line ${n + 1}: question before any "### Round:" heading`);
        let t = m[1].trim();
        const off = /^\(off\)\s*/i.test(t);
        t = t.replace(/^\(off\)\s*/i, '');
        q = { category: round, text: t, opts: [], time_limit: 20, points: 1000, enabled: !off, sort: out.questions.filter((x) => x.category === round).length + 1 };
        return;
      }
      if (q && (m = line.match(/^\s+-\s+\[( |x|X)\]\s+(.+)$/))) { q.opts.push({ right: m[1].toLowerCase() === 'x', text: m[2].trim() }); return; }
      if (q && (m = line.match(/^\s+-\s+timer:\s*(\d+)\s*s?\s*[·|,]\s*points:\s*(\d+)/i))) {
        q.time_limit = +m[1];
        q.points = +m[2];
        if (![10, 15, 20, 30, 45, 60].includes(q.time_limit)) errors.push(`"${q.text}": timer ${q.time_limit}s is not one of 10/15/20/30/45/60`);
        return;
      }
      return;
    }
    if (section === 'picture guess') {
      if ((m = line.match(/^\d+\.\s+Custom\s*:\s*(.+?)\s+[—–-]\s+(.*)$/i))) {
        out.pictures.push({ kind: 'Custom', question: m[1].trim(), answer: m[2].trim() });
      } else if ((m = line.match(/^\d+\.\s+(Who|What|Where|When)\s+[—–-]\s+(.*)$/i))) {
        const kind = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
        out.pictures.push({ kind, answer: m[2].trim() });
      } else if (/^\d+\.\s+/.test(line)) errors.push(`picture guess line not understood: "${line}"`);
      return;
    }
  });
  finish();
  if (!out.questions.some((x) => x.enabled)) errors.push('no quiz questions are switched on');
  return { data: out, errors };
}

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

const { data, errors } = parse(md);
if (process.argv.includes('--json')) { console.log(JSON.stringify(data, null, 2)); process.exit(errors.length ? 1 : 0); }
const rounds = [...new Set(data.questions.map((q) => q.category))];
console.log(`Schedule: ${data.schedule.length} items`);
rounds.forEach((r) => {
  const qs = data.questions.filter((q) => q.category === r);
  console.log(`Quiz round ${r}: ${qs.filter((q) => q.enabled).length} on, ${qs.filter((q) => !q.enabled).length} off · theme ${data.themes[r] || 'auto'}`);
});
console.log(`Picture guess slots: ${data.pictures.length}`);
if (errors.length) { console.error('\nFix these first:\n- ' + errors.join('\n- ')); process.exit(1); }
if (process.argv.includes('--dry')) { console.log('\nDry run: nothing uploaded.'); process.exit(0); }
if (!process.env.HOST_PASS) { console.error('\nSet HOST_PASS to upload.'); process.exit(1); }
const res = await rpc('host_sync_content', { p: process.env.HOST_PASS, data });
console.log(`\nUploaded: ${res.questions} questions, ${res.pictures_updated} picture answers updated. Any open game was ended; create a new one on the host screen.`);
