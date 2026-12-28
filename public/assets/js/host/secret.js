// Host-only answer panel: sits outside the stage, so it is never mirrored to the TV tab.
// Blurred until the host clicks it (in case someone peeks), and blurs again after a few seconds.
import { esc } from '../api.js';

let el = null;
let t = null;
function ensure() {
  if (el) return el;
  el = document.createElement('aside');
  el.id = 'hostSecret';
  el.className = 'host-secret';
  el.setAttribute('data-host', '');
  el.addEventListener('click', () => {
    el.classList.toggle('peek');
    clearTimeout(t);
    if (el.classList.contains('peek')) t = setTimeout(() => el.classList.remove('peek'), 6000);
  });
  document.body.appendChild(el);
  return el;
}

// label: short heading; html: the secret (already escaped by the caller); note: optional public-safe line
export function setSecret(label, html, note = '') {
  const e = ensure();
  e.classList.remove('peek');
  e.innerHTML = `<small>${esc(label)} <span class="hs-tip">click to show</span></small><div class="hs-body">${html}</div>${note ? `<div class="hs-note">${esc(note)}</div>` : ''}`;
  e.hidden = false;
}
export function clearSecret() {
  if (el) { el.hidden = true; el.innerHTML = ''; el.classList.remove('peek'); }
}
