// Question editor (host only). Questions live in the Supabase `questions` table.
import { rpc, esc } from '../api.js';
import { SHAPES, toast, resizeImage } from '../fx.js';
import { CATEGORY_ORDER } from '../config.js';
import { icon, badge } from '../icons.js';
import { themeFor } from '../themes.js';

let H;
let qs = [];
let filter = 'All';

export async function show(host) {
  H = host;
  H.stage.className = 'stage scroll';
  await load();
}

async function load() {
  qs = await rpc('host_list_questions', { p: H.pass });
  const rank = (c) => { const i = CATEGORY_ORDER.indexOf(c); return i < 0 ? 99 : i; };
  qs.sort((a, b) => rank(a.category) - rank(b.category) || a.category.localeCompare(b.category) || a.sort - b.sort);
  paint();
}

const cats = () => [...new Set([...CATEGORY_ORDER, ...qs.map((q) => q.category)])];

function paint() {
  const list = qs.filter((q) => filter === 'All' || q.category === filter);
  H.stage.innerHTML = `
    <div class="admin">
      <h2>${icon('pencil', 'h')} Quiz questions</h2>
      <div class="toolbar">
        ${['All', ...cats()].map((c) => `<button class="btn small ${c === filter ? '' : 'ghost'}" data-f="${esc(c)}">${c === 'All' ? 'All' : badge(themeFor({ category: c }), 'xs') + ' ' + esc(c)} (${c === 'All' ? qs.length : qs.filter((q) => q.category === c).length})</button>`).join('')}
        <span style="flex:1"></span>
        <button class="btn small sage" id="add">+ Add question</button>
      </div>
      <div class="qlist">${list.map((q) => `
        <div class="card qitem ${q.enabled ? '' : 'off'}">
          <span class="tag">${badge(themeFor(q), 'xs')} ${esc(q.category)} #${q.sort}</span>
          <div><div class="qt">${q.image_id ? icon('picture', 'inl') + ' ' : ''}${esc(q.text)}</div>
            <div class="qc">${q.choices.map((c, i) => (i === q.correct ? `<b>✔ ${esc(c)}</b>` : esc(c))).join(' · ')} · ${q.time_limit}s · ${q.points} pts${q.enabled ? '' : ' · <i>hidden from games</i>'}</div></div>
          <div style="display:flex;gap:6px"><button class="btn small ghost" data-e="${q.id}">Edit</button><button class="btn small danger" data-d="${q.id}">Delete</button></div>
        </div>`).join('') || '<p class="waiting">No questions yet.</p>'}
      </div>
      <div class="card" style="padding:18px;margin-top:28px">
        <h3 style="margin-bottom:8px">Housekeeping</h3>
        <div class="toolbar" style="margin:0">
          <button class="btn small danger" id="wipe">Delete ALL photos (quiz + picture guess)</button>
          <button class="btn small ghost" id="pass">Change host passcode</button>
        </div>
      </div>
    </div>`;
  H.stage.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { filter = b.dataset.f; paint(); }));
  H.stage.querySelectorAll('[data-e]').forEach((b) => (b.onclick = () => edit(qs.find((q) => q.id === b.dataset.e))));
  H.stage.querySelectorAll('[data-d]').forEach((b) => (b.onclick = async () => {
    const q = qs.find((x) => x.id === b.dataset.d);
    if (!confirm(`Delete "${q.text}"?`)) return;
    await rpc('host_delete_question', { p: H.pass, qid: q.id });
    toast('Deleted');
    load();
  }));
  document.getElementById('add').onclick = () => edit(null);
  document.getElementById('wipe').onclick = async () => {
    if (!confirm('Delete every uploaded photo? This cannot be undone.')) return;
    const n = await rpc('host_delete_all_photos', { p: H.pass });
    toast(`Deleted ${n} photos`);
    load();
  };
  document.getElementById('pass').onclick = async () => {
    const np = prompt('New host passcode (6+ characters):');
    if (!np) return;
    try {
      await rpc('host_change_pass', { p: H.pass, newp: np });
      H.pass = np;
      localStorage.setItem('fn_host_pass', np);
      toast('Passcode changed');
    } catch (e) { toast(e.message); }
  };
}

