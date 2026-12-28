// The big "Family Night" title with host cards (home screen and the TV tab's idle screen).
import { esc } from '../api.js';
import { HOSTS } from '../config.js';
import { icon } from '../icons.js';

const word = (w, cls, start) => `<span class="mh-word ${cls}" data-t="${w}" aria-hidden="true">${[...w].map((c, i) => `<span class="mh-l" style="animation-delay:${(start + i) * 0.06}s">${c}</span>`).join('')}</span>`;

export const heroHtml = () => `
    <div class="marquee-hero">
      <span class="mh-deco d1">${icon('moonstar')}</span><span class="mh-deco d2">${icon('sparkle')}</span><span class="mh-deco d3">${icon('star')}</span>
      <h1 class="mh-title" aria-label="Family Night">${word('Family', 'w1', 0)}${word('Night', 'w2', 6)}</h1>
      <div class="mh-hosts">${HOSTS.split('&').map((n) => n.trim()).filter(Boolean).map((n, i) => `
        ${i ? '<span class="mh-amp">&amp;</span>' : ''}<div class="host-card hc${i + 1}" style="animation-delay:${0.9 + i * 0.18}s">
          <span class="hc-av">${esc(n[0] || '?')}<i>${icon(i ? 'crown' : 'mic')}</i></span>
          <span class="hc-txt"><small>Game master</small><b>${esc(n)}</b></span>
        </div>`).join('')}</div>
    </div>`;
