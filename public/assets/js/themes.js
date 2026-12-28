import { icon } from './icons.js';

// Round themes. Each quiz round picks one via `theme:` in content/GAMES.md (synced into the
// question as q.theme); otherwise the category name decides, and anything else is "general".
export const THEMES = {
  general: { name: 'Family Night', music: 'question' },
  'kids-movies': { name: 'Kids Movies', music: 'q-kids' },
  family: { name: 'Family', music: 'q-family' },
};

const BY_CATEGORY = [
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
const LAYERS = {
  general: '',
  'kids-movies': `<div class="film top"></div><div class="film bottom"></div>${['popcorn', 'star', 'reel', 'popcorn', 'star', 'sparkle'].map((e, i) => `<span class="m m${i}">${icon(e)}</span>`).join('')}`,
  family: `${[0, 1, 2, 3, 4].map((i) => `<div class="frame f${i}"><span>${icon(['house', 'heart', 'bowl', 'cup', 'star'][i])}</span></div>`).join('')}`,
};
