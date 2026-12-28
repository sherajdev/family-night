// Live party signals over Supabase Realtime broadcast (no database writes):
// phones send "lock" when they answer and "react" when they tap an emoji; the host shows them.
// These are cosmetic only. Scoring and answer counts still come from the server.
import { sb } from './api.js';

const chans = {};
function chan(gameId) {
  if (!chans[gameId]) {
    const c = sb.channel('fn-live-' + gameId, { config: { broadcast: { self: false } } });
    chans[gameId] = { c, handlers: [], ready: null };
    chans[gameId].ready = new Promise((res) => {
      c.on('broadcast', { event: '*' }, (m) => chans[gameId].handlers.forEach((h) => h(m.event, m.payload || {})));
      c.subscribe((status) => { if (status === 'SUBSCRIBED') res(); });
      setTimeout(res, 4000);
    });
  }
  return chans[gameId];
}

export function listenLive(gameId, handler) {
  const ch = chan(gameId);
  ch.handlers.push(handler);
  return () => { ch.handlers = ch.handlers.filter((h) => h !== handler); };
}

export async function sendLive(gameId, event, payload) {
  try {
    const ch = chan(gameId);
    await ch.ready;
    await ch.c.send({ type: 'broadcast', event, payload });
  } catch (e) { /* cosmetic only */ }
}

export const REACTIONS = ['👏', '😂', '😮', '🔥', '❤️', '🤲'];
