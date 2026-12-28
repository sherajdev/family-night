import { fwd } from './link.js';
// Small shared UI effects: confetti, count-up numbers, answer shapes, QR.
const COLORS = ['#ffc53d', '#3ddc97', '#4dabf7', '#ff5d5d', '#fffaf0', '#3d7bff'];

export function confetti(duration = 4000, amount = 180) {
  fwd('confetti', duration, amount);
  const c = document.createElement('canvas');
  c.className = 'confetti';
  document.body.appendChild(c);
  const g = c.getContext('2d');
  const dpr = Math.min(devicePixelRatio || 1, 2);
  c.width = innerWidth * dpr;
  c.height = innerHeight * dpr;
  g.scale(dpr, dpr);
  const parts = Array.from({ length: amount }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * innerWidth * 0.4,
    y: innerHeight * 0.35,
    vx: (Math.random() - 0.5) * 14,
    vy: -Math.random() * 14 - 4,
    r: 4 + Math.random() * 6,
    a: Math.random() * Math.PI,
    va: (Math.random() - 0.5) * 0.3,
    col: COLORS[(Math.random() * COLORS.length) | 0],
    round: Math.random() < 0.35,
  }));
  const start = performance.now();
  function step(t) {
    const el = t - start;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.vy += 0.35;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.a += p.va;
      g.save();
      g.globalAlpha = Math.max(0, 1 - el / duration);
      g.translate(p.x, p.y);
      g.rotate(p.a);
      g.fillStyle = p.col;
      if (p.round) { g.beginPath(); g.arc(0, 0, p.r / 2, 0, Math.PI * 2); g.fill(); }
      else g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
      g.restore();
    }
    if (el < duration) requestAnimationFrame(step);
    else c.remove();
  }
  requestAnimationFrame(step);
}

export function countUp(el, from, to, ms = 900) {
  const start = performance.now();
  function f(t) {
    const k = Math.min(1, (t - start) / ms);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e).toLocaleString();
    if (k < 1) requestAnimationFrame(f);
  }
  requestAnimationFrame(f);
}

// Answer tiles always pair a colour with a shape, so colour-blind players and small kids can tell them apart.
export const SHAPES = [
  { name: 'triangle', cls: 'a0', svg: '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,10 92,88 8,88"/></svg>' },
  { name: 'diamond', cls: 'a1', svg: '<svg viewBox="0 0 100 100" aria-hidden="true"><polygon points="50,6 94,50 50,94 6,50"/></svg>' },
  { name: 'circle', cls: 'a2', svg: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42"/></svg>' },
  { name: 'square', cls: 'a3', svg: '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="12" y="12" width="76" height="76" rx="8"/></svg>' },
];

let qrLoaded = null;
function loadQr() {
  if (!qrLoaded) {
    qrLoaded = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
      s.onload = () => res(window.qrcode);
      s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  return qrLoaded;
}
export async function qrSvg(text) {
  try {
    const qrcode = await loadQr();
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch (e) {
    return '';
  }
}

export function toast(msg, ms = 2600) {
  let t = document.querySelector('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), ms);
}

// Resize an uploaded photo in the browser before saving (keeps the database small).
export function resizeImage(file, max = 1400, quality = 0.82) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      res(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}
