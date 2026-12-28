// Picture guess (Who / What / Where / When, or a custom question). Host-only: photos never go to phones.
// Photos start hidden behind tiles (or a heavy blur) and are revealed step by step. A photo can also carry
// masks the host drew over a person or object (Edit picture); those are revealed one by one instead.
import { icon } from '../icons.js';
import { rpc, esc, sb } from '../api.js';
import { music, sfx } from '../audio.js';
import { confetti, toast, resizeImage } from '../fx.js';
import { setSecret, clearSecret } from './secret.js';

const KINDS = ['Who', 'What', 'Where', 'When', 'Custom'];
const KIND_ICON = { Who: 'who', What: 'what', Where: 'where', When: 'when', Custom: 'custom' };
function prompt(p) {
  const ic = icon(KIND_ICON[p.kind] || 'question', 'pg-ic');
  if (p.kind === 'Custom') return `${ic}<span class="pg-custom">${esc(p.question || 'Guess this!')}</span>`;
  if (p.kind === 'When') return `${ic}<span>When</span> was this?`;
  return `${ic}<span>${esc(p.kind || 'Who')}</span> is this?`;
}

let H;
let pics = [];
let idx = 0;
let mode = localStorage.getItem('fn_pg_mode') || 'tiles';
let step = 0;
let order = [];
let shownAnswer = false;
let hasMasks = false;
let teams = [];
const COLS = 6;
const ROWS = 4;
const BLUR = [42, 30, 20, 12, 6, 2, 0];
const MARKS = ['?', '', '', '?', '', '', '', '?'];
const cache = {};

export async function show(host) {
  H = host;
  pics = await rpc('host_list_pictures', { p: H.pass });
  loadTeams();
  if (pics.length) present(0); else manage();
}

async function loadTeams() {
  const g = await rpc('host_current_game', { p: H.pass }).catch(() => null);
  if (!g || !g.id) { teams = []; return; }
  const { data } = await sb.from('teams').select('*').eq('game_id', g.id).order('joined_at');
  teams = data || [];
  paintTeams();
}
function paintTeams() {
  const el = document.getElementById('award');
  if (!el) return;
  el.innerHTML = teams.length
    ? teams.map((t) => `<button data-t="${t.id}"><span>${esc(t.emoji)} ${esc(t.name)}</span><b>${t.score} · +500</b></button>`).join('')
    : '<p style="opacity:.6;font-size:.9rem">Teams appear here once they join the quiz. You can also just keep score by voice.</p>';
  el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = async () => {
    const s = await rpc('host_add_points', { p: H.pass, tid: b.dataset.t, delta: 500 });
    const t = teams.find((x) => x.id === b.dataset.t);
    t.score = s;
    sfx('correct');
    toast(`+500 for ${t.name}`);
    paintTeams();
  }));
}

const img = (id) => (cache[id] ||= rpc('host_get_image', { p: H.pass, iid: id }));

