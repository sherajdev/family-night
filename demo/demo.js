// The demo page: the real host and phone pages side by side, a few computer teams, and a guide bar.
import { createEngine } from './engine.js';
import content from './content.js';

const $ = (id) => document.getElementById(id);
const hostFrame = $('host');
const phoneFrame = $('phone');
const engine = createEngine(content);
window.familyNightDemo = engine;

// A clean start every visit, and no login screen.
Object.keys(localStorage).filter((k) => k.startsWith('fn_')).forEach((k) => localStorage.removeItem(k));
localStorage.setItem('fn_host_pass', 'demo');

// ---- Show both screens at their real size, scaled to fit.
function fit() {
  const stacked = innerWidth <= 760;
  const room = innerWidth - (stacked ? 20 : 60);
  const top = document.querySelector('main').getBoundingClientRect().top + scrollY;
  const tall = Math.max(300, innerHeight - top - 100);
  let sTv = room / 1280;
  let sPhone = Math.min(1, room / 390, Math.max(330, innerHeight - top - sTv * 720 - 90) / 720); // both screens in view
  if (!stacked) { const h = Math.min(tall, room / (1280 / 720 + 390 / 720)); sTv = h / 720; sPhone = h / 720; }
  [[hostFrame, sTv], [phoneFrame, sPhone]].forEach(([f, s]) => {
    const { w, h } = f.parentElement.dataset;
    f.style.cssText = `width:${w}px;height:${h}px;transform:scale(${s})`;
    f.parentElement.style.boxSizing = 'content-box';
    f.parentElement.style.width = w * s + 'px';
    f.parentElement.style.height = h * s + 'px';
  });
}
addEventListener('resize', fit);
fit();

hostFrame.addEventListener('load', () => {
  const css = hostFrame.contentDocument.createElement('style');
  css.textContent = '#tvBtn, #fs, #pass { display: none !important; }'; // need a second tab, or a passcode
  hostFrame.contentDocument.head.appendChild(css);
});
hostFrame.src = 'host.html';
phoneFrame.src = 'play.html';

// ---- Computer teams
const BOTS = [['Team Satay Stars', '🐼', 0.75], ['Team Ice Milo', '🚀', 0.6], ['Team Roti Prata', '🦊', 0.5]];
let bots = [];
let seenGame = null;
let seenQuestion = '';
function runBots(g) {
  if (g && g.id !== seenGame) {
    seenGame = g.id;
    seenQuestion = '';
    bots = [];
    localStorage.removeItem('fn_token');
    phoneFrame.src = `play.html?pin=${g.pin}`;
    BOTS.forEach(([team_name, emoji, skill], i) => setTimeout(() => {
      if (engine.game()?.id !== g.id) return;
      try { bots.push({ name: team_name, skill, token: engine.call('join_game', { pin: g.pin, team_name, emoji }).token }); } catch (e) { /* name taken by the player */ }
    }, 2500 + i * 1800));
  }
  if (g && g.phase === 'question' && seenQuestion !== g.id + g.q_index) {
    seenQuestion = g.id + g.q_index;
    const qi = g.q_index;
    const right = engine.correctNow();
    const n = g.question.choices.length;
    bots.forEach((b) => {
      const pick = Math.random() < b.skill ? right : (right + 1 + Math.floor(Math.random() * (n - 1))) % n;
      setTimeout(() => {
        if (engine.game()?.id !== g.id) return;
        if (engine.call('submit_answer', { tok: b.token, qi, pick }).ok) engine.broadcast('fn-live-' + g.id, 'lock', { name: b.name });
      }, Date.parse(g.q_starts_at) - Date.now() + 3000 + Math.random() * 7000);
    });
  }
}

// ---- Guide bar: always says what to do next, and drives the TV for people on small screens.
const doc = () => hostFrame.contentDocument;
const go = (name) => doc().querySelector(`[data-go=${name}]`).click();
const key = (k) => doc().body.dispatchEvent(new (hostFrame.contentWindow.KeyboardEvent)('keydown', { key: k, bubbles: true, cancelable: true }));
async function startQuiz() {
  go('quiz');
  for (let i = 0; i < 40; i++) {
    const b = doc().getElementById('create');
    if (b) { b.click(); return; }
    await new Promise((r) => setTimeout(r, 100));
  }
}
const NEXT = (label) => [label, () => key(' ')];
const PHOTOS = ['Try picture guess', () => go('picture'), 'quiet'];
function step(g) {
  const screen = doc()?.body?.dataset.screen;
  if (!screen) return ['Loading the game…', []];
  if (screen === 'picture') return ['Guess the hidden picture as it is revealed.', [NEXT('Reveal more'), ['Show answer', () => key('a'), 'quiet'], ['Next picture', () => key('ArrowRight'), 'quiet'], ['Play the quiz', startQuiz, 'quiet']]];
  if (screen !== 'quiz' || !g || g.phase === 'ended' || doc().getElementById('create')) return ['You run the TV and play on the phone. Three computer teams join in.', [['Start a quiz', startQuiz], PHOTOS]];
  const joined = engine.teams(g.id).length > bots.length;
  if (g.phase === 'lobby') return joined ? ["You're in! Start when the teams are ready.", [NEXT('Start the quiz')]] : ['On the phone, press Next, then name your team.', []];
  if (g.phase === 'question') return [Date.now() < Date.parse(g.q_starts_at) ? 'Get ready…' : joined ? 'Answer on the phone. Faster is better!' : 'The teams are answering.', []];
  if (g.phase === 'reveal') return ['Did you get it? The phone shows your points.', [NEXT('Show the scores')]];
  if (g.phase === 'leaderboard') return ['How are you doing?', [NEXT(g.q_index + 1 >= g.q_total ? 'Show the winners' : 'Next question')]];
  return ["That's the game! Try the other one, or set it up for your family.", [PHOTOS, ['Play again', startQuiz, 'quiet']]];
}
let shown = '';
function guide(g) {
  const [hint, actions] = step(g);
  const k = hint + actions.map((a) => a[0]).join('|');
  if (k === shown) return;
  shown = k;
  $('hint').textContent = hint;
  $('actions').replaceChildren(...actions.map(([label, fn, cls = '']) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = cls;
    b.onclick = fn;
    return b;
  }));
  fit();
}
setInterval(() => { const g = engine.game(); runBots(g); guide(g); }, 200);
