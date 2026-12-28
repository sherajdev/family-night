// The quiz on the host screen: setup -> lobby (PIN + QR) -> questions -> reveal -> leaderboard -> podium.
// Game state lives in the `games` row; the host drives it with host_* RPCs and phones follow along.
import { rpc, now, ts, watchGame, watchTeams, esc } from '../api.js';
import { music, stopMusic, sfx, unlock } from '../audio.js';
import { SHAPES, confetti, countUp, qrSvg, toast } from '../fx.js';
import { PUBLIC_PLAY_URL, CATEGORY_ORDER } from '../config.js';
import { say, pick, hush } from './announcer.js';
import { listenLive } from '../live.js';
import { THEMES, themeFor, applyTheme } from '../themes.js';
import { icon, badge } from '../icons.js';
import { iniTag } from '../teamtags.js';
import { setSecret, clearSecret } from './secret.js';
const catBadge = (c, cls = 'sm') => badge(themeFor({ category: c }), cls);

let H;
let game = null;
let teams = [];
let stopG = null;
let teamsW = null;
let raf = 0;
let screenKey = '';
let sub = '';
let revealedFor = -1;
let lastSecond = -1;
let prevScores = {};
const imgCache = {};
const timers = [];
let stopLive = null;
let locked = new Set(); // team names that locked in on the current question (from phone signals)
let lastLeader = null;
let lastJoinSay = 0;
const tname = (t) => t.name;
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

export async function show(host) {
  H = host;
  host.cleanup = cleanup;
  host.onKey = onKey;
  const g = await rpc('host_current_game', { p: H.pass });
  await setupScreen(g && g.id ? g : null);
}

function cleanup() {
  if (stopG) stopG();
  if (teamsW) teamsW.stop();
  if (stopLive) stopLive();
  stopLive = null;
  hush();
  document.body.classList.remove('hurry');
  stopG = null;
  teamsW = null;
  cancelAnimationFrame(raf);
  timers.splice(0).forEach(clearTimeout);
  game = null;
  teams = [];
  screenKey = '';
}
const later = (fn, ms) => timers.push(setTimeout(fn, ms));

function controls(btns) {
  // btns: [[label, handler, cls]]
  const c = document.createElement('div');
  c.className = 'controls';
  btns.forEach(([label, fn, cls = '']) => {
    const b = document.createElement('button');
    b.className = 'btn ' + cls;
    b.innerHTML = label;
    b.onclick = () => { unlock(); fn(); };
    c.appendChild(b);
  });
  H.stage.appendChild(c);
  const h = document.createElement('div');
  h.className = 'hint';
  h.textContent = 'Space = next · F = full screen · M = mute · V = voice';
  H.stage.appendChild(h);
}
let primary = null; // what Space / Right arrow does on the current screen
function onKey(e) {
  if ((e.key === ' ' || e.key === 'ArrowRight' || e.key === 'Enter') && primary) { primary(); return true; }
  return false;
}

