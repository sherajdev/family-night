// Player phone. One phone per team. Joins with the PIN, picks a team name, answers questions.
import { sb, rpc, syncClock, now, ts, watchGame, esc } from './api.js';
import { SHAPES, confetti, countUp } from './fx.js';
import { unlock, sfx } from './audio.js';
import { EVENT_TITLE } from './config.js';
import { sendLive, REACTIONS } from './live.js';
import { THEMES, themeFor, applyTheme } from './themes.js';
import { icon, badge } from './icons.js';

const view = document.getElementById('view');
const pbar = document.getElementById('pbar');
const EMOJIS = ['🦁', '🐯', '🦊', '🐼', '🐨', '🐵', '🦄', '🐢', '🐙', '🦋', '🦖', '🐬', '🌴', '🌺', '🍍', '🌙', '⭐', '🚀'];
const IDEAS = ['Kopi & Kaya', 'Nasi Goreng', 'Roti Prata', 'Teh Tarik', 'Durian Dynamite', 'Satay Stars', 'Ice Milo', 'Ondeh Ondeh'];

let token = localStorage.getItem('fn_token');
let me = null; // my_status
let game = null;
let stopWatch = null;
let viewKey = '';
const answered = {}; // q_index -> choice (local, so the phone shows "locked in" instantly)
let tickTimer = null;
const answeredMs = {}; // q_index -> how fast we answered (ms)
let lastRank = null;

// Keep the screen awake while playing, so phones don't sleep and drop out mid-game.
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => (wakeLock = null)); } } catch (e) { /* not supported */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && token) keepAwake(); });

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
// Emoji reactions: tap one and it floats up the big screen.
const reactBar = () => `<div class="reacts">${REACTIONS.map((e) => `<button data-react="${e}" aria-label="React ${e}">${e}</button>`).join('')}</div>`;
let lastReact = 0;
view.addEventListener('click', (e) => {
  const b = e.target.closest('[data-react]');
  if (!b || !me) return;
  if (Date.now() - lastReact < 500) return;
  lastReact = Date.now();
  b.classList.remove('sent'); void b.offsetWidth; b.classList.add('sent');
  buzz(15);
  sfx('tap');
  sendLive(me.game_id, 'react', { e: b.dataset.react, name: me.name });
});

syncClock();

function setView(key, html, cls = 'pmain') {
  if (key === viewKey) return false;
  viewKey = key;
  view.className = cls;
  view.innerHTML = html;
  return true;
}
function showBar() {
  if (!me) return;
  pbar.classList.remove('hidden');
  document.getElementById('pEmoji').textContent = me.emoji || '';
  document.getElementById('pName').textContent = me.name;
  document.getElementById('pScore').textContent = (me.score || 0).toLocaleString();
}
const buzz = (p) => navigator.vibrate && navigator.vibrate(p);

// ---------- Join flow
function showPin(prefill = '') {
  pbar.classList.add('hidden');
  setView('pin' + Math.random(), `
    <div class="logo">${esc(EVENT_TITLE.split(' ')[0])} <span>${esc(EVENT_TITLE.split(' ').slice(1).join(' '))}</span></div>
    <div class="stepdots"><i class="on"></i><i></i></div>
    <p>Type the game PIN from the big screen</p>
    <input class="pinput" id="pin" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="PIN" autocomplete="off" value="${esc(prefill)}" />
    <div class="err" id="err"></div>
    <button class="btn" id="go">Next →</button>
    <p class="fine">No app or sign-in needed</p>`);
  const pin = document.getElementById('pin');
  const go = async () => {
    unlock();
    const v = pin.value.replace(/\D/g, '');
    if (v.length !== 6) return (document.getElementById('err').textContent = 'The PIN has 6 numbers');
    const { data } = await sb.from('games').select('id,pin,active').eq('pin', v).eq('active', true).maybeSingle();
    if (!data) return (document.getElementById('err').textContent = 'That PIN did not work. Check the big screen.');
    showName(v);
  };
  document.getElementById('go').onclick = go;
  pin.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  if (!prefill) pin.focus();
}

