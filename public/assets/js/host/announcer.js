import { fwd, link } from '../link.js';
// The host's voice: a speech bubble on screen, read aloud with the browser's own voice
// (Web Speech API) when the voice is switched on. Lines are picked at random so they don't repeat.
import { isMuted } from '../audio.js';
import { esc } from '../api.js';

let voiceOn = localStorage.getItem('fn_voice') !== '0';
let voice = null;
let hideT = 0;

function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  voice = vs.find((v) => /en-(GB|SG|AU)/i.test(v.lang) && /female|samantha|serena|karen|moira|google uk/i.test(v.name))
    || vs.find((v) => /^en/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }

export const voiceIsOn = () => voiceOn;
export function setVoice(on) { voiceOn = on; localStorage.setItem('fn_voice', on ? '1' : '0'); if (!on && 'speechSynthesis' in window) speechSynthesis.cancel(); }

const last = {};
export function pick(key, lines) {
  let i = Math.floor(Math.random() * lines.length);
  if (lines.length > 1 && i === last[key]) i = (i + 1) % lines.length;
  last[key] = i;
  return lines[i];
}

// say(text, { speak, ms }): show the bubble; speak it unless speak === false.
export function say(text, opts = {}) {
  // Two-screen mode: the TV tab shows the bubble and speaks; the host tab only shows the bubble.
  const remote = fwd('say', text, { ...opts, speak: opts.speak !== false && voiceOn });
  let el = document.getElementById('mc');
  if (!el) {
    el = document.createElement('div');
    el.id = 'mc';
    el.className = 'mc';
    document.body.appendChild(el);
  }
  el.innerHTML = `<span class="mc-mic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></span><span class="mc-text">${esc(text)}</span>`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(hideT);
  hideT = setTimeout(() => el.classList.remove('show'), opts.ms || Math.max(2600, text.length * 70));
  if (!remote && opts.speak !== false && (voiceOn || link.role === 'audience') && !isMuted() && 'speechSynthesis' in window) {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[^\p{L}\p{N}\s.,!?'&:-]/gu, ''));
    if (voice) u.voice = voice;
    u.rate = 1.05; u.pitch = 1.1; u.volume = 1;
    speechSynthesis.speak(u);
  }
}

export function hush() {
  fwd('hush');
  clearTimeout(hideT);
  const el = document.getElementById('mc');
  if (el) el.classList.remove('show');
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}