function edit(q) {
  const isNew = !q;
  q = q || { category: filter !== 'All' ? filter : 'Kids Movies', text: '', choices: ['', '', '', ''], correct: 0, time_limit: 20, points: 1000, sort: qs.length + 1, enabled: true, image_id: null };
  let imageId = q.image_id;
  let imageData = null;
  const choices = [...q.choices, '', '', '', ''].slice(0, 4);
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `
    <form class="card modal slide-up">
      <h2 style="margin-bottom:6px">${isNew ? 'New question' : 'Edit question'}</h2>
      <div class="grid3">
        <div class="field"><label>Round</label><input list="catlist" id="cat" value="${esc(q.category)}" /><datalist id="catlist">${cats().map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
        <div class="field"><label>Timer</label><select id="tl">${[10, 15, 20, 30, 45, 60].map((s) => `<option ${s === q.time_limit ? 'selected' : ''} value="${s}">${s} seconds</option>`).join('')}</select></div>
        <div class="field"><label>Points</label><select id="pts">${[0, 500, 1000, 2000].map((s) => `<option ${s === q.points ? 'selected' : ''} value="${s}">${s === 2000 ? '2000 (double)' : s}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label>Question</label><textarea id="txt" rows="2" required>${esc(q.text)}</textarea></div>
      <label style="font-weight:700;color:var(--peach);font-size:.9rem">Answers (tick the right one, leave blank to use fewer)</label>
      ${choices.map((c, i) => `
        <div class="choice-row ${SHAPES[i].cls}"><span class="shape">${SHAPES[i].svg}</span>
          <label><input type="radio" name="right" value="${i}" ${i === q.correct ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--sage)" />
          <input class="input" style="flex:1" data-c="${i}" value="${esc(c)}" placeholder="Answer ${i + 1}" /></label></div>`).join('')}
      <div class="grid2">
        <div class="field"><label>Photo (shows on the big screen only)</label>
          <div style="display:flex;gap:10px;align-items:center"><img class="thumb" id="thumb" alt="" /><div style="display:flex;flex-direction:column;gap:6px">
          <input type="file" accept="image/*" id="file" /><button type="button" class="btn small ghost" id="noimg">Remove photo</button></div></div></div>
        <div class="field"><label>Order in round</label><input type="number" id="sort" value="${q.sort}" />
          <label style="display:flex;gap:8px;align-items:center;margin-top:8px"><input type="checkbox" id="en" ${q.enabled ? 'checked' : ''} style="width:20px;height:20px" /> Use in games</label></div>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:12px">
        <button type="button" class="btn ghost" id="cancel">Cancel</button><button class="btn" type="submit">Save</button>
      </div>
    </form>`;
  document.body.appendChild(bg);
  const thumb = bg.querySelector('#thumb');
  const paintThumb = (src) => { thumb.src = src || ''; thumb.style.visibility = src ? 'visible' : 'hidden'; };
  paintThumb(null);
  if (imageId) rpc('host_get_image', { p: H.pass, iid: imageId }).then(paintThumb);
  bg.querySelector('#file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    imageData = await resizeImage(f);
    paintThumb(imageData);
  };
  bg.querySelector('#noimg').onclick = () => { imageId = null; imageData = null; paintThumb(null); };
  bg.querySelector('#cancel').onclick = () => bg.remove();
  bg.onclick = (e) => { if (e.target === bg) bg.remove(); };
  bg.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const raw = [...bg.querySelectorAll('[data-c]')].map((i) => i.value.trim());
    let correct = +bg.querySelector('input[name=right]:checked').value;
    if (!raw[correct]) return toast('The ticked answer is empty');
    const kept = raw.map((c, i) => ({ c, i })).filter((x) => x.c);
    if (kept.length < 2) return toast('Add at least 2 answers');
    correct = kept.findIndex((x) => x.i === correct);
    try {
      if (imageData) imageId = await rpc('host_save_image', { p: H.pass, data: imageData });
      await rpc('host_upsert_question', {
        p: H.pass,
        q: {
          id: isNew ? null : q.id,
          category: bg.querySelector('#cat').value.trim() || 'Kids Movies',
          text: bg.querySelector('#txt').value.trim(),
          choices: kept.map((x) => x.c),
          correct,
          time_limit: +bg.querySelector('#tl').value,
          points: +bg.querySelector('#pts').value,
          sort: +bg.querySelector('#sort').value || 0,
          enabled: bg.querySelector('#en').checked,
          image_id: imageId,
        },
      });
      bg.remove();
      toast('Saved');
      load();
    } catch (err) { toast(err.message); }
  };
}