function showName(pin) {
  let emoji = '';
  setView('name' + Math.random(), `
    <div class="stepdots"><i class="on"></i><i class="on"></i></div>
    <h2>Name your team!</h2>
    <input class="pinput name" id="tname" maxlength="24" placeholder="Team ..." autocomplete="off" />
    <div class="ideas">${IDEAS.map((i) => `<button data-i="${esc(i)}">${esc(i)}</button>`).join('')}</div>
    <p>Pick a team emoji (optional)</p>
    <div class="emojis">${EMOJIS.map((e) => `<button data-e="${e}" class="${e === emoji ? 'on' : ''}">${e}</button>`).join('')}</div>
    <div class="err" id="err"></div>
    <button class="btn" id="join">Let's go! →</button>`);
  const name = document.getElementById('tname');
  view.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { name.value = 'Team ' + b.dataset.i; sfx('tap'); }));
  view.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => {
    emoji = emoji === b.dataset.e ? '' : b.dataset.e;
    view.querySelectorAll('[data-e]').forEach((x) => x.classList.toggle('on', x.dataset.e === emoji));
    sfx('tap');
  }));
  const join = async () => {
    unlock();
    const btn = document.getElementById('join');
    btn.disabled = true;
    try {
      const r = await rpc('join_game', { pin, team_name: name.value, emoji });
      token = r.token;
      localStorage.setItem('fn_token', token);
      sfx('pop');
      buzz(60);
      await enter();
    } catch (e) {
      document.getElementById('err').textContent = e.message.replace(/^.*?: /, '');
      btn.disabled = false;
    }
  };
  document.getElementById('join').onclick = join;
  name.onkeydown = (e) => { if (e.key === 'Enter') join(); };
}

// ---------- In game
async function refreshMe() {
  if (!token) return null;
  try { me = await rpc('my_status', { tok: token }); } catch (e) { /* keep old */ }
  if (me) showBar();
  return me;
}

async function enter() {
  await refreshMe();
  if (!me || !me.game_active) {
    localStorage.removeItem('fn_token');
    token = null;
    me = null;
    return showPin(new URLSearchParams(location.search).get('pin') || '');
  }
  keepAwake();
  if (stopWatch) stopWatch();
  stopWatch = watchGame(me.game_id, onGame);
  clearInterval(tickTimer);
  tickTimer = setInterval(() => game && render(), 250);
}

let lastPhaseKey = '';
let meReadyKey = ''; // phase key that `me` was last refreshed for
const NEEDS_ME = ['reveal', 'leaderboard', 'podium', 'lobby'];
async function onGame(g) {
  const key = g.phase + ':' + g.q_index;
  game = g;
  if (key !== lastPhaseKey) {
    lastPhaseKey = key;
    if (NEEDS_ME.includes(g.phase)) {
      await refreshMe();
      if (lastPhaseKey === key) meReadyKey = key;
    }
  }
  render();
}

