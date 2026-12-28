// Team builder: key in names, drag them into teams (usually one adult + one kid), name the teams,
// then show them on the big screen. Saved on this laptop only (localStorage).
// Teams still type their own name on their phone when they join the quiz.
import { icon } from '../icons.js';
import { esc } from '../api.js';
import { music, sfx } from '../audio.js';
import { toast } from '../fx.js';
import { iniTag } from '../teamtags.js';

const KEY = 'fn_teams_v1';
const FUN = ['Team Kopi & Kaya', 'Team Nasi Goreng', 'Team Roti Prata', 'Team Teh Tarik', 'Team Durian Dynamite', 'Team Satay Stars', 'Team Ice Milo', 'Team Ondeh Ondeh', 'Team Kueh Lapis', 'Team Milo Dinosaur'];

// Example line-up for "Load family list". Replace with your own family (numbers are kids' ages).
const FAMILY = {
  people: [['Alex'], ['Mia', 6], ['Sam'], ['Noah', 9], ['Aunty Mei'], ['Zara', 11], ['Grandpa Leo'], ['Ravi', 4]],
  teams: [['Alex', 'Mia'], ['Sam', 'Noah'], ['Aunty Mei', 'Zara'], ['Grandpa Leo', 'Ravi']],
};

let H;
let st = JSON.parse(localStorage.getItem(KEY) || 'null') || { people: [], teams: [] };
let selected = null; // tap-to-move fallback
const uid = () => Math.random().toString(36).slice(2, 9);
const save = () => localStorage.setItem(KEY, JSON.stringify(st));

export function show(host) {
  H = host;
  edit();
}

const EMOJI_SET = ['🦁', '🐯', '🦊', '🐼', '🐨', '🐵', '🦄', '🐢', '🐙', '🦋', '🐝', '🦖', '🐬', '🦉', '🐧', '🐸', '🌴', '🌺', '🍍', '🥭', '🍉', '🌙', '⭐', '⚽', '🎮', '🎨', '🚀', '👑', '💎', '🔥'];

function chip(p) {
  return `<span class="chip ${p.kid ? 'kid' : ''} ${selected === p.id ? 'dragging' : ''}" draggable="true" data-p="${p.id}"><button class="emo" data-emo="p:${p.id}" title="Pick an emoji">${p.emoji ? esc(p.emoji) : '＋'}</button>${esc(p.name)}${p.age ? `<span class="age">${p.age}</span>` : ''}<button class="x" data-rm="${p.id}" title="Remove">×</button></span>`;
}

// Small emoji picker that opens next to the clicked button.
function pickEmoji(anchor, current, onPick) {
  document.querySelector('.emo-pop')?.remove();
  const pop = document.createElement('div');
  pop.className = 'emo-pop card';
  pop.innerHTML = EMOJI_SET.map((e) => `<button class="${e === current ? 'on' : ''}">${e}</button>`).join('') + '<button class="none">No emoji</button>';
  document.body.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.left = Math.min(innerWidth - 280, Math.max(8, r.left)) + 'px';
  pop.style.top = Math.min(innerHeight - 260, r.bottom + 6) + 'px';
  pop.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    onPick(b.classList.contains('none') ? '' : b.textContent);
    pop.remove();
  };
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('click', off); } }), 0);
}

function edit() {
  H.onKey = null;
  H.stage.className = 'stage scroll';
  const inTeam = new Set(st.teams.flatMap((t) => t.members));
  const pool = st.people.filter((p) => !inTeam.has(p.id));
  const byId = Object.fromEntries(st.people.map((p) => [p.id, p]));
  H.stage.innerHTML = `
    <div class="tb">
      <h2 style="font-size:2.2rem;margin-bottom:10px">${icon('people', 'h')} Team builder</h2>
      <div class="tb-top">
        <input class="input" id="nm" placeholder="Type a name, press Enter" style="width:240px" />
        <input class="input" id="age" type="number" placeholder="Kid's age" style="width:120px" />
        <button class="btn small" id="addp">Add person</button>
        <button class="btn small sage" id="addt">+ Team</button>
        <button class="btn small ghost" id="auto">Auto-pair adult + kid</button>
        <button class="btn small ghost" id="fam">Load family list</button>
        <button class="btn small ghost" id="clear">Clear</button>
        <span style="flex:1"></span>
        <button class="btn small" id="showbig">Show on screen ▶</button>
      </div>
      <div class="card pool" data-drop="pool">${pool.map(chip).join('') || `<span style="opacity:.6">${st.people.length ? 'Everyone is in a team. Drag a name here to take them out.' : 'Type names above, or press Load family list.'}</span>`}</div>
      <div class="tgrid">${st.teams.map((t) => `
        <div class="card tcard" data-drop="${t.id}">
          <div style="display:flex;gap:6px;align-items:center"><button class="emo big" data-emo="t:${t.id}" title="Pick a team emoji">${t.emoji ? esc(t.emoji) : '＋'}</button><input value="${esc(t.name)}" data-name="${t.id}" /><button class="x" data-del="${t.id}" title="Delete team" style="background:none;border:0;color:var(--peach);font-size:1.2rem;cursor:pointer">🗑</button></div>
          <div class="members">${t.members.map((id) => byId[id]).filter(Boolean).map(chip).join('')}</div>
        </div>`).join('')}</div>
      <p style="opacity:.6;font-size:.9rem;margin-top:14px">Drag names between boxes, or tap a name then tap a team. Click a team name to rename it. Saved on this laptop.</p>
    </div>`;
  wire();
}

