// Supabase client, RPC helper, server clock sync and realtime watchers (with polling fallback).
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  realtime: { params: { eventsPerSecond: 20 } },
});

export async function rpc(fn, args = {}) {
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message || String(error));
  return data;
}

// ---- Server clock: all countdowns use server time so the TV and phones agree.
let offset = 0;
export async function syncClock() {
  let best = null;
  for (let i = 0; i < 4; i++) {
    const t0 = Date.now();
    try {
      const s = await rpc('server_now');
      const t1 = Date.now();
      const rtt = t1 - t0;
      const off = new Date(s).getTime() - (t0 + t1) / 2;
      if (!best || rtt < best.rtt) best = { rtt, off };
    } catch (e) { /* ignore one bad sample */ }
  }
  if (best) offset = best.off;
  return offset;
}
export const now = () => Date.now() + offset;
export const ts = (iso) => (iso ? new Date(iso).getTime() : 0);

// ---- Watch one game row. Realtime pushes changes; a 2s poll covers flaky Wi-Fi.
export function watchGame(gameId, onGame) {
  let stopped = false;
  let last = '';
  const emit = (g) => {
    if (!g) return;
    const key = `${g.updated_at}|${g.phase}|${g.q_index}|${g.answer_count}|${g.active}`;
    if (key === last) return;
    last = key;
    onGame(g);
  };
  const ch = sb
    .channel('game-' + gameId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'games', filter: `id=eq.${gameId}` },
      (p) => p.new && p.new.id && emit(p.new))
    .subscribe();
  const poll = async () => {
    if (stopped) return;
    const { data } = await sb.from('games').select('*').eq('id', gameId).maybeSingle();
    emit(data);
  };
  poll();
  const iv = setInterval(poll, 2000);
  return () => { stopped = true; clearInterval(iv); sb.removeChannel(ch); };
}

// ---- Watch the team list of a game (joins, scores).
export function watchTeams(gameId, onTeams) {
  let stopped = false;
  let last = '';
  const load = async () => {
    if (stopped) return;
    const { data } = await sb.from('teams').select('*').eq('game_id', gameId).order('joined_at');
    if (!data) return;
    const key = JSON.stringify(data.map((t) => [t.id, t.score, t.last_points, t.name]));
    if (key === last) return;
    last = key;
    onTeams(data);
  };
  const ch = sb
    .channel('teams-' + gameId)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'teams', filter: `game_id=eq.${gameId}` }, load)
    .subscribe();
  load();
  const iv = setInterval(load, 3000);
  return { stop: () => { stopped = true; clearInterval(iv); sb.removeChannel(ch); }, refresh: () => { last = ''; return load(); } };
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