function render() {
  const g = game;
  if (!g) return;
  applyTheme(['question', 'reveal', 'leaderboard'].includes(g.phase) ? themeFor(g.question) : 'general');
  if (!g.active || g.phase === 'ended') {
    return setView('ended', `<div class="big-ic">${icon('house')}</div><h1>Thanks for playing!</h1><p>Home sweet home.</p>
      <button class="btn ghost" id="again">Join another game</button>`) && (document.getElementById('again').onclick = () => leave());
  }
  // Wait for fresh team status before showing a result, rank or podium (avoids a stale "No answer").
  if (NEEDS_ME.includes(g.phase) && meReadyKey !== g.phase + ':' + g.q_index) return;
  if (g.phase === 'lobby') {
    return setView('lobby', `<div class="hero-badge pop">${me.emoji ? esc(me.emoji) : esc((me.name.replace(/^team\s+/i, '')[0] || '?').toUpperCase())}</div><h1 class="pop">You're in!</h1>
      <p class="team-name">${esc(me.name)}</p><p class="soft">Watch the big screen. Tap an emoji to say hi!</p>
      ${reactBar()}
      <button class="leave" id="leave">Not your team? Leave</button>`) && (document.getElementById('leave').onclick = () => leave());
  }
  if (g.phase === 'question') return renderQuestion(g);
  if (g.phase === 'reveal') return renderResult(g);
  if (g.phase === 'leaderboard') {
    const moved = lastRank ? lastRank - me.rank : 0;
    const ch = setView('lb' + g.q_index, `<p class="soft">After question ${g.q_index + 1}</p>
      <div class="rank-big pop ${me.rank === 1 ? 'gold' : ''}"><small>#</small>${me.rank}</div>
      <div class="rankline">of ${me.teams} teams ${moved > 0 ? `<span class="mv up">▲ up ${moved}</span>` : moved < 0 ? `<span class="mv down">▼ down ${-moved}</span>` : ''}</div>
      <div class="pts-line">${me.score.toLocaleString()} pts</div>
      <p class="gap">${me.rank === 1 ? pickOne(["You're in the lead! Hold on!", 'Top of the table!', 'Leading the pack!']) : me.ahead_name ? `${me.ahead_gap.toLocaleString()} pts behind ${esc(me.ahead_name)}` : ''}</p>
      ${me.streak >= 2 ? `<div class="streak">${icon('flame', 'inl')} ${me.streak} in a row!</div>` : ''}
      ${reactBar()}`);
    if (ch) { lastRank = me.rank; if (moved > 0) { sfx('correct'); buzz([30, 40, 30]); } }
    return;
  }
  if (g.phase === 'podium') {
    const changed = setView('podium', `<div class="big-ic">${icon(me.rank === 1 ? 'trophy' : me.rank <= 3 ? 'crown' : 'star')}</div>
      <h1>${me.rank === 1 ? 'Champions!' : me.rank <= 3 ? 'On the podium!' : 'Well played!'}</h1>
      <div class="rankline">You finished <b>#${me.rank}</b> of ${me.teams}</div>
      <p>${me.score.toLocaleString()} points</p>
      ${reactBar()}`);
    if (changed && me.rank <= 3) { confetti(5000); sfx('fanfare'); buzz([80, 60, 80, 60, 200]); }
  }
}

function renderQuestion(g) {
  const q = g.question || {};
  const t = now();
  const start = ts(g.q_starts_at);
  const end = ts(g.q_ends_at);
  const mine = answered[g.q_index] ?? (me && me.answered && me.q_index === g.q_index ? me.choice : undefined);
  if (t < start) {
    const n = Math.ceil((start - t) / 1000);
    const mult = q.mult || 1;
    if (setView('ready' + g.q_index + ':' + n, `<p class="soft">Question ${q.n} of ${q.total}</p>
      ${mult > 1 ? `<div class="twist-chip">×${mult} ${mult === 3 ? 'Final showdown!' : 'Double points!'}</div>` : ''}
      ${q.new_round ? `<div class="theme-icon">${badge(themeFor(q), 'xl')}</div><h2>Round ${q.round}: ${esc(q.category)}</h2>` : ''}
      <div class="countbig">${n}</div><p>Get ready!</p>
      <div class="qinfo"><div class="qt">${esc(q.text)}</div></div>`)) buzz(20);
    return;
  }
  if (mine === null) {
    return setView('late' + g.q_index + 'x', `<div class="big-emoji">⏰</div><h2>Too late!</h2><p>Be quicker next time!</p>`);
  }
  if (mine !== undefined) {
    const s = SHAPES[mine];
    const ms = answeredMs[g.q_index];
    const quip = ms != null && ms < 3000 ? pickOne(['Lightning fast!', 'Whoa, speedy!', 'Quick draw!']) : pickOne(['Fingers crossed…', 'Nice one. Now we wait…', 'Good luck!']);
    return setView('locked' + g.q_index, `<div class="locked"><div class="shape-big ${s.cls}"><span class="shape">${s.svg}</span></div></div>
      <h2>Locked in!</h2><p class="picked">${esc((q.choices || [])[mine] || '')}</p><p class="soft">${quip}</p>`);
  }
  if (t > end + 500) {
    return setView('late' + g.q_index, `<div class="big-emoji">⏰</div><h2>Time's up!</h2><p>Get the next one!</p>`);
  }
  const choices = q.choices || [];
  const changed = setView('pad' + g.q_index, `
    <div class="qinfo"><div class="tm">Question ${q.n} of ${q.total}</div><div class="qt">${esc(q.text)}</div></div>
    <div class="ptimer" id="pt"><i></i></div>
    <div class="pad ${choices.length <= 2 ? 'two' : ''}">${choices.map((c, i) => `
      <button class="${SHAPES[i].cls}" data-i="${i}"><span class="shape">${SHAPES[i].svg}</span><span>${esc(c)}</span></button>`).join('')}</div>`,
    'pplay');
  if (changed) {
    view.style.cssText = 'flex:1;display:flex;flex-direction:column';
    view.querySelectorAll('.pad button').forEach((b) => (b.onclick = () => {
      if (answered[g.q_index] !== undefined || view.querySelector('.pad.picked')) return;
      b.classList.add('chosen');
      b.parentElement.classList.add('picked');
      sfx('tap');
      buzz(40);
      setTimeout(() => answer(g.q_index, +b.dataset.i), 230);
    }));
  }
  const pt = document.getElementById('pt');
  if (pt) {
    const left = Math.max(0, (end - t) / (end - start));
    pt.firstElementChild.style.width = left * 100 + '%';
    pt.classList.toggle('hurry', end - t < 5000);
  }
}

