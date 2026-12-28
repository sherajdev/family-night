// The running order, flashed once when everyone has arrived. No fixed times, on purpose.
import { music, sfx } from '../audio.js';
import { esc, rpc } from '../api.js';
import { icon } from '../icons.js';
import { HOSTS } from '../config.js';

const DEFAULT = [
  ['cup', 'Snacks'],
  ['star', 'Games'],
  ['bowl', 'Dinner'],
  ['sparkle', 'Dessert'],
  ['house', 'Home sweet home'],
];

const ICONS = { tea: 'cup', maghrib: 'sunset', chit: 'chat', chat: 'chat', isha: 'moonstar', dinner: 'bowl', makan: 'bowl', game: 'star', home: 'house', quiz: 'star', photo: 'picture', prayer: 'moonstar' };
const iconFor = (t) => { const k = Object.keys(ICONS).find((k) => t.toLowerCase().includes(k)); return k ? ICONS[k] : 'sparkle'; };

export async function show(host) {
  // The list comes from content/GAMES.md (synced), falling back to the default.
  const content = await rpc('host_get_content', { p: host.pass }).catch(() => null);
  const ITEMS = content && content.schedule && content.schedule.length ? content.schedule.map((t) => [iconFor(t), t]) : DEFAULT;
  host.stage.innerHTML = `
    <h1 class="hero-title pop">Tonight's <span>plan</span></h1>
    <p class="subtitle">Welcome, everyone! Hosted by ${esc(HOSTS)}</p>
    <div class="schedule">${ITEMS.map(([e, t], i) => `
      <div class="sched-item pop ${/game/i.test(t) ? 'games' : ''}" style="animation-delay:${0.3 + i * 0.18}s">
        <span class="n">${i + 1}</span><span class="e">${icon(e)}</span><b>${esc(t)}</b></div>`).join('')}
    </div>`;
  music('lobby');
  ITEMS.forEach((_, i) => setTimeout(() => sfx('pop'), 300 + i * 180));
}
