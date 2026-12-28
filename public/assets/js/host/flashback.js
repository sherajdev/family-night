// Flashback: plays a video of an earlier family night. With the TV screen open, the video plays full
// screen with sound on the TV and the host keeps play, pause, stop and a seek bar (plus a muted preview
// for an MP4). Without a TV screen, Play fills the host screen instead.
// Sources, first found wins: a YouTube link (pasted here, kept in this browser; or FLASHBACK.youtube),
// an MP4 picked from this laptop (kept in this browser's storage, nothing uploaded), or FLASHBACK.url.
import { link } from '../link.js';
import { FLASHBACK } from '../config.js';
import { loadFile, saveFile, removeFile } from '../media.js';
import { stopMusic } from '../audio.js';
import { hush } from './announcer.js';
import { icon } from '../icons.js';
import { esc } from '../api.js';
import { toast } from '../fx.js';
import { ytId, ytPlayer, ytThumb, YT_ERR } from '../ytplayer.js';

let onState = null;
link.listen((m) => { if (m.t === 'vstate' && onState) onState(m); });

const YT_KEY = 'fn_flashback_youtube';
const clock = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const mb = (n) => (n / 1048576).toFixed(n > 104857600 ? 0 : 1) + ' MB';

export async function show(host) {
  const S = host.stage;
  S.className = 'stage';
  S.dataset.private = '1'; // the TV gets the video itself, not a copy of this screen
  stopMusic();

  let file = await loadFile('flashback');
  let src = null; // 'yt:<id>', 'idb' or a URL
  let localUrl = null;
  let yt = null; // host-side YouTube player (only for playing here when no TV screen is open)
  let ytReady = null;
  const urlOk = () => fetch(FLASHBACK.url, { method: 'HEAD', cache: 'no-store' })
    .then((r) => r.ok && /video|octet/.test(r.headers.get('content-type') || ''))
    .catch(() => false);
  const ytLink = () => localStorage.getItem(YT_KEY) || FLASHBACK.youtube || '';

  S.innerHTML = `
    <div class="card fb">
      <div class="fb-head"><span class="fb-ico">${icon('film')}</span><div><div class="eyebrow">Flashback · ${esc(FLASHBACK.subtitle)}</div><h2>${esc(FLASHBACK.title)}</h2></div></div>
      <div class="fb-preview"><video playsinline muted preload="metadata"></video><img class="fb-thumb" alt="" hidden><div class="fb-yt"><div></div></div><div class="fb-empty"></div><button class="fb-exit btn ghost" data-a="stop">Stop</button></div>
      <div class="fb-bar"><span class="fb-time">0:00 / 0:00</span><div class="fb-prog"><i></i></div></div>
      <div class="fb-tv"></div>
      <div class="fb-ctrl">
        <button class="btn" data-a="play">Watch highlights</button>
        <button class="btn ghost" data-a="pause">Pause</button>
        <button class="btn ghost" data-a="stop">Stop</button>
        <button class="btn ghost" data-a="restart">From the start</button>
      </div>
      <div class="fb-src">
        <div class="fb-name"></div>
        <div class="fb-row"><label class="btn small">Choose the video on this laptop<input type="file" accept="video/*,.mp4,.mov,.m4v,.webm" hidden></label>
        <button class="btn ghost small" data-a="remove">Remove this video</button></div>
        <form class="fb-ytform"><input class="fb-ytin" placeholder="Or paste a YouTube link (Unlisted is fine)" autocomplete="off"><button class="btn ghost small" type="submit">Use link</button></form>
      </div>
      <p class="hint">Space plays or pauses, Esc stops. With the TV screen open, the video plays full screen with sound there.</p>
    </div>`;
  const $ = (q) => S.querySelector(q);
  const vid = $('video');
  const pre = $('.fb-preview');
  const thumb = $('.fb-thumb');
  let tvState = null;
  let playing = false;
  let ownFs = false; // full screen was entered by Play, so Stop or the end leaves it again
  let dur = 0;
  const isYt = () => !!src && src.startsWith('yt:');

  const dropYt = () => { if (yt) { try { yt.destroy(); } catch (e) {} yt = null; ytReady = null; $('.fb-yt').innerHTML = '<div></div>'; } };
  const paintSource = async () => {
    dropYt();
    if (localUrl) { URL.revokeObjectURL(localUrl); localUrl = null; }
    const id = ytId(ytLink());
    let label = 'No video chosen yet';
    if (id) { src = 'yt:' + id; label = `Video: YouTube ${ytLink()}`; }
    else if (file) { src = 'idb'; localUrl = URL.createObjectURL(file); label = `Video: ${file.name} (${mb(file.size)}), playing from this laptop, nothing uploaded`; }
    else if (await urlOk()) { src = FLASHBACK.url; label = `Video: ${FLASHBACK.url}`; }
    else src = null;
    $('.fb-name').textContent = label;
    $('.fb-empty').innerHTML = src ? '' : `${icon('film')}<b>No video yet</b><span>Choose the video on this laptop below. It plays from the file, nothing is uploaded.</span>`;
    pre.classList.toggle('none', !src);
    pre.classList.toggle('yt', isYt());
    thumb.hidden = !isYt();
    if (isYt()) { thumb.src = ytThumb(id); vid.removeAttribute('src'); vid.load(); }
    else if (src) { vid.src = localUrl || src; vid.load(); }
    else vid.removeAttribute('src');
    S.querySelector('[data-a="remove"]').hidden = !(localStorage.getItem(YT_KEY) || file);
    $('.fb-ytin').value = localStorage.getItem(YT_KEY) || '';
    dur = 0;
    paintTime(0, 0);
    tvState = null;
    if (link.on && src) link.send({ t: 'video', a: 'load', src });
  };

  // Local playback (preview, or the whole show when there is no TV screen)
  const local = {
    time: () => (isYt() ? (yt ? yt.getCurrentTime() : 0) : vid.currentTime),
    dur: () => (isYt() ? (yt ? yt.getDuration() : 0) : vid.duration || 0),
    async ensureYt() {
      if (yt) return yt;
      if (!ytReady) {
        ytReady = ytPlayer($('.fb-yt div'), src.slice(3), {
          onState: (s) => { if (s === 0 && !link.on) stop(); },
          onError: (code) => { toast('YouTube: ' + (YT_ERR[code] || 'could not play it')); },
        }).then((p) => (yt = p));
      }
      return ytReady;
    },
  };

  const tvLine = () => {
    const el = $('.fb-tv');
    if (!link.on) { el.textContent = 'TV screen not open: Play fills this screen, with sound from this laptop.'; el.className = 'fb-tv'; return; }
    if (!tvState) { el.textContent = 'TV screen connected.'; el.className = 'fb-tv ok'; return; }
    if (tvState.error) { el.textContent = 'TV screen: ' + tvState.error; el.className = 'fb-tv warn'; return; }
    if (tvState.blocked || (tvState.muted && !tvState.paused)) { el.textContent = 'The TV window is playing without sound. Click once on the TV window to turn the sound on.'; el.className = 'fb-tv warn'; return; }
    el.textContent = tvState.ended ? 'TV screen: finished.' : tvState.paused ? (tvState.time > 0 ? 'TV screen: paused.' : 'TV screen: ready.') : 'TV screen: playing with sound.';
    el.className = 'fb-tv ok';
  };
  function paintTime(t, d) {
    $('.fb-time').textContent = `${clock(t)} / ${clock(d)}`;
    $('.fb-prog i').style.width = d ? `${Math.min(100, (t / d) * 100)}%` : '0';
  }
  onState = (m) => {
    tvState = m;
    tvLine();
    if (!m.dur) return;
    dur = m.dur;
    paintTime(m.time, m.dur);
    if (!isYt() && Math.abs(vid.currentTime - m.time) > 0.6) vid.currentTime = m.time;
    if (m.ended) { playing = false; vid.pause(); }
  };
  vid.addEventListener('loadedmetadata', () => { if (!isYt()) { dur = vid.duration; paintTime(vid.currentTime, dur); } });
  vid.addEventListener('ended', () => { if (!link.on && !isYt()) stop(); });
  const tick = setInterval(() => {
    tvLine();
    if (!link.on && (playing || isYt())) { const d = local.dur(); if (d) { dur = d; paintTime(local.time(), d); } }
  }, 500);

  const full = (on) => { pre.classList.toggle('full', on); vid.muted = !on; };
  const play = async (from) => {
    if (!src) { toast('Choose the video on this laptop first'); return; }
    stopMusic(0.3);
    hush();
    playing = true;
    if (link.on) {
      full(false);
      const t = from != null ? from : tvState && !tvState.ended ? tvState.time : 0;
      link.send({ t: 'video', a: 'play', src, time: t });
      if (!isYt()) { vid.currentTime = t; vid.play().catch(() => {}); }
      return;
    }
    full(true);
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => { ownFs = true; }).catch(() => {});
    if (isYt()) {
      const p = await local.ensureYt();
      p.unMute(); p.setVolume(100);
      if (from != null) p.seekTo(from, true);
      p.playVideo();
    } else {
      if (from != null) vid.currentTime = from;
      vid.play().catch(() => { vid.muted = true; vid.play().catch(() => {}); });
    }
  };
  const pause = () => {
    playing = false;
    vid.pause();
    if (yt) yt.pauseVideo();
    if (link.on) link.send({ t: 'video', a: 'pause', time: tvState ? tvState.time : null });
  };
  function stop() {
    playing = false;
    vid.pause();
    vid.currentTime = 0;
    if (yt) { yt.pauseVideo(); yt.seekTo(0, true); }
    full(false);
    if (ownFs && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    ownFs = false;
    paintTime(0, dur);
    if (link.on) link.send({ t: 'video', a: 'stop' });
  }

  S.querySelectorAll('[data-a]').forEach((b) => (b.onclick = async () => {
    const a = b.dataset.a;
    if (a === 'play') play();
    else if (a === 'pause') pause();
    else if (a === 'stop') stop();
    else if (a === 'restart') play(0);
    else if (a === 'remove') {
      const what = localStorage.getItem(YT_KEY) ? 'the YouTube link' : 'the saved video from this browser (the file on your laptop stays)';
      if (!confirm(`Remove ${what}?`)) return;
      stop();
      if (localStorage.getItem(YT_KEY)) localStorage.removeItem(YT_KEY);
      else { await removeFile('flashback'); file = null; }
      await paintSource();
    }
  }));
  $('.fb-prog').onclick = (e) => {
    if (!dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * dur;
    if (!isYt()) vid.currentTime = t;
    if (yt) yt.seekTo(t, true);
    if (link.on) link.send({ t: 'video', a: 'seek', time: t });
    paintTime(t, dur);
  };
  $('.fb-ytform').onsubmit = async (e) => {
    e.preventDefault();
    const v = $('.fb-ytin').value.trim();
    if (!ytId(v)) { toast("That doesn't look like a YouTube link"); return; }
    stop();
    localStorage.setItem(YT_KEY, v);
    toast('YouTube link saved');
    await paintSource();
  };
  $('input[type=file]').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    stop();
    localStorage.removeItem(YT_KEY); // the file picked last is the one to play
    try {
      await saveFile('flashback', f);
      toast('Video saved in this browser');
    } catch (err) {
      console.error(err);
      toast('Could not keep the video after a reload, but it will play now');
    }
    file = f;
    await paintSource();
  };

  await paintSource();
  // A TV screen that connects while this screen is open gets the video ready.
  const ping = setInterval(() => { if (link.on && !tvState && src) link.send({ t: 'video', a: 'load', src }); }, 2000);

  host.onKey = (e) => {
    if (e.key === ' ') { playing ? pause() : play(); return true; }
    if (e.key === 'Escape') { stop(); return true; }
    return false;
  };
  host.cleanup = () => {
    stop();
    onState = null;
    clearInterval(tick);
    clearInterval(ping);
    dropYt();
    if (localUrl) URL.revokeObjectURL(localUrl);
  };
}
