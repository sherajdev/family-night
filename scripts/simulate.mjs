// Plays a full game against the live Supabase backend with simulated phones.
// Usage: HOST_PASS=xxxx node scripts/simulate.mjs [teams=8] [--fast]
// It creates a game (closing any active one), so don't run it during the party.
const config = (await import('node:fs')).readFileSync(new globalThis.URL('../public/assets/js/config.js', import.meta.url), 'utf8');
const URL = config.match(/SUPABASE_URL = '([^']+)'/)[1];
const KEY = process.env.SUPABASE_ANON_KEY || config.match(/SUPABASE_ANON_KEY =\s*'([^']+)'/)[1];
const P = process.env.HOST_PASS;
const N = +(process.argv[2] || 8);
if (!P) throw new Error('Set HOST_PASS');
async function rpc(fn, args = {}) {
  const r = await fetch(`${URL}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, ...(KEY.startsWith('eyJ') && { Authorization: `Bearer ${KEY}` }), 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const t = await r.text();
  if (!r.ok) throw new Error(`${fn}: ${t}`);
  return t ? JSON.parse(t) : null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const g0 = await rpc('host_create_game', { p: P, categories: ['Kids Movies', '2026 Highlights', 'Family'] });
console.log('game', g0.pin, 'questions', g0.q_total);
const names = ['Kopi & Kaya', 'Nasi Goreng', 'Roti Prata', 'Teh Tarik', 'Durian Dynamite', 'Satay Stars', 'Ice Milo', 'Ondeh Ondeh', 'Kueh Lapis', 'Milo'];
const teams = [];
for (let i = 0; i < N; i++) teams.push(await rpc('join_game', { pin: g0.pin, team_name: 'Team ' + names[i % 10] + (i >= 10 ? i : ''), emoji: '🦁' }));
try { await rpc('join_game', { pin: g0.pin, team_name: 'team kopi & kaya', emoji: '🦁' }); console.log('FAIL duplicate allowed'); } catch { console.log('ok duplicate name rejected'); }
try { await rpc('join_game', { pin: '000000', team_name: 'x', emoji: '🦁' }); console.log('FAIL bad pin'); } catch { console.log('ok bad pin rejected'); }
try { await rpc('host_next', { p: 'wrong', gid: g0.id }); console.log('FAIL wrong pass'); } catch { console.log('ok wrong passcode rejected'); }
const expected = Object.fromEntries(teams.map((t) => [t.team_id, 0]));
for (let q = 0; q < g0.q_total; q++) {
  let g = await rpc('host_next', { p: P, gid: g0.id });
  const wait = new Date(g.q_starts_at) - new Date(await rpc('server_now'));
  const early = await rpc('submit_answer', { tok: teams[0].token, qi: q, pick: 0 });
  if (early.ok) console.log('FAIL early answer accepted');
  await sleep(Math.max(0, wait) + 100);
  await Promise.all(teams.map(async (t, i) => {
    await sleep(Math.random() * 1500);
    const r = await rpc('submit_answer', { tok: t.token, qi: q, pick: i % (g.question.choices.length) });
    if (!r.ok) console.log('answer rejected', r);
  }));
  const dup = await rpc('submit_answer', { tok: teams[0].token, qi: q, pick: 1 });
  if (dup.ok) console.log('FAIL second answer accepted');
  g = await rpc('host_reveal', { p: P, gid: g0.id });
  const st = await Promise.all(teams.map((t) => rpc('my_status', { tok: t.token })));
  const right = st.filter((s) => s.last_correct).length;
  st.forEach((s) => { if (s.last_correct && (s.last_points < 500 || s.last_points > g.question.points)) console.log('FAIL points range', s.last_points); });
  console.log(`Q${q + 1} "${g.question.text.slice(0, 40)}" correct=${g.question.correct} counts=${JSON.stringify(g.question.counts)} answered=${g.answer_count} right=${right}`);
  await rpc('host_set_phase', { p: P, gid: g0.id, ph: 'leaderboard' });
}
const end = await rpc('host_next', { p: P, gid: g0.id });
console.log('final phase', end.phase);
const st = await Promise.all(teams.map((t) => rpc('my_status', { tok: t.token })));
st.sort((a, b) => a.rank - b.rank).forEach((s) => console.log(`#${s.rank} ${s.name} ${s.score}`));
await rpc('host_set_phase', { p: P, gid: g0.id, ph: 'ended' });
console.log('ended test game');