// ---------------- Setup
async function setupScreen(existing) {
  cleanup();
  H.cleanup = cleanup;
  H.stage.className = 'stage';
  H.stage.dataset.private = '1'; // setup stays off the TV screen
  clearSecret();
  const qs = await rpc('host_list_questions', { p: H.pass });
  const cats = [...new Set([...CATEGORY_ORDER, ...qs.map((q) => q.category)])].filter((c) => qs.some((q) => q.category === c));
  const count = (c) => qs.filter((q) => q.category === c && q.enabled).length;
  H.stage.innerHTML = `
    <div class="card setup slide-up">
      <h2>Quiz time</h2>
      <p style="color:var(--peach);margin:0">Pick the rounds to play, in this order. Each team joins on one phone.</p>
      <div class="cats">${cats.map((c) => `
        <label class="cat"><input type="checkbox" value="${esc(c)}" ${count(c) ? 'checked' : 'disabled'} />
          ${catBadge(c)} ${esc(c)} <small style="opacity:.6">(${count(c)})</small></label>`).join('')}</div>
      <div class="twists">
        <div class="tw-h">Party twists</div>
        <label class="tw"><span><b>Double points</b><small>Worth twice as much, with a big reveal</small></span>
          <select id="twDouble"><option value="last">Last question of each round</option><option value="random">Surprise (about 1 in 4)</option><option value="off">Off</option></select></label>
        <label class="tw"><input type="checkbox" id="twFinal" checked /><span><b>Final showdown</b><small>The very last question is worth triple</small></span></label>
        <label class="tw"><input type="checkbox" id="twComeback" checked /><span><b>Comeback bonus</b><small>The team in last place gets +250 for a right answer</small></span></label>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap">
        <button class="btn" id="create">Create game</button>
        ${existing && existing.phase !== 'ended' ? `<button class="btn sage" id="resume">Resume game ${esc(existing.pin)}</button>` : ''}
      </div>
      <p style="opacity:.6;font-size:.9rem;margin-top:16px">Creating a new game closes any old one. Questions are edited under <b>Questions</b>.</p>
    </div>`;
  primary = null;
  music('lobby');
  document.getElementById('create').onclick = async () => {
    const chosen = [...H.stage.querySelectorAll('.cat input:checked')].map((i) => i.value);
    if (!chosen.length) return toast('Pick at least one round');
    try {
      let g = await rpc('host_create_game', { p: H.pass, categories: chosen });
      const tw = { double: document.getElementById('twDouble').value, final_triple: document.getElementById('twFinal').checked, comeback: document.getElementById('twComeback').checked };
      localStorage.setItem('fn_twists', JSON.stringify(tw));
      g = await rpc('host_set_twists', { p: H.pass, gid: g.id, tw }).catch(() => g);
      attach(g);
    } catch (e) { toast(e.message); }
  };
  try {
    const tw = JSON.parse(localStorage.getItem('fn_twists') || 'null');
    if (tw) { document.getElementById('twDouble').value = tw.double || 'last'; document.getElementById('twFinal').checked = !!tw.final_triple; document.getElementById('twComeback').checked = !!tw.comeback; }
  } catch (e) { /* defaults */ }
  const r = document.getElementById('resume');
  if (r) r.onclick = () => attach(existing);
}

function attach(g) {
  game = g;
  revealedFor = g.phase === 'reveal' || g.phase === 'leaderboard' ? g.q_index : -1;
  stopG = watchGame(g.id, (ng) => { game = ng; render(); });
  teamsW = watchTeams(g.id, onTeams);
  stopLive = listenLive(g.id, onLive);
  render();
  loop();
}

// Phone signals: lock-ins pop on the strip, emoji reactions float up the screen.
let reactCount = 0;
function onLive(ev, p) {
  if (ev === 'lock' && game && game.phase === 'question' && p.name && !locked.has(p.name)) {
    locked.add(p.name);
    const chip = [...document.querySelectorAll('.lockstrip .lk')].find((c) => c.dataset.name === p.name);
    if (chip) { chip.classList.add('in'); sfx('lock'); }
  }
  if (ev === 'react' && p.e) {
    if (reactCount > 40) return;
    reactCount++;
    const el = document.createElement('div');
    el.className = 'react-float';
    el.style.left = 4 + Math.random() * 88 + '%';
    el.style.setProperty('--drift', (Math.random() * 120 - 60) + 'px');
    el.innerHTML = `<span>${esc(p.e)}</span>${p.name ? `<small>${esc(p.name)}</small>` : ''}`;
    document.body.appendChild(el);
    sfx('react');
    setTimeout(() => { el.remove(); reactCount--; }, 3600);
    const seat = [...document.querySelectorAll('.seat.taken')].find((c) => c.querySelector('b')?.textContent === p.name);
    if (seat) { seat.classList.remove('wiggle'); void seat.offsetWidth; seat.classList.add('wiggle'); }
  }
}

function onTeams(list) {
  const before = new Set(teams.map((t) => t.id));
  const fresh = list.filter((t) => !before.has(t.id));
  teams = list;
  if (!game) return;
  // First team list after (re)attaching: redraw screens that list teams.
  if (!before.size && list.length && ['leaderboard', 'podium'].includes(game.phase)) { screenKey = ''; render(); return; }
  if (game.phase === 'lobby') {
    if (fresh.length && before.size) {
      sfx('pop');
      const t = fresh[fresh.length - 1];
      const speak = Date.now() - lastJoinSay > 4000;
      lastJoinSay = Date.now();
      say(pick('join', [`Welcome, ${t.name}!`, `${t.name} has entered the building!`, `Say hello to ${t.name}!`, `${t.name} is in. Who's next?`]), { speak });
    }
    paintTeamsWall(fresh.map((t) => t.id));
  }
  const tc = document.getElementById('teamCount');
  if (tc) tc.textContent = teams.length;
}

