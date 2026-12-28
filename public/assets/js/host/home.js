import { go } from './main.js';
import { music } from '../audio.js';
import { icon } from '../icons.js';
import { heroHtml } from './hero.js';

const TILES = [
  ['schedule', 'cup', 'Schedule', 'Flash the plan when everyone arrives'],
  ['teams', 'people', 'Team builder', 'Drag people into adult + kid teams'],
  ['quiz', 'star', 'Quiz', 'PIN join, phones, countdown, podium'],
  ['picture', 'picture', 'Picture guess', 'Who / What / Where, masked reveal'],
  ['flashback', 'film', 'Watch highlights', 'Play the video from an earlier family night'],
  ['questions', 'pencil', 'Questions & photos', 'Edit quiz questions and pictures'],
];

export function show(host) {
  host.stage.dataset.private = '1'; // the menu stays off the TV screen
  host.stage.innerHTML = `
    ${heroHtml()}
    <div class="menu">${TILES.map(([k, ico, t, s], i) => `
      <button data-k="${k}" class="pop" style="animation-delay:${i * 0.06}s"><span class="ico">${icon(ico)}</span><span><b>${t}</b><small>${s}</small></span></button>`).join('')}
    </div>`;
  host.stage.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => go(b.dataset.k)));
  music('lobby');
}
