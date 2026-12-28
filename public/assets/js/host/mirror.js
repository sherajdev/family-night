// Host side of two-screen mode: mirrors the public part of the stage to the TV tab.
// Buttons, inputs and anything marked [data-host] are stripped before sending, and setup screens
// (stage.scroll or data-private) are never sent: the TV shows a "starting soon" title instead.
import { link } from '../link.js';
import { handoff } from '../audio.js';

const STRIP = 'button.btn, .controls, .hint, input, select, textarea, form, label.btn, [data-host], .team-award';
const imgKey = (src) => 'fnimg:' + src.length + ':' + src.slice(-24).replace(/[^a-zA-Z0-9]/g, '');
let sentImgs = new Set();

export function startMirror(host) {
  const stage = host.stage;
  let pend = null;
  const isPrivate = () => stage.classList.contains('scroll') || stage.dataset.private === '1' || document.getElementById('topbar').classList.contains('hidden');
  const sendStage = () => {
    pend = null;
    if (!link.on) return;
    if (isPrivate()) { link.send({ t: 'stage', private: true, screen: document.body.dataset.screen || '' }); return; }
    const c = stage.cloneNode(true);
    c.querySelectorAll(STRIP).forEach((n) => n.remove());
    c.querySelectorAll('img[src^="data:"]').forEach((im) => {
      const src = im.getAttribute('src');
      const k = imgKey(src);
      if (!sentImgs.has(k)) { link.send({ t: 'img', k, src }); sentImgs.add(k); }
      im.setAttribute('src', k);
    });
    link.send({ t: 'stage', cls: stage.className, html: c.innerHTML });
  };
  const sendBody = () => {
    if (!link.on) return;
    const b = document.body;
    link.send({ t: 'body', theme: b.dataset.theme || 'general', screen: b.dataset.screen || '', hurry: b.classList.contains('hurry') });
  };
  const schedule = () => { if (!pend) pend = setTimeout(sendStage, 40); };
  new MutationObserver(schedule).observe(stage, { subtree: true, childList: true, attributes: true, characterData: true });
  new MutationObserver(sendBody).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme', 'data-screen'] });
  link.onConnect = () => { sentImgs = new Set(); handoff(); sendBody(); sendStage(); paint(); };
  // Top bar button state
  const btn = document.getElementById('tvBtn');
  const paint = () => { if (btn) { btn.classList.toggle('on', link.on); btn.title = link.on ? 'TV screen connected: sound plays on the TV' : 'Open the TV screen (cast this tab)'; } document.body.classList.toggle('two-screen', link.on); };
  setInterval(paint, 1000);
  if (btn) btn.onclick = () => window.open('host.html?screen=1', 'fn-tv', 'popup=yes,width=1280,height=720');
}
