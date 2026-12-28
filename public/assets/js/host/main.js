import { voiceIsOn, setVoice } from './announcer.js';
import { applyTheme } from '../themes.js';
import { icon } from '../icons.js';
// Host console: passcode login, screen router, top bar, keyboard shortcuts.
import { rpc, syncClock, esc } from '../api.js';
import { unlock, isMuted, setMuted, stopMusic } from '../audio.js';
import { toast } from '../fx.js';
import { HOSTS } from '../config.js';
import { link } from '../link.js';
import { startMirror } from './mirror.js';
import { clearSecret } from './secret.js';

export const host = {
  pass: localStorage.getItem('fn_host_pass') || '',
  stage: document.getElementById('stage'),
  cleanup: null, // set by each screen; called when leaving it
  onKey: null, // set by each screen for Space/arrow keys
};

const screens = {
  home: () => import('./home.js'),
  schedule: () => import('./schedule.js'),
  teams: () => import('./teams.js'),
  quiz: () => import('./quiz.js'),
  picture: () => import('./picture.js'),
  questions: () => import('./editor.js'),
  flashback: () => import('./flashback.js'),
};

export async function go(name) {
  if (!screens[name]) name = 'home';
  if (host.cleanup) { try { host.cleanup(); } catch (e) { console.error(e); } }
  host.cleanup = null;
  host.onKey = null;
  stopMusic();
  host.stage.className = 'stage';
  host.stage.dataset.private = '';
  clearSecret();
  document.body.dataset.screen = name;
  applyTheme('general', true);
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.go === name));
  if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  const mod = await screens[name]();
  try {
    await mod.show(host);
  } catch (e) {
    console.error(e);
    if (/passcode/i.test(e.message)) return logout();
    host.stage.innerHTML = `<div class="card login"><h2>Something went wrong</h2><p>${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reload</button></div>`;
  }
}

function logout() {
  localStorage.removeItem('fn_host_pass');
  host.pass = '';
  showLogin('Please enter the passcode again.');
}

function showLogin(msg = '') {
  document.getElementById('topbar').classList.add('hidden');
  host.stage.innerHTML = `
    <form class="card login slide-up" id="loginForm">
      <div class="eyebrow">Family Night</div>
      <h2>Host login</h2>
      <p style="color:var(--peach)">For ${esc(HOSTS)}</p>
      <div class="field"><input type="password" id="pass" placeholder="Host passcode" autocomplete="current-password" /></div>
      <div class="err" style="color:#ffb3a1;font-weight:800;min-height:1.4em">${esc(msg)}</div>
      <button class="btn" type="submit">Enter</button>
    </form>`;
  const f = document.getElementById('loginForm');
  document.getElementById('pass').focus();
  f.onsubmit = async (e) => {
    e.preventDefault();
    unlock();
    const p = document.getElementById('pass').value.trim();
    const ok = await rpc('host_login', { p }).catch(() => false);
    if (!ok) { f.querySelector('.err').textContent = 'That passcode did not work.'; return; }
    host.pass = p;
    localStorage.setItem('fn_host_pass', p);
    start();
  };
}

let mirrorOn = false;
function start() {
  document.getElementById('topbar').classList.remove('hidden');
  if (!mirrorOn) { mirrorOn = true; startMirror(host); }
  go((location.hash || '#home').slice(1));
}

// Top bar
document.getElementById('nav').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-go]');
  if (b) { unlock(); go(b.dataset.go); }
});
const muteBtn = document.getElementById('mute');
const paintMute = () => (muteBtn.innerHTML = icon(isMuted() ? 'speakerOff' : 'speaker', 'btn-ic'));
paintMute();
muteBtn.onclick = () => { unlock(); setMuted(!isMuted()); paintMute(); };
const voiceBtn = document.getElementById('voice');
const paintVoice = () => { voiceBtn.classList.toggle('off', !voiceIsOn()); voiceBtn.title = voiceIsOn() ? 'Host voice on (V)' : 'Host voice off (V)'; };
paintVoice();
const toggleVoice = () => { setVoice(!voiceIsOn()); paintVoice(); toast(voiceIsOn() ? 'Host voice on' : 'Host voice off'); };
voiceBtn.onclick = toggleVoice;
const fs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}));
document.getElementById('fs').onclick = fs;

// Hide the cursor and top bar when the mouse is still (clean projector view).
let idleT;
const wake = () => { document.body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => document.body.classList.add('idle'), 3000); };
['mousemove', 'mousedown', 'keydown', 'touchstart'].forEach((ev) => addEventListener(ev, wake, { passive: true }));
wake();

addEventListener('keydown', (e) => {
  if (e.target.matches('input, textarea, select, [contenteditable]')) return;
  unlock();
  if (e.key === 'f' || e.key === 'F') return fs();
  if (e.key === 'm' || e.key === 'M') { setMuted(!isMuted()); paintMute(); return; }
  if (e.key === 'v' || e.key === 'V') return toggleVoice();
  if (host.onKey && host.onKey(e)) e.preventDefault();
});

// Boot
(async () => {
  if (link.role === 'audience') { const m = await import('./audience.js'); m.start(host); return; }
  await syncClock();
  if (host.pass && (await rpc('host_login', { p: host.pass }).catch(() => false))) start();
  else showLogin();
})();

export { toast };