function present(i) {
  idx = (i + pics.length) % pics.length;
  step = 0;
  shownAnswer = false;
  order = [...Array(COLS * ROWS).keys()].sort(() => Math.random() - 0.5);
  const p = pics[idx];
  hasMasks = (p.masks || []).length > 0;
  setSecret('Answer', esc(p.answer || '(no answer set)'), p.kind === 'Custom' && p.question ? p.question : '');
  H.stage.className = 'stage';
  H.stage.innerHTML = `
    <div class="pg">
      <div>
        <div class="pg-kind pop" style="margin-bottom:2vh">${prompt(p)}</div>
        <div class="pg-frame" id="pgframe"><div class="pg-pic" id="pgpic"><img id="pgimg" alt="" style="${!hasMasks && mode === 'blur' ? `filter:blur(${BLUR[0]}px)` : ''}" />${(p.masks || []).map((m) => maskHtml(m)).join('')}</div>
          ${!hasMasks && mode === 'tiles' ? `<div class="pg-tiles" style="grid-template-columns:repeat(${COLS},1fr);grid-template-rows:repeat(${ROWS},1fr)">${order.map((_, k) => `<div class="pg-tile" data-k="${k}">${MARKS[k % MARKS.length]}</div>`).join('')}</div>` : ''}
        </div>
      </div>
      <div class="side">
        <div class="label">Picture ${idx + 1} of ${pics.length}</div>
        <div id="ans"></div>
        <button class="btn" id="more">${hasMasks ? 'Reveal next mask' : 'Reveal more'} (Space)</button>
        ${hasMasks ? '<button class="btn ghost small" id="allMasks">Reveal all masks</button>' : ''}
        <button class="btn sage" id="showAns">Show answer (A)</button>
        <div style="display:flex;gap:8px"><button class="btn ghost small" id="prev">◀ Prev</button><button class="btn ghost small" id="next">Next ▶</button></div>
        <div style="display:flex;gap:8px">${hasMasks ? '' : `<button class="btn ghost small" id="mode">Mask: ${mode === 'tiles' ? 'Tiles' : 'Blur'}</button>`}<button class="btn ghost small" id="mng">Manage photos</button></div>
        <div class="label" data-host>Award points</div>
        <div class="team-award" id="award" data-host></div>
      </div>
    </div>`;
  img(p.image_id).then((src) => { const el = document.getElementById('pgimg'); if (el) { el.onload = () => fitPic('pgframe', 'pgpic', el); el.src = src || ''; } });
  document.getElementById('more').onclick = more;
  const am = document.getElementById('allMasks');
  if (am) am.onclick = () => { H.stage.querySelectorAll('.pg-mask').forEach((m) => m.classList.add('gone')); sfx('whoosh'); };
  document.getElementById('showAns').onclick = answer;
  document.getElementById('prev').onclick = () => present(idx - 1);
  document.getElementById('next').onclick = () => present(idx + 1);
  const md = document.getElementById('mode');
  if (md) md.onclick = () => { mode = mode === 'tiles' ? 'blur' : 'tiles'; localStorage.setItem('fn_pg_mode', mode); present(idx); };
  document.getElementById('mng').onclick = manage;
  H.onKey = (e) => {
    if (e.key === ' ' || e.key === 'Enter') { more(); return true; }
    if (e.key === 'a' || e.key === 'A') { answer(); return true; }
    if (e.key === 'ArrowRight') { present(idx + 1); return true; }
    if (e.key === 'ArrowLeft') { present(idx - 1); return true; }
    return false;
  };
  paintTeams();
  music('lobby');
}

function more() {
  sfx('whoosh');
  if (hasMasks) {
    const next = H.stage.querySelector('.pg-mask:not(.gone)');
    if (next) next.classList.add('gone');
    return;
  }
  if (mode === 'tiles') {
    const per = 3;
    const tiles = H.stage.querySelectorAll('.pg-tile');
    for (let k = step * per; k < Math.min(tiles.length, (step + 1) * per); k++) tiles[order[k]].classList.add('gone');
    step++;
  } else {
    step = Math.min(BLUR.length - 1, step + 1);
    const el = document.getElementById('pgimg');
    if (el) el.style.filter = `blur(${BLUR[step]}px)`;
  }
}

function answer() {
  if (shownAnswer) return;
  shownAnswer = true;
  H.stage.querySelectorAll('.pg-tile, .pg-mask').forEach((t) => t.classList.add('gone'));
  const el = document.getElementById('pgimg');
  if (el) el.style.filter = 'none';
  const p = pics[idx];
  document.getElementById('ans').innerHTML = `<div class="pg-answer">${esc(p.answer || '…')}</div>`;
  sfx('reveal');
  confetti(2500, 120);
}