function render() {
  if (!game) return;
  const key = game.phase + ':' + game.q_index;
  if (key === screenKey) return;
  screenKey = key;
  sub = '';
  timers.splice(0).forEach(clearTimeout);
  H.stage.className = 'stage';
  H.stage.dataset.private = '';
  if (game.phase !== 'question') clearSecret();
  document.body.classList.remove('hurry');
  applyTheme(['question', 'reveal', 'leaderboard'].includes(game.phase) ? themeFor(game.question) : 'general', true);
  if (game.phase === 'lobby') return renderLobby();
  if (game.phase === 'question') return renderQuestion();
  if (game.phase === 'reveal') return renderReveal();
  if (game.phase === 'leaderboard') return renderBoard();
  if (game.phase === 'podium') return renderPodium();
  if (game.phase === 'ended') return setupScreen(null);
}

// ---------------- Lobby
function expectedSeats() {
  try {
    const n = (JSON.parse(localStorage.getItem('fn_teams_v1') || 'null')?.teams || []).length;
    return n || 8;
  } catch (e) { return 8; }
}

async function renderLobby() {
  const url = `${PUBLIC_PLAY_URL}?pin=${game.pin}`;
  const shortUrl = PUBLIC_PLAY_URL.replace(/^https?:\/\//, '').replace(/\/play\.html$/, '');
  H.stage.innerHTML = `
    <div class="lobby2">
      <div class="lobby-copy slide-up">
        <div class="eyebrow">Family Night Quiz · one phone per team</div>
        <h1 class="lobby-h">Grab your phone.<br /><em>Join the fun!</em></h1>
        <ol class="steps">
          <li><span>1</span>Scan the code with your phone camera. No app needed.</li>
          <li><span>2</span>Or open <b>${esc(shortUrl)}</b> and type the PIN.</li>
          <li><span>3</span>Name your team and pick an emoji.</li>
        </ol>
        <div class="pin-label">Game PIN</div>
        <div class="pin2">${esc(game.pin.slice(0, 3))}<i></i>${esc(game.pin.slice(3))}</div>
      </div>
      <div class="qrcard pop"><div id="qr"></div></div>
    </div>
    <div class="seats" id="bubbles"></div>
    <div class="seat-status" id="seatStatus"></div>`;
  qrSvg(url).then((svg) => { const q = document.getElementById('qr'); if (q) q.innerHTML = svg; });
  paintTeamsWall([]);
  music('lobby');
  later(() => say(teams.length ? `${teams.length} teams are in. Who else is playing?` : 'Grab a phone and scan the code to join!'), 900);
  const startQuiz = async () => {
    if (!teams.length && !confirm('No teams have joined yet. Start anyway?')) return;
    prevScores = Object.fromEntries(teams.map((t) => [t.id, t.score]));
    await rpc('host_next', { p: H.pass, gid: game.id }).then((g) => { game = g; render(); }).catch((e) => toast(e.message));
  };
  primary = startQuiz;
  controls([['End game', endGame, 'ghost small'], ['Start quiz ▶', startQuiz]]);
}

function paintTeamsWall(freshIds) {
  const el = document.getElementById('bubbles');
  if (!el) return;
  const seats = Math.max(expectedSeats(), teams.length);
  el.style.setProperty('--cols', Math.min(seats, seats > 8 ? Math.ceil(seats / 2) : 8));
  el.innerHTML = Array.from({ length: seats }, (_, i) => {
    const t = teams[i];
    if (!t) return `<div class="seat open"><span class="plus">+</span><small>Open seat</small></div>`;
    return `<div class="seat taken ${freshIds.includes(t.id) ? 'joined' : ''}" data-id="${t.id}" title="Click to remove"><span class="em">${t.emoji ? esc(t.emoji) : `<i class="initial">${esc((t.name.replace(/^team\s+/i, '')[0] || '?').toUpperCase())}</i>`}</span><b>${esc(t.name)}</b>${iniTag(t.name, 'blk')}</div>`;
  }).join('');
  const st = document.getElementById('seatStatus');
  if (st) st.textContent = teams.length ? `${teams.length} team${teams.length === 1 ? '' : 's'} in. Press Start when everyone is ready.` : 'Waiting for the first team to join…';
  el.querySelectorAll('.seat.taken').forEach((b) => (b.onclick = async () => {
    const t = teams.find((x) => x.id === b.dataset.id);
    if (t && confirm(`Remove ${t.name}?`)) { await rpc('host_remove_team', { p: H.pass, tid: t.id }); teamsW.refresh(); }
  }));
}

async function endGame() {
  if (!confirm('End this game for everyone?')) return;
  await rpc('host_set_phase', { p: H.pass, gid: game.id, ph: 'ended' });
  setupScreen(null);
}

// ---------------- Question
async function loadImage(id) {
  if (!id) return null;
  if (!imgCache[id]) imgCache[id] = rpc('host_get_image', { p: H.pass, iid: id }).catch(() => null);
  return imgCache[id];
}

// Host-only: the right answer for the current question, from the host's own question list.
let allQs = null;
async function showAnswer(q) {
  clearSecret();
  if (!allQs) allQs = await rpc('host_list_questions', { p: H.pass }).catch(() => null);
  const hit = (allQs || []).find((x) => x.text === q.text && (x.category === q.category || !q.category));
  if (!hit || !game || game.phase !== 'question') return;
  const i = hit.correct;
  const c = (hit.choices || [])[i];
  if (c == null) return;
  setSecret('Answer', `<span class="hs-shape ${SHAPES[i]?.cls || ''}">${SHAPES[i]?.svg || ''}</span>${esc(c)}`);
}

function renderQuestion() {
  const q = game.question || {};
  if (game.q_index === 0 || !Object.keys(prevScores).length) prevScores = Object.fromEntries(teams.map((t) => [t.id, t.score]));
  locked = new Set();
  sfx('lockReset');
  const mult = q.mult || 1;
  H.stage.innerHTML = `
    <div class="q-wrap" id="qwrap">
      <div class="q-head">
        <div class="q-meta">${badge(themeFor(q), 'sm')} ${esc(q.category)} · Question ${q.n} of ${q.total}</div>
        <div class="q-meta ${mult > 1 ? 'mult' : ''}">${mult > 1 ? `×${mult} · ` : ''}${(q.points || 1000).toLocaleString()} pts</div>
      </div>
      <div class="q-text pop">${esc(q.text)}</div>
      <div class="q-mid" id="qmid"></div>
      <div id="qbottom"></div>
    </div>
    <div id="intro" class="hidden intro-overlay"></div>`;
  if (q.image_id) loadImage(q.image_id);
  showAnswer(q);
  primary = () => doReveal(true);
  controls([['Skip to answer ⏭', () => doReveal(true), 'ghost small']]);
}

function setSub(s) {
  if (s === sub) return false;
  sub = s;
  return true;
}

function tickQuestion() {
  const q = game.question || {};
  const mult = q.mult || 1;
  const t = now();
  const start = ts(game.q_starts_at);
  const end = ts(game.q_ends_at);
  const mid = document.getElementById('qmid');
  const bottom = document.getElementById('qbottom');
  const intro = document.getElementById('intro');
  if (!mid) return;

  if (q.new_round && t < start - 5500) {
    if (setSub('intro')) {
      intro.classList.remove('hidden');
      const th = themeFor(q);
      intro.innerHTML = `<div class="intro-deco"></div><div class="round-intro"><div class="r">Round ${q.round}</div><span class="ico">${badge(th, 'xl')}</span><h1>${esc(q.category)}</h1></div><div class="burst"></div>`;
      stopMusic();
      sfx('whoosh');
      if (th === 'islamic') later(() => sfx('reveal'), 380); // calm entrance for the Islamic round
      else later(() => { sfx('stamp'); sfx('reveal'); H.stage.classList.add('shake'); later(() => H.stage.classList.remove('shake'), 500); }, 380);
      later(() => say(pick('round', [`Round ${q.round}: ${q.category}! Phones at the ready.`, `Here comes round ${q.round}: ${q.category}!`, `Round ${q.round}. ${q.category}. Let's go!`])), 900);
    }
    return;
  }
  if (t < start) {
    const n = Math.ceil((start - t) / 1000);
    if (setSub('ready')) {
      intro.classList.add('hidden');
      stopMusic();
      mid.innerHTML = `<div></div><div class="getready" id="gr"></div><div></div>`;
      if (mult > 1) {
        const tw = document.createElement('div');
        tw.className = 'twist-stamp';
        tw.innerHTML = `<div class="ts-x">×${mult}</div><div class="ts-t">${mult === 3 ? 'Final showdown · triple points!' : 'Double points!'}</div>`;
        mid.appendChild(tw);
        sfx('drumroll');
        later(() => { sfx('stamp'); sfx('crowd'); H.stage.classList.add('shake'); confetti(1400, 60); later(() => H.stage.classList.remove('shake'), 500); }, 2000);
        later(() => say(mult === 3 ? 'Final question! Triple points! Anything can happen!' : pick('double', ['Double points! This one counts twice!', 'Ooh, double points on this one!', 'Double points! Time to catch up!'])), 2200);
      }
      bottom.innerHTML = `<div class="timebar"><i id="tb"></i></div>`;
      lastSecond = -1;
    }
    if (n !== lastSecond) {
      lastSecond = n;
      const gr = document.getElementById('gr');
      if (gr) gr.innerHTML = `<span class="n" style="--k:${n}">${n}</span><small>${n <= 3 ? pick('ready', ['Fingers ready…', 'Eyes on the screen…', 'Here it comes…']) : 'Get ready!'}</small>`;
      if (n <= 3) sfx('beep');
    }
    const tb = document.getElementById('tb');
    if (tb) tb.style.width = `${Math.max(0, 100 - ((start - t) / 5500) * 100)}%`;
    return;
  }
  if (game.phase !== 'question') return;
  if (setSub('live')) {
    intro.classList.add('hidden');
    sfx('go');
    music(THEMES[themeFor(q)].music);
    mid.innerHTML = `
      <div class="ring" id="ring"><svg viewBox="0 0 120 120"><circle class="track" cx="60" cy="60" r="54"/><circle class="bar" id="ringBar" cx="60" cy="60" r="54" stroke-dasharray="339.3" stroke-dashoffset="0"/></svg><div class="num" id="ringNum"></div></div>
      <div class="q-img ${q.image_id ? '' : 'placeholder'}" id="qimg">${q.image_id ? '' : badge(themeFor(q), 'xl')}</div>
      <div class="count-box"><div class="big" id="ansCount">0</div><small>of <span id="teamCount">${teams.length}</span> answered</small></div>`;
    bottom.innerHTML = `<div class="lockstrip">${teams.map((t) => `<span class="lk ${locked.has(t.name) ? 'in' : ''}" data-name="${esc(t.name)}">${t.emoji ? esc(t.emoji) : esc((t.name.replace(/^team\s+/i, '')[0] || '?').toUpperCase())}<i>${esc(t.name)}</i></span>`).join('')}</div><div class="answers" id="answers">${(q.choices || []).map((c, i) => `
      <div class="answer ${SHAPES[i].cls}"><span class="shape">${SHAPES[i].svg}</span><span class="txt">${esc(c)}</span><span class="tick">✔</span></div>`).join('')}</div>`;
    if (q.image_id) loadImage(q.image_id).then((src) => { const el = document.getElementById('qimg'); if (el && src) el.innerHTML = `<img src="${src}" alt="" />`; });
    lastSecond = -1;
  }
  const left = Math.max(0, end - t);
  const total = (q.time_limit || 20) * 1000;
  const secs = Math.ceil(left / 1000);
  const bar = document.getElementById('ringBar');
  if (bar) bar.setAttribute('stroke-dashoffset', String(339.3 * (1 - left / total)));
  const ring = document.getElementById('ring');
  if (ring) ring.classList.toggle('hurry', secs <= 5);
  document.body.classList.toggle('hurry', secs <= 5 && secs > 0);
  if (secs !== lastSecond) {
    lastSecond = secs;
    const num = document.getElementById('ringNum');
    if (num) num.textContent = secs;
    if (secs <= 5 && secs > 0) { sfx('tickBig'); sfx('heartbeat'); }
    if (secs === 5 && left > 0 && game.answer_count < teams.length) say('Five seconds!', { ms: 1800 });
  }
  const ac = document.getElementById('ansCount');
  if (ac && ac.textContent !== String(game.answer_count)) {
    ac.textContent = game.answer_count;
    ac.classList.remove('bump'); void ac.offsetWidth; ac.classList.add('bump');
    // Light any chips whose phone signal didn't arrive.
    const qi = game.q_index;
    rpc('host_answered', { p: H.pass, gid: game.id }).then((names) => {
      if (!game || game.q_index !== qi) return;
      (names || []).forEach((n) => onLive('lock', { name: n }));
    }).catch(() => {});
  }
  const allIn = teams.length > 0 && game.answer_count >= teams.length;
  if (allIn && left > 0 && revealedFor !== game.q_index) say(pick('allin', ["Everyone's locked in!", 'All answers are in!', 'Speedy! Everyone has answered.']), { ms: 2000 });
  if (left <= 0 || allIn) doReveal(left > 0);
}

async function doReveal(early = false) {
  if (!game || game.phase !== 'question' || revealedFor === game.q_index) return;
  revealedFor = game.q_index;
  stopMusic(0.15);
  document.body.classList.remove('hurry');
  if (!early) {
    sfx('timeup');
    const st = document.createElement('div');
    st.className = 'time-stamp';
    st.textContent = "Time's up!";
    H.stage.appendChild(st);
    H.stage.classList.add('shake');
    setTimeout(() => H.stage.classList.remove('shake'), 500);
  }
  try {
    const g = await rpc('host_reveal', { p: H.pass, gid: game.id });
    game = g;
    await teamsW.refresh();
    render();
  } catch (e) {
    revealedFor = -1;
    toast(e.message);
  }
}

// ---------------- Reveal
function renderReveal() {
  const q = game.question || {};
  const counts = q.counts || [];
  const choices = q.choices || [];
  // Read team results lazily: the reveal can render a moment before the refreshed team list lands.
  const R = () => teams.filter((t) => t.last_correct);
  const fastest = q.fastest;
  teamsW && teamsW.refresh();
  H.stage.innerHTML = `
    <div class="q-wrap">
      <div class="q-head"><div class="q-meta">${badge(themeFor(q), 'sm')} ${esc(q.category)} · Question ${q.n} of ${q.total}</div><div class="q-meta">${game.answer_count} answered</div></div>
      <div class="q-text">${esc(q.text)}</div>
      <div class="q-mid"><div></div><div class="q-img" id="qimg"></div><div></div></div>
      <div>
        <div class="rightstrip" id="rightstrip"></div>
        <div class="answers suspense" id="answers">${choices.map((c, i) => `
          <div class="answer ${SHAPES[i].cls}" data-i="${i}"><span class="shape">${SHAPES[i].svg}</span><span class="txt">${esc(c)}</span><span class="tick">✔</span><span class="cnt">${counts[i] ?? 0}</span></div>`).join('')}</div>
      </div>
    </div>`;
  if (q.image_id) loadImage(q.image_id).then((src) => { const el = document.getElementById('qimg'); if (el && src) el.innerHTML = `<img src="${src}" alt="" />`; });
  const tiles = [...H.stage.querySelectorAll('#answers .answer')];
  const wrong = shuffle(tiles.filter((t) => +t.dataset.i !== q.correct));
  // Suspense: drumroll, wrong answers drop away one by one, then the right one bursts in.
  sfx('drumroll');
  wrong.forEach((t, k) => later(() => { t.classList.add('out'); sfx('thunk'); }, 500 + k * 420));
  const hit = 500 + wrong.length * 420 + 450;
  later(() => {
    const ans = document.getElementById('answers');
    if (!ans) return;
    ans.classList.remove('suspense');
    ans.classList.add('revealed');
    tiles.forEach((t) => t.classList.toggle('right', +t.dataset.i === q.correct));
    sfx('correct');
    const right = R();
    if (right.length && right.length === teams.length) { confetti(3000, 160); sfx('crowd'); }
    else if (!right.length && teams.length) later(() => sfx('sad'), 300);
  }, hit);
  later(() => {
    const rs = document.getElementById('rightstrip');
    if (!rs) return;
    const right = R();
    if (!right.length) { rs.innerHTML = '<span class="nobody">Nobody got this one!</span>'; return; }
    rs.innerHTML = right.map((t, k) => `<span class="rt" style="animation-delay:${k * 0.12}s">${t.emoji ? esc(t.emoji) + ' ' : ''}${esc(t.name)}${t.name === fastest ? `<b>${icon('bolt', 'inl')} fastest</b>` : ''}${t.last_bonus ? '<b>+250 comeback</b>' : ''}</span>`).join('');
    right.forEach((_, k) => later(() => sfx('lock'), k * 120));
  }, hit + 500);
  later(() => {
    const ans = choices[q.correct] || '';
    const right = R();
    let line;
    if (!teams.length) line = `The answer is ${ans}.`;
    else if (right.length === teams.length) line = pick('allright', [`Everybody got it! Masha-Allah!`, `A perfect round! Everyone said ${ans}.`, `Too easy? Everyone got it!`]);
    else if (!right.length) line = pick('none', [`Nobody?! It was ${ans}.`, `Ooh, tricky! The answer was ${ans}.`, `That one fooled everyone. It's ${ans}!`]);
    else line = `It's ${ans}! ${fastest ? pick('fast', [`Fastest finger: ${fastest}!`, `${fastest} was quickest!`, `Speed award goes to ${fastest}!`]) : ''}`;
    say(line);
  }, hit + 700);
  const goBoard = async () => {
    await rpc('host_set_phase', { p: H.pass, gid: game.id, ph: 'leaderboard' }).then((g) => { game = g; render(); }).catch((e) => toast(e.message));
  };
  primary = goBoard;
  controls([['Scores ▶', goBoard]]);
}

// ---------------- Leaderboard
function renderBoard() {
  const sorted = [...teams].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  const before = [...teams].sort((a, b) => (prevScores[b.id] ?? 0) - (prevScores[a.id] ?? 0) || a.name.localeCompare(b.name));
  const prevRank = Object.fromEntries(before.map((t, i) => [t.id, i]));
  const compRank = (score, key) => teams.filter((x) => (key === 'prev' ? prevScores[x.id] ?? 0 : x.score) > score).length;
  const max = Math.max(1, ...sorted.map((t) => t.score));
  const last = game.q_index + 1 >= game.q_total;
  const shown = sorted.slice(0, 10);
  H.stage.className = 'stage';
  H.stage.innerHTML = `
    <div class="board">
      <h1 class="pop">${last ? 'Final scores… almost!' : 'Scoreboard'}</h1>
      <div id="rows">${shown.map((t, i) => {
        const moved = game.q_index > 0 ? compRank(prevScores[t.id] ?? 0, 'prev') - compRank(t.score, 'now') : 0;
        return `
        <div class="row ${i === 0 ? 'lead' : ''}" data-id="${t.id}" data-from="${Math.min(prevRank[t.id] ?? i, 9)}">
          <div class="rk">${i + 1}</div>
          <div class="barwrap"><div class="barfill" data-to="${Math.max(6, (t.score / max) * 100)}" style="width:${Math.max(6, ((prevScores[t.id] ?? 0) / max) * 100)}%"></div>
            <div class="bar-label"><span class="nm">${t.emoji ? esc(t.emoji) + ' ' : ''}${esc(t.name)}${iniTag(t.name)}</span>${t.last_points ? `<span class="gain">+${(t.last_points + (t.last_bonus || 0)).toLocaleString()}</span>` : ''}${t.streak >= 2 ? `<span class="gain fire">${icon('flame', 'inl')}${t.streak}</span>` : ''}</div></div>
          <div class="mv ${moved > 0 ? 'up' : ''}">${moved > 0 ? '▲' + moved : ''}</div>
          <div class="sc" data-from="${prevScores[t.id] ?? 0}" data-to="${t.score}">${(prevScores[t.id] ?? 0).toLocaleString()}</div>
        </div>`;
      }).join('')}</div>
    </div>`;
  sfx('whoosh');
  music('lobby');
  // Start each row where it was ranked before, then slide everyone into the new order.
  const rows = [...H.stage.querySelectorAll('.row')];
  const tops = rows.map((r) => r.offsetTop);
  let anyMove = false;
  rows.forEach((r, i) => {
    const from = +r.dataset.from;
    const dy = (tops[from] ?? tops[tops.length - 1] + 80) - tops[i];
    if (dy) anyMove = true;
    r.style.transform = `translateY(${dy}px)`;
  });
  later(() => {
    H.stage.querySelectorAll('.barfill').forEach((b) => (b.style.width = b.dataset.to + '%'));
    H.stage.querySelectorAll('.sc').forEach((s) => countUp(s, +s.dataset.from, +s.dataset.to, 1000));
  }, 350);
  later(() => {
    rows.forEach((r) => { r.classList.add('moving'); r.style.transform = ''; });
    if (anyMove) sfx('swap');
  }, 1500);
  later(() => H.stage.querySelectorAll('.mv').forEach((m) => m.classList.add('show')), 2400);
  later(() => {
    const leader = sorted[0];
    if (!leader) return;
    const climbers = sorted.map((t, i) => [t, (prevRank[t.id] ?? i) - i]).sort((a, b) => b[1] - a[1]);
    let line;
    if (last) line = pick('lastq', ['One question left. Anything can happen!', `Last question! Can anyone catch ${leader.name}?`]);
    else if (lastLeader && lastLeader !== leader.id && game.q_index > 0) line = pick('newlead', [`${leader.name} takes the lead!`, `New leader! It's ${leader.name}!`]);
    else if (climbers[0] && climbers[0][1] >= 2) line = pick('climb', [`${climbers[0][0].name} jumps up ${climbers[0][1]} places!`, `Look at ${climbers[0][0].name} go! Up ${climbers[0][1]} places!`]);
    else line = pick('stay', [`${leader.name} is still on top.`, `${leader.name} leads. Who can catch them?`, `Still ${leader.name} in first. Keep going!`]);
    lastLeader = leader.id;
    say(line);
  }, 2600);
  const next = async () => {
    prevScores = Object.fromEntries(teams.map((t) => [t.id, t.score]));
    await rpc('host_next', { p: H.pass, gid: game.id }).then((g) => { game = g; render(); }).catch((e) => toast(e.message));
  };
  primary = next;
  controls([['End game', endGame, 'ghost small'], [last ? `Final podium ${icon('trophy', 'inl')}` : 'Next question ▶', next]]);
}

// ---------------- Podium
function renderPodium() {
  const sorted = [...teams].sort((a, b) => b.score - a.score);
  const pod = (t, p) => t ? `<div class="pod p${p}" id="pod${p}"><div class="who">${p === 1 ? icon('crown', 'crown') : ''}<span class="em">${esc(t.emoji)}</span>${esc(t.name)}${iniTag(t.name, 'blk')}<small>${t.score.toLocaleString()} pts</small></div><div class="block">${p}</div></div>` : '';
  H.stage.innerHTML = `
    <div class="podium-wrap">
      <h1 class="pop">And the winners are…</h1>
      <div class="podium">${pod(sorted[1], 2)}${pod(sorted[0], 1)}${pod(sorted[2], 3)}</div>
      <div class="rest" id="rest">${sorted.slice(3).map((t, i) => `<span>${i + 4}. ${esc(t.emoji)} ${esc(t.name)}${iniTag(t.name)} · ${t.score.toLocaleString()}</span>`).join('')}</div>
    </div>`;
  stopMusic();
  const reveal = (id) => { const el = document.getElementById(id); if (el) el.classList.add('show'); };
  say('And the winners are…', { ms: 1600 });
  later(() => { reveal('pod3'); sfx('stamp'); sfx('crowd'); if (sorted[2]) say(`In third place: ${sorted[2].name}!`); }, 1500);
  later(() => { reveal('pod2'); sfx('stamp'); sfx('crowd'); if (sorted[1]) say(`Second place: ${sorted[1].name}!`); }, 3600);
  later(() => { sfx('drumroll'); say('And the champions are…', { ms: 2000 }); }, 5600);
  later(() => { reveal('pod1'); sfx('fanfare'); sfx('crowd'); confetti(7000, 300); if (sorted[0]) say(`${sorted[0].name}! Congratulations!`); }, 7800);
  later(() => { reveal('rest'); music('lobby'); }, 9800);
  primary = null;
  controls([['End game', endGame, 'ghost small'], ['New game', async () => { await rpc('host_set_phase', { p: H.pass, gid: game.id, ph: 'ended' }); setupScreen(null); }, 'sage']]);
}

// ---------------- Frame loop
function loop() {
  cancelAnimationFrame(raf);
  const f = () => {
    try { if (game && game.phase === 'question') tickQuestion(); } catch (e) { console.error(e); }
    raf = requestAnimationFrame(f);
  };
  raf = requestAnimationFrame(f);
}
