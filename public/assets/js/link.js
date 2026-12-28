// Two-screen mode: the host tab (controls, answers) and a TV tab (?screen) that only mirrors the public view.
// They talk over a BroadcastChannel, so both must be open in the same browser on the same laptop.
const ch = 'BroadcastChannel' in window ? new BroadcastChannel('fn-screen') : null;
const params = new URLSearchParams(location.search);

export const link = {
  role: params.has('screen') ? 'audience' : 'host',
  lastSeen: 0,
  onConnect: null,
  // The host forwards sound and the public view only while a started TV tab keeps saying hello.
  get on() { return this.role === 'host' && Date.now() - this.lastSeen < 5000; },
  send(msg) { if (ch) ch.postMessage(msg); },
  listen(fn) { if (ch) ch.addEventListener('message', (e) => fn(e.data || {})); },
};

if (ch && link.role === 'host') {
  ch.addEventListener('message', (e) => {
    const m = e.data || {};
    if (m.t !== 'hello' && m.t !== 'beat') return;
    const was = link.on;
    link.lastSeen = Date.now();
    if ((!was || m.t === 'hello') && link.onConnect) link.onConnect();
  });
}

// Host side: send a call to the TV tab instead of running it here. Returns true when it was forwarded.
export function fwd(t, ...a) {
  if (!link.on) return false;
  link.send({ t, a });
  return true;
}