// ---------------- Manage photos
function manage() {
  H.onKey = null;
  clearSecret();
  H.stage.className = 'stage scroll';
  H.stage.innerHTML = `
    <div class="admin">
      <h2>${icon('picture', 'h')} Picture guess photos</h2>
      <p style="color:var(--peach);margin-top:0">Photos are resized in your browser and stored behind the host passcode. They never reach the phones. Delete them all after the party from the Questions page.</p>
      <div class="toolbar">
        <label class="btn sage small" style="display:inline-block">+ Add photos<input type="file" accept="image/*" multiple id="up" hidden /></label>
        ${pics.length ? '<button class="btn small" id="play">▶ Start picture guess</button>' : ''}
        <span id="busy" style="opacity:.7"></span>
      </div>
      <div class="qlist">${pics.map((p, i) => `
        <div class="card qitem" data-id="${p.id}">
          <img class="thumb" data-img="${p.image_id}" alt="" />
          <div class="pg-fields"><div class="grid3" style="grid-template-columns:120px 1fr 80px">
            <select class="input" data-f="kind">${KINDS.map((k) => `<option ${k === p.kind ? 'selected' : ''}>${k}</option>`).join('')}</select>
            <input class="input" data-f="answer" value="${esc(p.answer)}" placeholder="Answer, e.g. Uncle as a baby" />
            <input class="input" data-f="sort" type="number" value="${p.sort || i + 1}" title="Order" />
          </div>
          <input class="input pg-q" data-f="question" value="${esc(p.question || '')}" placeholder="Your question, e.g. How old was I here?" ${p.kind === 'Custom' ? '' : 'hidden'} /></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn small sage" data-edit="${p.id}">Edit picture${(p.masks || []).length ? ` (${p.masks.length} mask${p.masks.length > 1 ? 's' : ''})` : ''}</button><button class="btn small ghost" data-save="${p.id}">Save</button><button class="btn small danger" data-del="${p.id}">Delete</button></div>
        </div>`).join('') || '<p class="waiting">No photos yet. Add a few: a masked baby photo (Who), a kitchen close-up (What), a local landmark (Where), an old family photo (When), or write your own question (Custom).</p>'}
      </div>
    </div>`;
  H.stage.querySelectorAll('[data-img]').forEach((el) => img(el.dataset.img).then((s) => (el.src = s || '')));
  const play = document.getElementById('play');
  if (play) play.onclick = () => present(0);
  document.getElementById('up').onchange = async (e) => {
    const files = [...e.target.files];
    const busy = document.getElementById('busy');
    // New photos take their type + answer from the GAMES.md slots, in order.
    const content = await rpc('host_get_content', { p: H.pass }).catch(() => null);
    const slots = (content && content.pictures) || [];
    for (let i = 0; i < files.length; i++) {
      busy.textContent = `Uploading ${i + 1} of ${files.length}…`;
      try {
        const data = await resizeImage(files[i]);
        const iid = await rpc('host_save_image', { p: H.pass, data });
        const slot = slots[pics.length + i] || {};
        await rpc('host_upsert_picture', { p: H.pass, pic: { kind: slot.kind || 'Who', question: slot.question || '', answer: slot.answer || '', image_id: iid, sort: pics.length + i + 1 } });
      } catch (err) { toast(err.message); }
    }
    pics = await rpc('host_list_pictures', { p: H.pass });
    manage();
    toast('Photos added. Set the type and the answer for each.');
  };
  H.stage.querySelectorAll('[data-f=kind]').forEach((s) => (s.onchange = () => { const q = s.closest('[data-id]').querySelector('[data-f=question]'); q.hidden = s.value !== 'Custom'; if (!q.hidden) q.focus(); }));
  H.stage.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => editPicture(pics.find((x) => x.id === b.dataset.edit))));
  H.stage.querySelectorAll('[data-save]').forEach((b) => (b.onclick = async () => {
    const row = b.closest('[data-id]');
    const p = pics.find((x) => x.id === b.dataset.save);
    const val = (f) => row.querySelector(`[data-f=${f}]`).value;
    await rpc('host_upsert_picture', { p: H.pass, pic: { id: p.id, image_id: p.image_id, kind: val('kind'), question: val('question'), answer: val('answer'), sort: +val('sort') || 0 } });
    pics = await rpc('host_list_pictures', { p: H.pass });
    toast('Saved');
  }));
  H.stage.querySelectorAll('[data-del]').forEach((b) => (b.onclick = async () => {
    if (!confirm('Delete this photo?')) return;
    await rpc('host_delete_picture', { p: H.pass, pid: b.dataset.del });
    pics = await rpc('host_list_pictures', { p: H.pass });
    manage();
  }));
}


// ---------------- Masks (overlay data: x, y, w, h are fractions of the photo)
const COLORS = ['#10183d', '#ffc53d', '#3ddc97', '#4dabf7', '#ff6b6b', '#fffaf0'];
const pct = (v) => `${(v * 100).toFixed(3)}%`;
function maskHtml(m, sel) {
  const solid = m.fill !== 'blur';
  return `<div class="pg-mask ${m.shape === 'ellipse' ? 'ellipse' : 'rect'} ${solid ? 'solid' : 'blur'} ${sel ? 'sel' : ''}" data-m="${m.id}" role="img" aria-label="Mask"
    style="left:${pct(m.x)};top:${pct(m.y)};width:${pct(m.w)};height:${pct(m.h)};${solid ? `background:${m.color || COLORS[0]}` : ''}">${solid ? '<span>?</span>' : ''}${sel ? ['nw', 'ne', 'sw', 'se'].map((h) => `<i class="hd ${h}" data-h="${h}"></i>`).join('') : ''}</div>`;
}

