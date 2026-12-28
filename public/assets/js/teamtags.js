// Members' initials next to a team name (host screens only). The quiz teams type their own name on
// their phones, so we match it to a Team builder team by name, ignoring "Team", case and punctuation.
import { esc } from './api.js';

const norm = (s) => String(s || '').toLowerCase().replace(/^\s*team\s+/, '').replace(/[^a-z0-9]+/g, '');
let cache = { raw: null, map: new Map() };

function map() {
  const raw = localStorage.getItem('fn_teams_v1') || '';
  if (raw === cache.raw) return cache.map;
  const m = new Map();
  try {
    const st = JSON.parse(raw || 'null') || { people: [], teams: [] };
    const byId = Object.fromEntries((st.people || []).map((p) => [p.id, p]));
    for (const t of st.teams || []) {
      const ini = (t.members || []).map((id) => (byId[id]?.name || '').trim()[0]).filter(Boolean).map((c) => c.toUpperCase());
      if (ini.length && norm(t.name)) m.set(norm(t.name), ini.join(' · '));
    }
  } catch (e) { /* ignore a broken save */ }
  cache = { raw, map: m };
  return m;
}

export const initials = (name) => map().get(norm(name)) || '';
export const iniTag = (name, cls = '') => { const i = initials(name); return i ? `<small class="ini ${cls}">${esc(i)}</small>` : ''; };