async function answer(qi, i) {
  if (answered[qi] !== undefined) return;
  answered[qi] = i;
  render();
  try {
    const r = await rpc('submit_answer', { tok: token, qi, pick: i });
    if (r.ok) {
      answeredMs[qi] = r.elapsed_ms;
      if (r.elapsed_ms != null && r.elapsed_ms < 3000) { viewKey = ''; render(); }
      sendLive(me.game_id, 'lock', { name: me.name });
    }
    if (!r.ok && r.reason !== 'already answered') {
      answered[qi] = null;
      render();
    }
  } catch (e) {
    delete answered[qi]; // let them try again
    viewKey = '';
    render();
  }
}

function renderResult(g) {
  const q = g.question || {};
  const k = 'res' + g.q_index;
  if (viewKey === k) return;
  if (me.last_correct === true) {
    setView(k, `<div class="result good"><div class="burst"></div><div class="mark stamp">✓</div><h1>${pickOne(['Correct!', 'Nailed it!', 'Yes!', 'Spot on!'])}</h1>
      <div class="pts">+<span id="gain">0</span></div>
      ${(q.mult || 1) > 1 ? `<div class="twist-chip small">×${q.mult} points</div>` : ''}
      ${me.last_bonus ? `<div class="twist-chip small green">+${me.last_bonus} comeback bonus</div>` : ''}
      ${me.streak >= 2 ? `<div class="streak">${icon('flame', 'inl')} ${me.streak} in a row!</div>` : ''}
      <div class="rankline">You are <b>#${me.rank}</b></div>${reactBar()}</div>`, 'pplay');
    view.style.cssText = 'flex:1;display:flex;flex-direction:column';
    countUp(document.getElementById('gain'), 0, me.last_points + (me.last_bonus || 0), 800);
    confetti(1600, 70);
    sfx('correct');
    buzz([50, 40, 50]);
  } else {
    const right = (q.choices || [])[q.correct];
    setView(k, `<div class="result bad"><div class="mark shake-once">${me.last_correct === false ? '✕' : '⏰'}</div>
      <h1>${me.last_correct === false ? pickOne(['So close!', 'Oops!', 'Not this time!']) : 'Too slow!'}</h1>
      <p>The answer was <b>${esc(right ?? '')}</b></p>
      <p class="soft">${pickOne(['Shake it off. Next one!', "You'll get the next one!", 'Plenty of points left!'])}</p>
      <div class="rankline">You are <b>#${me.rank}</b></div>${reactBar()}</div>`, 'pplay');
    view.style.cssText = 'flex:1;display:flex;flex-direction:column';
    sfx('wrong');
    buzz(200);
  }
  showBar();
}

function leave(prefill = '') {
  localStorage.removeItem('fn_token');
  token = null;
  me = null;
  game = null;
  if (stopWatch) stopWatch();
  clearInterval(tickTimer);
  pbar.classList.add('hidden');
  viewKey = '';
  view.style.cssText = '';
  showPin(prefill);
}

// Boot
(async () => {
  const pinParam = (new URLSearchParams(location.search).get('pin') || '').replace(/\D/g, '');
  if (token) {
    await enter();
    // A QR scan for a different game wins over an old saved team.
    if (pinParam && me) {
      const { data } = await sb.from('games').select('id').eq('pin', pinParam).eq('active', true).maybeSingle();
      if (data && data.id !== me.game_id) leave(pinParam);
    }
  } else {
    showPin(pinParam);
  }
})();