// Size the photo box to the image's own shape inside its frame, so masks line up with the photo.
function fitPic(frameId, picId, im) {
  const frame = document.getElementById(frameId);
  const pic = document.getElementById(picId);
  if (!frame || !pic || !im.naturalWidth) return;
  const ratio = im.naturalWidth / im.naturalHeight;
  const go = () => {
    const bw = frame.clientWidth, bh = frame.clientHeight;
    let w = bw, h = bw / ratio;
    if (h > bh) { h = bh; w = bh * ratio; }
    Object.assign(pic.style, { width: w + 'px', height: h + 'px', left: (bw - w) / 2 + 'px', top: (bh - h) / 2 + 'px' });
  };
  go();
  if (!frame._ro) { frame._ro = new ResizeObserver(go); frame._ro.observe(frame); }
}

function editPicture(p) {
  clearSecret();
  let masks = JSON.parse(JSON.stringify(p.masks || []));
  let sel = null;
  let tool = 'rect';
  let fill = 'solid';
  let color = COLORS[0];
  const uid = () => Math.random().toString(36).slice(2, 9);
  H.stage.className = 'stage scroll';
  H.stage.innerHTML = `
    <div class="admin me">
      <h2>${icon('pencil', 'h')} Edit picture</h2>
      <p class="me-help">Drag on the photo to draw a mask over a person or object. Drag a mask to move it, drag a corner to resize, press Delete to remove it. Masks are revealed one by one during the game.</p>
      <div class="me-bar">
        <div class="seg" id="tool"><button data-v="rect">▭ Rectangle</button><button data-v="ellipse">◯ Ellipse</button></div>
        <div class="seg" id="fill"><button data-v="solid">Solid</button><button data-v="blur">Blur</button></div>
        <div class="sw" id="sw">${COLORS.map((c) => `<button data-c="${c}" style="background:${c}" title="Colour"></button>`).join('')}</div>
        <button class="btn small ghost" id="del">Delete mask</button>
        <button class="btn small ghost" id="clr">Clear all</button>
        <span class="grow"></span>
        <button class="btn small ghost" id="cancel">Cancel</button>
        <button class="btn small" id="save">Save masks</button>
      </div>
      <div class="me-wrap" id="meframe"><div class="pg-pic me-pic" id="mepic" role="img" aria-label="Photo. Drag to draw a mask"><img id="meimg" alt="" draggable="false" /><div class="me-layer" id="mlayer"></div></div></div>
      <p class="me-count" id="mcount"></p>
    </div>`;
  const pic = document.getElementById('mepic');
  const layer = document.getElementById('mlayer');
  const paintBar = () => {
    const cur = masks.find((m) => m.id === sel);
    const f = cur ? cur.fill : fill;
    const c = cur ? cur.color : color;
    document.querySelectorAll('#tool button').forEach((b) => b.classList.toggle('on', b.dataset.v === (cur ? cur.shape : tool)));
    document.querySelectorAll('#fill button').forEach((b) => b.classList.toggle('on', b.dataset.v === f));
    document.querySelectorAll('#sw button').forEach((b) => b.classList.toggle('on', f !== 'blur' && b.dataset.c === c));
    document.getElementById('del').disabled = !cur;
    document.getElementById('mcount').textContent = masks.length ? `${masks.length} mask${masks.length > 1 ? 's' : ''}. They are revealed in the order you drew them.` : 'No masks yet.';
  };
  const render = () => { layer.innerHTML = masks.map((m) => maskHtml(m, m.id === sel)).join(''); paintBar(); };
  img(p.image_id).then((src) => { const el = document.getElementById('meimg'); if (el) { el.onload = () => fitPic('meframe', 'mepic', el); el.src = src || ''; } });

  const setSel = (k, v) => { const cur = masks.find((m) => m.id === sel); if (cur) { cur[k] = v; render(); } };
  document.querySelectorAll('#tool button').forEach((b) => (b.onclick = () => { tool = b.dataset.v; setSel('shape', tool); paintBar(); }));
  document.querySelectorAll('#fill button').forEach((b) => (b.onclick = () => { fill = b.dataset.v; setSel('fill', fill); paintBar(); }));
  document.querySelectorAll('#sw button').forEach((b) => (b.onclick = () => { color = b.dataset.c; fill = 'solid'; const cur = masks.find((m) => m.id === sel); if (cur) { cur.color = color; cur.fill = 'solid'; } render(); }));
  const delSel = () => { if (!sel) return; masks = masks.filter((m) => m.id !== sel); sel = null; render(); };
  document.getElementById('del').onclick = delSel;
  document.getElementById('clr').onclick = () => { if (masks.length && confirm('Remove all masks from this photo?')) { masks = []; sel = null; render(); } };
  document.getElementById('cancel').onclick = () => manage();
  document.getElementById('save').onclick = async () => {
    const clean = masks.map(({ id, shape, fill: f, color: c, x, y, w, h }) => ({ id, shape, fill: f, color: c, x: +x.toFixed(4), y: +y.toFixed(4), w: +w.toFixed(4), h: +h.toFixed(4) }));
    try {
      await rpc('host_upsert_picture', { p: H.pass, pic: { id: p.id, image_id: p.image_id, kind: p.kind, question: p.question || '', answer: p.answer, sort: p.sort, masks: clean } });
      pics = await rpc('host_list_pictures', { p: H.pass });
      toast('Masks saved');
      manage();
    } catch (e) { toast(e.message); }
  };
  H.onKey = (e) => {
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel && !/input|textarea/i.test(e.target.tagName)) { delSel(); return true; }
    if (e.key === 'Escape') { sel = null; render(); return true; }
    return false;
  };

  // Pointer: draw, move, resize. Everything in fractions of the photo box.
  let drag = null;
  const pos = (e) => { const r = pic.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  pic.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const at = pos(e);
    const hd = e.target.closest('[data-h]');
    const mk = e.target.closest('[data-m]');
    if (hd && mk) {
      const m = masks.find((x) => x.id === mk.dataset.m);
      drag = { kind: 'resize', m, h: hd.dataset.h, start: { ...m } };
    } else if (mk) {
      const m = masks.find((x) => x.id === mk.dataset.m);
      sel = m.id;
      drag = { kind: 'move', m, at, start: { ...m } };
      render();
    } else {
      const m = { id: uid(), shape: tool, fill, color, x: clamp(at.x), y: clamp(at.y), w: 0, h: 0 };
      masks.push(m);
      sel = m.id;
      drag = { kind: 'draw', m, at: { x: m.x, y: m.y } };
      render();
    }
    pic.setPointerCapture(e.pointerId);
  });
  pic.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const at = pos(e);
    const m = drag.m;
    if (drag.kind === 'draw') {
      const x2 = clamp(at.x), y2 = clamp(at.y);
      m.x = Math.min(drag.at.x, x2); m.y = Math.min(drag.at.y, y2); m.w = Math.abs(x2 - drag.at.x); m.h = Math.abs(y2 - drag.at.y);
    } else if (drag.kind === 'move') {
      const s0 = drag.start;
      m.x = clamp(s0.x + at.x - drag.at.x, 0, 1 - m.w); m.y = clamp(s0.y + at.y - drag.at.y, 0, 1 - m.h);
    } else {
      const s0 = drag.start;
      let x1 = s0.x, y1 = s0.y, x2 = s0.x + s0.w, y2 = s0.y + s0.h;
      if (drag.h.includes('w')) x1 = clamp(at.x); else x2 = clamp(at.x);
      if (drag.h.includes('n')) y1 = clamp(at.y); else y2 = clamp(at.y);
      m.x = Math.min(x1, x2); m.y = Math.min(y1, y2); m.w = Math.abs(x2 - x1); m.h = Math.abs(y2 - y1);
    }
    const el = layer.querySelector(`[data-m="${m.id}"]`);
    if (el) Object.assign(el.style, { left: pct(m.x), top: pct(m.y), width: pct(m.w), height: pct(m.h) });
  });
  const end = () => {
    if (!drag) return;
    const m = drag.m;
    if (drag.kind === 'draw' && (m.w < 0.02 || m.h < 0.02)) { masks = masks.filter((x) => x.id !== m.id); sel = null; }
    drag = null;
    render();
  };
  pic.addEventListener('pointerup', end);
  pic.addEventListener('pointercancel', end);
  render();
}
