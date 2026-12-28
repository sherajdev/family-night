import { icon } from './icons.js';

// Round themes. Each quiz round picks one via `theme:` in content/GAMES.md (synced into the
// question as q.theme); otherwise the category name decides, and anything else is "general".
export const THEMES = {
  general: { name: 'Family Night', music: 'question' },
  'kids-movies': { name: 'Kids Movies', music: 'q-kids' },
  'tamil-hindi': { name: 'Tamil & Hindi Movies', music: 'q-tamil' },
  islamic: { name: 'Islamic', music: 'q-islamic' },
  family: { name: 'Family', music: 'q-family' },
};

const BY_CATEGORY = [
  [/tamil|hindi|bollywood|kollywood/i, 'tamil-hindi'],
  [/islam|quran|prophet|deen/i, 'islamic'],
  [/movie|film|cartoon|disney/i, 'kids-movies'],
  [/family/i, 'family'],
];

export function themeFor(q) {
  if (q && q.theme && THEMES[q.theme]) return q.theme;
  const c = (q && q.category) || '';
  const hit = BY_CATEGORY.find(([re]) => re.test(c));
  return hit ? hit[1] : 'general';
}

// Sets body[data-theme] and (host only) the decorative background layer.
export function applyTheme(key, withLayer = false) {
  if (!THEMES[key]) key = 'general';
  if (document.body.dataset.theme === key) return key;
  document.body.dataset.theme = key;
  if (withLayer) {
    let el = document.getElementById('themeBg');
    if (!el) {
      el = document.createElement('div');
      el.id = 'themeBg';
      el.className = 'theme-bg';
      document.body.prepend(el);
    }
    el.innerHTML = LAYERS[key] || '';
  }
  return key;
}

// Original decorative motifs, drawn with CSS, SVG and emoji (no third-party art).
const LANTERN = `<svg viewBox="0 0 40 80"><path d="M20 0v10" stroke="currentColor" stroke-width="2"/><path d="M12 10h16l4 8H8z" fill="currentColor"/><path d="M8 18h24l-3 40H11z" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M14 22h12l-2 32h-8z" fill="currentColor" opacity=".35"/><path d="M11 58h18l-4 8H15z" fill="currentColor"/><circle cx="20" cy="38" r="4" fill="#fff6c8"/></svg>`;
const LAYERS = {
  general: '',
  'kids-movies': `<div class="film top"></div><div class="film bottom"></div>${['popcorn', 'star', 'reel', 'popcorn', 'star', 'sparkle'].map((e, i) => `<span class="m m${i}">${icon(e)}</span>`).join('')}`,
  'tamil-hindi': `<div class="bulbs top"></div><div class="bulbs bottom"></div><div class="curtain l"></div><div class="curtain r"></div>${['sparkle', 'reel', 'sparkle', 'note', 'star'].map((e, i) => `<span class="m m${i}">${icon(e)}</span>`).join('')}`,
  islamic: `<div class="geo"></div><div class="lantern l1">${LANTERN}</div><div class="lantern l2">${LANTERN}</div><div class="lantern l3">${LANTERN}</div><div class="crescent"></div>`,
  family: `${[0, 1, 2, 3, 4].map((i) => `<div class="frame f${i}"><span>${icon(['house', 'heart', 'bowl', 'cup', 'star'][i])}</span></div>`).join('')}`,
};