function moveTo(pid, target) {
  st.teams.forEach((t) => (t.members = t.members.filter((m) => m !== pid)));
  if (target !== 'pool') st.teams.find((t) => t.id === target)?.members.push(pid);
  save();
  sfx('tap');
  selected = null;
  edit();
}

function wire() {
  const addPerson = () => {
    const nm = document.getElementById('nm');
    const age = +document.getElementById('age').value || null;
    if (!nm.value.trim()) return;
    st.people.push({ id: uid(), name: nm.value.trim(), kid: !!age && age < 18, age, emoji: '' });
    save();
    edit();
    document.getElementById('nm').focus();
  };
  document.getElementById('addp').onclick = addPerson;
  document.getElementById('nm').onkeydown = (e) => { if (e.key === 'Enter') addPerson(); };
  document.getElementById('age').onkeydown = (e) => { if (e.key === 'Enter') addPerson(); };
  document.getElementById('addt').onclick = () => {
    const used = new Set(st.teams.map((t) => t.name));
    st.teams.push({ id: uid(), name: FUN.find((f) => !used.has(f)) || `Team ${st.teams.length + 1}`, members: [] });
    save();
    edit();
  };
  document.getElementById('auto').onclick = () => {
    const kids = st.people.filter((p) => p.kid).sort(() => Math.random() - 0.5);
    const adults = st.people.filter((p) => !p.kid).sort(() => Math.random() - 0.5);
    const n = Math.max(kids.length, Math.ceil(adults.length / 2), 1);
    st.teams = Array.from({ length: n }, (_, i) => ({ id: uid(), name: st.teams[i]?.name || FUN[i % FUN.length], members: [] }));
    kids.forEach((k, i) => st.teams[i % n].members.push(k.id));
    adults.forEach((a, i) => st.teams[i % n].members.push(a.id));
    save();
    edit();
    toast('Shuffled! Drag to adjust.');
  };
  document.getElementById('fam').onclick = () => {
    if (st.people.length && !confirm('Replace the current list with the family list from the note?')) return;
    const people = FAMILY.people.map(([name, age]) => ({ id: uid(), name, kid: !!age, age: age || null, emoji: '' }));
    const find = (n) => people.find((p) => p.name === n).id;
    st = { people, teams: FAMILY.teams.map((m, i) => ({ id: uid(), name: FUN[i % FUN.length], members: m.map(find) })) };
    save();
    edit();
  };
  document.getElementById('clear').onclick = () => { if (confirm('Clear all people and teams?')) { st = { people: [], teams: [] }; save(); edit(); } };
  document.getElementById('showbig').onclick = big;

  H.stage.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = (e) => {
    e.stopPropagation();
    st.people = st.people.filter((p) => p.id !== b.dataset.rm);
    st.teams.forEach((t) => (t.members = t.members.filter((m) => m !== b.dataset.rm)));
    save();
    edit();
  }));
  H.stage.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { st.teams = st.teams.filter((t) => t.id !== b.dataset.del); save(); edit(); }));
  H.stage.querySelectorAll('[data-name]').forEach((i) => (i.onchange = () => { st.teams.find((t) => t.id === i.dataset.name).name = i.value.trim() || 'Team'; save(); }));

  H.stage.querySelectorAll('[data-emo]').forEach((b) => (b.onclick = (e) => {
    e.stopPropagation();
    const [kind, id] = b.dataset.emo.split(':');
    const obj = kind === 'p' ? st.people.find((p) => p.id === id) : st.teams.find((t) => t.id === id);
    pickEmoji(b, obj.emoji, (emo) => { obj.emoji = emo; save(); edit(); });
  }));

  // Drag and drop (mouse) + tap-to-move (touch)
  H.stage.querySelectorAll('.chip').forEach((c) => {
    c.ondragstart = (e) => { e.dataTransfer.setData('text/plain', c.dataset.p); c.classList.add('dragging'); };
    c.ondragend = () => c.classList.remove('dragging');
    c.onclick = (e) => { e.stopPropagation(); selected = selected === c.dataset.p ? null : c.dataset.p; edit(); };
  });
  H.stage.querySelectorAll('[data-drop]').forEach((d) => {
    d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); };
    d.ondragleave = () => d.classList.remove('over');
    d.ondrop = (e) => { e.preventDefault(); moveTo(e.dataTransfer.getData('text/plain'), d.dataset.drop); };
    d.onclick = (e) => { if (selected && !e.target.matches('input, button')) moveTo(selected, d.dataset.drop); };
  });
}

function big() {
  const byId = Object.fromEntries(st.people.map((p) => [p.id, p]));
  H.stage.className = 'stage';
  H.stage.innerHTML = `
    <h1 class="hero-title pop" style="font-size:clamp(2rem,4.5vw,4.5rem)">Tonight's <span>teams</span></h1>
    <div class="tb-show">${st.teams.map((t, i) => `
      <div class="card tcard" style="animation-delay:${i * 0.12}s"><h3>${t.emoji ? esc(t.emoji) + ' ' : ''}${esc(t.name)}${iniTag(t.name)}</h3>
        ${t.members.map((id) => byId[id]).filter(Boolean).map((p) => `<div class="mem">${p.emoji ? esc(p.emoji) + ' ' : ''}${esc(p.name)}</div>`).join('')}</div>`).join('')}
    </div>
    <div class="controls"><button class="btn ghost small" id="back">◀ Edit teams</button></div>`;
  st.teams.forEach((_, i) => setTimeout(() => sfx('pop'), i * 120));
  music('lobby');
  document.getElementById('back').onclick = edit;
  H.onKey = (e) => { if (e.key === 'Escape') { edit(); return true; } return false; };
}
