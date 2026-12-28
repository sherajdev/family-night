// The TV tab (host.html?screen=1): no controls, no answers. It shows what the host tab sends,
// plays the music, sound effects and host voice, and runs the theme backgrounds itself.
import { link } from '../link.js';
import { music, stopMusic, sfx, setMuted, unlock, isMuted } from '../audio.js';
import { say, hush } from './announcer.js';
import { confetti } from '../fx.js';
import { applyTheme } from '../themes.js';
import { morph } from '../morph.js';
import { heroHtml } from './hero.js';
import { loadFile } from '../media.js';

export function start(host) {
  const stage = host.stage;
  document.title = 'Family Night · TV';
  document.body.classList.add('audience');
  const imgs = {};
  let mode = '';
  // While the host is on the menu, a setup screen or Manage photos, the TV shows the full home look:
  // the bouncing title and the game master cards, plus one line
  // that says what is coming next. Nothing from the host's screen is shown.
  const SOON = { flashback: 'The highlights are coming up', quiz: 'The quiz is about to start', picture: 'Picture guess is coming up', teams: 'Picking the teams', schedule: "Tonight's plan" };
  const idle = (screen = '') => {
    const line = SOON[screen] || 'The fun starts soon';
    document.body.classList.add('aud-idle');
    applyTheme('general', true);
    if (mode === 'idle') { const el = stage.querySelector('.aud-soon'); if (el && el.textContent !== line) el.textContent = line; return; }
    mode = 'idle';
    stage.className = 'stage aud-home';
    stage.innerHTML = `${heroHtml()}<p class="aud-soon">${line}</p>`;
  };
  idle();
  const gate = document.createElement('div');
  gate.className = 'aud-start';
  gate.innerHTML = `<div class="card"><h2>TV screen</h2><p>Click once so the sound can play here, then cast this tab or window to the TV.</p><button class="btn" id="go">Start the TV screen</button></div>`;
  document.body.appendChild(gate);
  let beat = null;
  document.getElementById('go').onclick = () => {
    unlock();
    gate.remove();
    document.documentElement.requestFullscreen?.().catch(() => {});
    link.send({ t: 'hello' });
    beat = setInterval(() => link.send({ t: 'beat' }), 1500);
  };
  addEventListener('beforeunload', () => clearInterval(beat));

  // Flashback video: full screen over everything, with sound. An MP4 plays in a <video>; a YouTube link
  // plays in YouTube's player. The Start click above counts as the user's click for the browser's
  // autoplay rule; if sound is still refused, it plays muted and the host screen asks for one click here.
  let vwrap = null, vid = null, vurl = null, vsrc = null, vtimer = null;
  let yt = null, ytOn = false, ytState = -1, ytErr = '';
  const cur = () => {
    if (ytOn && yt) return { time: yt.getCurrentTime() || 0, dur: yt.getDuration() || 0, paused: ytState !== 1 && ytState !== 3, muted: yt.isMuted(), ended: ytState === 0 };
    if (vid) return { time: vid.currentTime, dur: isFinite(vid.duration) ? vid.duration : 0, paused: vid.paused, muted: vid.muted, ended: vid.ended };
    return { time: 0, dur: 0, paused: true, muted: false, ended: false };
  };
  const report = (x = {}) => link.send({ t: 'vstate', ...cur(), ...(ytErr ? { error: ytErr } : {}), ...x });
  const hideSoon = () => setTimeout(() => { if (cur().ended) vwrap.classList.remove('on'); }, 1500);
  const ensure = () => {
    if (vwrap) return;
    vwrap = document.createElement('div');
    vwrap.className = 'aud-video';
    vwrap.innerHTML = '<video playsinline preload="auto"></video><div class="aud-yt"><div></div></div><button class="aud-vsound">Click once for sound</button>';
    document.body.appendChild(vwrap);
    vid = vwrap.querySelector('video');
    vid.addEventListener('loadedmetadata', () => report());
    vid.addEventListener('error', () => { if (!ytOn) report({ error: 'the video could not be played in this window' }); });
    vid.addEventListener('ended', () => { clearInterval(vtimer); report(); hideSoon(); });
    vwrap.querySelector('.aud-vsound').onclick = () => {
      if (ytOn && yt) { yt.unMute(); yt.setVolume(100); } else vid.muted = false;
      vwrap.classList.remove('blocked');
      report();
    };
  };
  const vload = async (src) => {
    ensure();
    if (vsrc === src) { report(); return; }
    vsrc = src;
    ytErr = '';
    if (vurl) { URL.revokeObjectURL(vurl); vurl = null; }
    if (yt) { try { yt.destroy(); } catch (e) {} yt = null; vwrap.querySelector('.aud-yt').innerHTML = '<div></div>'; }
    ytOn = src.startsWith('yt:');
    vwrap.classList.toggle('yt', ytOn);
    if (ytOn) {
      vid.removeAttribute('src');
      try {
        const { ytPlayer, YT_ERR } = await import('../ytplayer.js');
        yt = await ytPlayer(vwrap.querySelector('.aud-yt div'), src.slice(3), {
          onState: (st) => { ytState = st; if (st === 0) { clearInterval(vtimer); report(); hideSoon(); } },
          onError: (code) => { ytErr = YT_ERR[code] || 'YouTube could not play it'; report(); },
        });
        report();
      } catch (e) { ytErr = e.message; report(); }
      return;
    }
    let u = src;
    if (src === 'idb') {
      const f = await loadFile('flashback');
      if (!f) { report({ error: 'no saved video found in this browser' }); return; }
      u = vurl = URL.createObjectURL(f);
    }
    vid.src = u;
    vid.load();
  };
  const vplay = async (src, t) => {
    await vload(src);
    vwrap.classList.add('on');
    stopMusic(0.3);
    hush();
    clearInterval(vtimer);
    vtimer = setInterval(() => report(), 500);
    if (ytOn) {
      if (!yt) return;
      yt.unMute(); yt.setVolume(100);
      if (t != null && isFinite(t)) yt.seekTo(t, true);
      yt.playVideo();
      // If the browser refuses sound, YouTube stays unstarted: play muted and ask for a click here.
      setTimeout(() => {
        if (ytState === 1 || ytState === 3 || ytErr) return;
        yt.mute(); yt.playVideo();
        vwrap.classList.add('blocked');
        report({ blocked: true });
      }, 2500);
      report();
      return;
    }
    if (t != null && isFinite(t)) vid.currentTime = t;
    vid.muted = false;
    vid.volume = 1;
    try {
      await vid.play();
      vwrap.classList.remove('blocked');
    } catch (e) {
      if (e.name === 'NotAllowedError') {
        vid.muted = true;
        vwrap.classList.add('blocked');
        await vid.play().catch(() => {});
        report({ blocked: true });
      } else report({ error: e.message });
    }
    report();
  };
  const vpause = (t) => {
    clearInterval(vtimer);
    if (ytOn && yt) { yt.pauseVideo(); if (t != null) yt.seekTo(t, true); }
    else if (vid) { vid.pause(); if (t != null) vid.currentTime = t; }
    setTimeout(() => report(), 200);
  };
  const vseek = (t) => { if (ytOn && yt) yt.seekTo(t, true); else if (vid) vid.currentTime = t; report(); };
  const vstop = () => {
    if (!vwrap) return;
    clearInterval(vtimer);
    if (ytOn && yt) { yt.pauseVideo(); yt.seekTo(0, true); }
    else { vid.pause(); vid.currentTime = 0; }
    vwrap.classList.remove('on', 'blocked');
    setTimeout(() => report(), 200);
  };

  link.listen((m) => {
    if (gate.isConnected) return; // not started yet: the host tab keeps playing everything itself
    switch (m.t) {
      case 'img': imgs[m.k] = m.src; break;
      case 'stage': {
        if (m.private) { idle(m.screen); break; }
        document.body.classList.remove('aud-idle');
        const tpl = document.createElement('template');
        tpl.innerHTML = m.html;
        tpl.content.querySelectorAll('img[src^="fnimg:"]').forEach((im) => { const s = imgs[im.getAttribute('src')]; if (s) im.setAttribute('src', s); });
        if (mode !== 'live') { stage.innerHTML = ''; mode = 'live'; }
        stage.className = m.cls;
        morph(stage, tpl.content);
        break;
      }
      case 'body':
        if (mode !== 'idle') applyTheme(m.theme, true);
        document.body.dataset.screen = m.screen;
        document.body.classList.toggle('hurry', !!m.hurry);
        break;
      case 'music': music(...m.a); break;
      case 'stopMusic': stopMusic(...m.a); break;
      case 'sfx': sfx(...m.a); break;
      case 'mute': if (isMuted() !== !!m.a[0]) setMuted(!!m.a[0]); break;
      case 'say': say(...m.a); break;
      case 'hush': hush(); break;
      case 'confetti': confetti(...m.a); break;
      case 'video':
        if (m.a === 'load') vload(m.src);
        else if (m.a === 'play') vplay(m.src, m.time);
        else if (m.a === 'pause') vpause(m.time);
        else if (m.a === 'seek') vseek(m.time);
        else if (m.a === 'stop') vstop();
        break;
      default:
    }
  });
}
