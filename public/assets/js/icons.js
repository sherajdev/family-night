// Family Night icon set: drawn for this app, one style throughout.
// Flat shapes with thick navy outlines on a 48x48 grid, in the app's gold, green, sky, cream and red.
const N = '#10183d'; // outline
const G = '#ffc53d'; // gold
const GR = '#3ddc97'; // green
const SK = '#4dabf7'; // sky
const CR = '#fffaf0'; // cream
const RD = '#ff6b6b'; // red
const s = (body) => `<svg class="ic" viewBox="0 0 48 48" fill="none" stroke="${N}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${body}</svg>`;

const PATHS = {
  popcorn: `<circle cx="16" cy="15" r="6" fill="${CR}"/><circle cx="24" cy="11" r="6.5" fill="${CR}"/><circle cx="32" cy="15" r="6" fill="${CR}"/><circle cx="20" cy="19" r="5" fill="${CR}"/><circle cx="28" cy="19" r="5" fill="${CR}"/>
    <path d="M11 20h26l-3.5 22h-19z" fill="${CR}"/><path d="M17.5 20l1.5 22M24 20v22M30.5 20L29 42" stroke="${RD}" stroke-width="3.4"/><path d="M11 20h26l-3.5 22h-19z"/>`,
  reel: `<circle cx="22" cy="26" r="15" fill="${G}"/><circle cx="22" cy="26" r="3.5" fill="${N}"/><circle cx="22" cy="16" r="3.8" fill="${N}"/><circle cx="22" cy="36" r="3.8" fill="${N}"/><circle cx="12.5" cy="26" r="3.8" fill="${N}"/><circle cx="31.5" cy="26" r="3.8" fill="${N}"/>
    <path d="M37 4l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="${GR}" stroke-width="2.2"/>`,
  crescent: `<path d="M27 8a17 17 0 1 0 13 26A14 14 0 1 1 27 8z" fill="${G}"/>
    <path d="M36 4v5" /><path d="M32 9h8l2 4H30z" fill="${GR}"/><path d="M30.5 13h11l-1.5 13h-8z" fill="${CR}"/><path d="M32 26h8l-1.5 3h-5z" fill="${GR}"/><circle cx="36" cy="19.5" r="2.2" fill="${G}" stroke-width="1.8"/>`,
  frame: `<rect x="7" y="9" width="34" height="30" rx="3" fill="${CR}" transform="rotate(-6 24 24)"/><rect x="12" y="14" width="24" height="17" rx="1.5" fill="${GR}" transform="rotate(-6 24 24)"/>
    <path d="M24 29.5c-4.5-3-7-5.2-7-8a3.6 3.6 0 0 1 7-1.2 3.6 3.6 0 0 1 7 1.2c0 2.8-2.5 5-7 8z" fill="${RD}" stroke-width="2.2" transform="rotate(-6 24 24)"/>`,
  house: `<path d="M7 23L24 8l17 15" fill="${GR}"/><path d="M11 21v19h26V21" fill="${G}"/><path d="M7 23L24 8l17 15z" fill="${GR}"/><rect x="20" y="28" width="8" height="12" rx="1" fill="${N}"/><rect x="29.5" y="25" width="5" height="5" fill="${CR}" stroke-width="2"/><path d="M14 30h3" stroke="${N}"/>`,
  // schedule
  cup: `<path d="M9 18h24v8a12 12 0 0 1-24 0z" fill="${CR}"/><path d="M33 21h3a4.5 4.5 0 0 1 0 9h-3.6" /><path d="M6 42h30" /><path d="M16 6c-2 3 2 5 0 8M23 6c-2 3 2 5 0 8" stroke="${SK}"/>`,
  sunset: `<path d="M10 32a14 14 0 0 1 28 0z" fill="${G}"/><path d="M4 32h40M9 38h30M15 43h18" /><path d="M24 6v5M10.5 11.5l3.4 3.4M37.5 11.5l-3.4 3.4M4 24h4.5M44 24h-4.5" stroke="${G}" stroke-width="3"/>`,
  chat: `<path d="M5 9h24a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H15l-6 5v-5H5a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3z" fill="${SK}"/><path d="M36 17h7a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-2v5l-6-5h-9a3 3 0 0 1-3-3v-2" fill="${CR}"/><path d="M10 18h3M16 18h3M22 18h3" stroke-width="3"/>`,
  moonstar: `<path d="M26 7a17 17 0 1 0 15 25A14 14 0 1 1 26 7z" fill="${G}"/><path d="M36 9l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z" fill="${CR}" stroke-width="2"/>`,
  bowl: `<path d="M5 24h38a19 19 0 0 1-38 0z" fill="${G}"/><path d="M12 24c0-5 5-8 12-8s12 3 12 8" fill="${CR}"/><path d="M15 42h18" /><path d="M30 6l-8 14M36 8l-9 13" stroke="${N}" stroke-width="2.4"/>`,
  star: `<path d="M24 4l6 12.5 13.6 2-9.8 9.6 2.3 13.6L24 35.3l-12.1 6.4 2.3-13.6-9.8-9.6 13.6-2z" fill="${G}"/>`,
  // UI
  trophy: `<path d="M14 6h20v12a10 10 0 0 1-20 0z" fill="${G}"/><path d="M14 10H8a6 6 0 0 0 6 8M34 10h6a6 6 0 0 1-6 8" /><path d="M24 28v6" /><path d="M16 42h16l-2-8H18z" fill="${GR}"/>`,
  crown: `<path d="M6 36l-2-22 11 9 9-15 9 15 11-9-2 22z" fill="${G}"/><path d="M6 36h36v5H6z" fill="${GR}"/><circle cx="24" cy="27" r="3" fill="${RD}" stroke-width="2"/>`,
  flame: `<path d="M24 4c3 8 13 12 13 24a13 13 0 0 1-26 0c0-6 3-9 6-12 0 5 2 7 4 7-2-7 0-13 3-19z" fill="${RD}"/><path d="M24 26c2 3 6 5 6 9a6 6 0 0 1-12 0c0-3 3-5 6-9z" fill="${G}" stroke-width="2.2"/>`,
  bolt: `<path d="M27 3L9 27h12l-3 18 21-26H26z" fill="${G}"/>`,
  sparkle: `<path d="M24 4c1.5 9 5 12.5 14 14-9 1.5-12.5 5-14 14-1.5-9-5-12.5-14-14 9-1.5 12.5-5 14-14z" fill="${G}"/><path d="M38 30c.7 4 2.3 5.6 6 6.3-3.7.7-5.3 2.3-6 6.3-.7-4-2.3-5.6-6-6.3 3.7-.7 5.3-2.3 6-6.3z" fill="${CR}" stroke-width="2"/>`,
  note: `<path d="M18 36V10l20-4v26" /><circle cx="13" cy="36" r="5.5" fill="${G}"/><circle cx="33" cy="32" r="5.5" fill="${G}"/><path d="M18 16l20-4" />`,
  heart: `<path d="M24 40C13 33 6 27 6 19a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 8-7 14-18 21z" fill="${RD}"/>`,
  pencil: `<path d="M8 40l3-11L32 8l8 8-21 21z" fill="${G}"/><path d="M29 11l8 8" /><path d="M8 40l3-11 8 8z" fill="${CR}"/>`,
  film: `<rect x="5" y="10" width="38" height="28" rx="4" fill="${N}"/><rect x="11" y="14" width="26" height="20" rx="2" fill="${SK}"/><path d="M21 19v10l8-5z" fill="${CR}"/><g fill="${CR}" stroke="none"><rect x="6.5" y="13" width="3" height="3" rx="0.8"/><rect x="6.5" y="22.5" width="3" height="3" rx="0.8"/><rect x="6.5" y="32" width="3" height="3" rx="0.8"/><rect x="38.5" y="13" width="3" height="3" rx="0.8"/><rect x="38.5" y="22.5" width="3" height="3" rx="0.8"/><rect x="38.5" y="32" width="3" height="3" rx="0.8"/></g><path d="M33 4a7 7 0 1 1-6.4 4.2" fill="none" stroke="${G}" stroke-width="3"/><path d="M24.5 4.5l2.3 3.9 4-2" fill="none" stroke="${G}" stroke-width="3"/>`,
  picture: `<rect x="5" y="9" width="38" height="30" rx="3" fill="${CR}"/><circle cx="16" cy="19" r="4" fill="${G}"/><path d="M5 34l11-10 9 8 6-5 12 10" fill="${GR}"/>`,
  // picture guess kinds
  who: `<circle cx="24" cy="16" r="8" fill="${G}"/><path d="M9 42c0-9 7-15 15-15s15 6 15 15z" fill="${SK}"/>`,
  what: `<path d="M8 17l16-8 16 8v18l-16 8-16-8z" fill="${CR}"/><path d="M8 17l16 8 16-8M24 25v18"/><path d="M16 13l16 8" stroke="${RD}" stroke-width="3.4"/>`,
  where: `<path d="M24 44S11 31 11 21a13 13 0 0 1 26 0c0 10-13 23-13 23z" fill="${RD}"/><circle cx="24" cy="21" r="5" fill="${CR}"/>`,
  when: `<circle cx="24" cy="26" r="16" fill="${CR}"/><path d="M24 17v9l6.5 4.5"/><path d="M19 4h10M24 4v6" /><path d="M37 10l3 3" stroke="${G}" stroke-width="3.4"/><circle cx="24" cy="26" r="1.2" fill="${N}" stroke-width="2"/>`,
  custom: `<path d="M7 8h34a3 3 0 0 1 3 3v20a3 3 0 0 1-3 3H20l-8 7v-7H7a3 3 0 0 1-3-3V11a3 3 0 0 1 3-3z" fill="${GR}"/><path d="M20 16.5a4.2 4.2 0 1 1 5.8 3.9c-1.3.5-1.8 1.3-1.8 2.6"/><circle cx="24" cy="27.5" r="0.6" fill="${N}" stroke-width="2.4"/>`,
  people: `<circle cx="17" cy="15" r="6" fill="${G}"/><circle cx="33" cy="18" r="5" fill="${GR}"/><path d="M5 40c0-7 5-12 12-12s12 5 12 12z" fill="${G}"/><path d="M26 40c.5-6 3.5-10 7-10 4.5 0 8 4 8 10z" fill="${GR}"/>`,
  question: `<circle cx="20" cy="20" r="13" fill="${CR}"/><path d="M29.5 29.5L42 42" stroke-width="4"/><path d="M16 16.5a4.5 4.5 0 1 1 6 4.2c-1.4.6-2 1.4-2 2.8" /><circle cx="20" cy="27.5" r="0.6" fill="${N}" stroke-width="2.4"/>`,
  mic: `<rect x="17" y="5" width="14" height="24" rx="7" fill="${G}"/><path d="M11 22a13 13 0 0 0 26 0M24 35v7M17 42h14" />`,
  speaker: `<path d="M6 18h8l11-9v30l-11-9H6z" fill="${G}"/><path d="M31 17a9 9 0 0 1 0 14M36 12a16 16 0 0 1 0 24" />`,
  speakerOff: `<path d="M6 18h8l11-9v30l-11-9H6z" fill="${G}"/><path d="M32 18l10 12M42 18L32 30" />`,
  check: `<path d="M9 25l10 10 20-22" stroke-width="5"/>`,
};

export function icon(name, cls = '') {
  const p = PATHS[name] || PATHS.star;
  return s(p).replace('class="ic"', `class="ic ${cls}"`);
}

// Round badges: the round's icon inside a coloured circle.
export const ROUND_ICON = { 'kids-movies': 'popcorn', 'tamil-hindi': 'reel', islamic: 'crescent', family: 'frame', general: 'house' };
export function badge(theme, cls = '') {
  const t = ROUND_ICON[theme] ? theme : 'general';
  return `<span class="badge-ic b-${t} ${cls}">${icon(ROUND_ICON[t])}</span>`;
}
