// Demo stand-in for public/assets/js/client.js: same calls as the Supabase client, answered by the
// game engine in the surrounding demo page. Nothing goes to a server.
const engine = window.parent !== window && window.parent.familyNightDemo;
if (!engine) location.replace('./'); // opened outside the demo page

const copy = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
const chans = new Set();
addEventListener('pagehide', () => chans.forEach((c) => engine && engine.leave(c)));

class Query {
  constructor(table) { this.table = table; this.filters = []; this.one = false; }
  select() { return this; }
  eq(k, v) { this.filters.push([k, v]); return this; }
  order(k) { this.sort = k; return this; }
  maybeSingle() { this.one = true; return this; }
  then(ok, fail) {
    const rows = copy(engine.read(this.table)).filter((r) => this.filters.every(([k, v]) => r[k] === v));
    if (this.sort) rows.sort((a, b) => (a[this.sort] < b[this.sort] ? -1 : 1));
    return Promise.resolve({ data: this.one ? rows[0] || null : rows, error: null }).then(ok, fail);
  }
}

class Channel {
  constructor(name) { this.name = name; this.subs = []; }
  on(type, opts, fn) { this.subs.push({ type, opts, fn }); return this; }
  subscribe(cb) { chans.add(this); engine.join(this); if (cb) setTimeout(() => cb('SUBSCRIBED'), 0); return this; }
  send({ event, payload }) { engine.broadcast(this.name, event, copy(payload), this); return Promise.resolve('ok'); }
}

export const sb = {
  async rpc(fn, args = {}) {
    try { return { data: copy(engine.call(fn, copy(args))), error: null }; } catch (e) { return { data: null, error: { message: e.message } }; }
  },
  from: (table) => new Query(table),
  channel: (name) => new Channel(name),
  removeChannel(c) { chans.delete(c); engine.leave(c); },
};
