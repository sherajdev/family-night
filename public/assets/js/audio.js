import { fwd } from './link.js';
// All music and sound effects are synthesised with the Web Audio API, so there are no audio
// files and nothing to license. Browsers only start audio after a click, so call unlock()
// from a click handler (the host's "Start" buttons do this).
let ctx = null;
let master = null;
let musicGain = null;
let sfxGain = null;
let muted = localStorage.getItem('fn_muted') === '1';
let loop = null; // current music loop
let wanted = null; // the song the current screen asked for (handed to the TV tab when it connects)

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.45;
  musicGain.connect(master);
  sfxGain = ctx.createGain();
  sfxGain.gain.value = 0.8;
  sfxGain.connect(master);
  return ctx;
}

export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}
export const isMuted = () => muted;
export function setMuted(m) {
  fwd('mute', m);
  muted = m;
  localStorage.setItem('fn_muted', m ? '1' : '0');
  if (master) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);
}

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

// ---- Instruments
function tone(dest, { freq, start, dur = 0.25, type = 'sine', vol = 0.3, attack = 0.005, release = null, detune = 0 }) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + (release ?? dur));
  o.connect(g).connect(dest);
  o.start(start);
  o.stop(start + (release ?? dur) + 0.05);
}
function marimba(dest, n, t, vol = 0.25) {
  tone(dest, { freq: midi(n), start: t, type: 'sine', vol, dur: 0.35 });
  tone(dest, { freq: midi(n) * 4, start: t, type: 'sine', vol: vol * 0.15, dur: 0.08 });
}
function pluck(dest, n, t, vol = 0.18) {
  tone(dest, { freq: midi(n), start: t, type: 'triangle', vol, dur: 0.22 });
}
function bass(dest, n, t, dur = 0.3, vol = 0.32) {
  tone(dest, { freq: midi(n), start: t, type: 'triangle', vol, dur });
}
let noiseBuf = null;
function noise(dest, t, dur = 0.05, vol = 0.12, hp = 6000) {
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = hp;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t);
  s.stop(t + dur + 0.02);
}
function kick(dest, t, vol = 0.5) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + 0.25);
}

// ---- Music loops (step sequencer with look-ahead scheduling)
const SONGS = {
  // Breezy island groove for the lobby, leaderboard and screens between games.
  lobby: {
    bpm: 108,
    steps: 16,
    chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], // C Am F G
    play(dest, step, bar, t) {
      const ch = this.chords[bar % 4];
      const arp = [0, 1, 2, 1, 2, 1, 0, 2];
      if (step % 2 === 0) marimba(dest, ch[arp[(step / 2) % 8]] + 12, t, 0.16);
      if (step === 0 || step === 6 || step === 10) bass(dest, ch[0] - 24, t, 0.35);
      if (step % 4 === 2) noise(dest, t, 0.04, 0.07);
      if (step % 8 === 4) noise(dest, t, 0.12, 0.05, 2500);
      if (step === 14 && bar % 2 === 1) marimba(dest, ch[2] + 24, t, 0.1);
    },
  },
  // Driving, slightly tense loop while a question is live.
  question: {
    bpm: 132,
    steps: 16,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], // Am F G E
    play(dest, step, bar, t) {
      const ch = this.chords[bar % 4];
      if (step % 4 === 0) kick(dest, t, 0.35);
      if (step % 2 === 1) noise(dest, t, 0.03, 0.06);
      if (step % 2 === 0) pluck(dest, ch[(step / 2) % 3] + 12, t, 0.12);
      if (step === 0 || step === 8) bass(dest, ch[0] - 24, t, 0.4, 0.3);
      if (step === 3 || step === 11) bass(dest, ch[0] - 12, t, 0.15, 0.18);
    },
  },
  // Round themes (see themes.js). Original loops made from simple synth voices.
  'q-kids': { // bouncy, bright, major key
    bpm: 140,
    steps: 16,
    chords: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], // C F G C
    play(dest, step, bar, t) {
      const ch = this.chords[bar % 4];
      if (step % 4 === 0) kick(dest, t, 0.32);
      if (step % 8 === 4) noise(dest, t, 0.08, 0.09, 2000);
      if (step % 2 === 0) marimba(dest, ch[[0, 1, 2, 1][(step / 2) % 4]] + 12, t, 0.14);
      if (step === 14) marimba(dest, ch[2] + 24, t, 0.1);
      if (step === 0 || step === 10) bass(dest, ch[0] - 24, t, 0.35, 0.2);
    },
  },
  'q-tamil': { // drone + a sliding, festive melody over a hand-drum style beat
    bpm: 118,
    steps: 16,
    scale: [60, 61, 64, 65, 67, 68, 71, 72],
    play(dest, step, bar, t) {
      if (step === 0) { bass(dest, 48, t, 1.9, 0.25); bass(dest, 55, t, 1.9, 0.12); }
      if ([0, 3, 6, 10, 12].includes(step)) kick(dest, t, step === 0 ? 0.35 : 0.18);
      if ([2, 7, 11, 14, 15].includes(step)) noise(dest, t, 0.05, 0.09, 1400);
      const phrase = [[0, 2, 4, 5], [4, 5, 7, 5], [5, 4, 2, 1], [2, 1, 0, 0]][bar % 4];
      if (step % 4 === 0) pluck(dest, this.scale[phrase[step / 4]] + 12, t, 0.15);
      if (step % 4 === 2 && bar % 2) pluck(dest, this.scale[phrase[(step - 2) / 4]] + 24, t, 0.06);
    },
  },
  'q-islamic': { // calm: no melody, a soft low pad and a gentle clock tick
    bpm: 60,
    steps: 4,
    play(dest, step, bar, t) {
      if (step === 0 && bar % 2 === 0) { tone(dest, { freq: midi(43), start: t, type: 'sine', vol: 0.12, dur: 7.5, attack: 1.5 }); tone(dest, { freq: midi(50), start: t, type: 'sine', vol: 0.07, dur: 7.5, attack: 2 }); }
      tone(dest, { freq: 1800, start: t, type: 'sine', vol: 0.025, dur: 0.03 });
    },
  },
  'q-family': { // warm, easy pluck groove
    bpm: 112,
    steps: 16,
    chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], // C G Am F
    play(dest, step, bar, t) {
      const ch = this.chords[bar % 4];
      if (step === 0 || step === 8) kick(dest, t, 0.25);
      if (step % 8 === 4) noise(dest, t, 0.06, 0.06, 2200);
      if (step % 2 === 0) pluck(dest, ch[(step / 2) % 3] + 12, t, 0.1);
      if (step === 0 || step === 7 || step === 10) bass(dest, ch[0] - 24, t, 0.3, 0.25);
    },
  },
};

export function music(name) {
  wanted = name;
  if (fwd('music', name)) return;
  if (!ensure()) return;
  if (loop && loop.name === name) return;
  stopMusic();
  const song = SONGS[name];
  if (!song) return;
  const stepDur = 60 / song.bpm / 4;
  let step = 0;
  let bar = 0;
  let next = ctx.currentTime + 0.08;
  const bus = ctx.createGain();
  bus.gain.value = 1;
  bus.connect(musicGain);
  const iv = setInterval(() => {
    while (next < ctx.currentTime + 0.15) {
      song.play(bus, step, bar, next);
      next += stepDur;
      step = (step + 1) % song.steps;
      if (step === 0) bar++;
    }
  }, 25);
  loop = { name, iv, bus };
}
export function stopMusic(fade = 0.3) {
  wanted = null;
  fwd('stopMusic', fade);
  stopLocal(fade);
}
function stopLocal(fade = 0.3) {
  if (!loop) return;
  const { iv, bus } = loop;
  clearInterval(iv);
  if (ctx) {
    bus.gain.setTargetAtTime(0.0001, ctx.currentTime, fade / 3);
    setTimeout(() => bus.disconnect(), fade * 1000 + 200);
  }
  loop = null;
}

// ---- Sound effects
export function sfx(name) {
  if (fwd('sfx', name) && name !== 'lockReset') return;
  if (name === 'lockReset') { sfx.n = 0; return; }
  if (!ensure()) return;
  const t = ctx.currentTime + 0.01;
  const d = sfxGain;
  switch (name) {
    case 'pop': // a team joins
      tone(d, { freq: 500, start: t, type: 'sine', vol: 0.35, dur: 0.12 });
      tone(d, { freq: 900, start: t + 0.05, type: 'sine', vol: 0.25, dur: 0.12 });
      break;
    case 'tick':
      tone(d, { freq: 1200, start: t, type: 'square', vol: 0.08, dur: 0.04 });
      break;
    case 'tickBig':
      tone(d, { freq: 880, start: t, type: 'square', vol: 0.14, dur: 0.08 });
      tone(d, { freq: 1760, start: t, type: 'sine', vol: 0.1, dur: 0.1 });
      break;
    case 'beep': // 3-2-1
      tone(d, { freq: 660, start: t, type: 'triangle', vol: 0.35, dur: 0.18 });
      break;
    case 'go':
      [72, 76, 79, 84].forEach((n, i) => tone(d, { freq: midi(n), start: t + i * 0.06, type: 'triangle', vol: 0.3, dur: 0.3 }));
      break;
    case 'timeup': // gong
      [43, 55, 62].forEach((n) => tone(d, { freq: midi(n), start: t, type: 'sine', vol: 0.35, dur: 1.8, attack: 0.01 }));
      noise(d, t, 0.3, 0.15, 800);
      break;
    case 'reveal':
      [67, 71, 74, 79].forEach((n, i) => marimba(d, n, t + i * 0.08, 0.3));
      break;
    case 'correct':
      [72, 76, 79].forEach((n, i) => tone(d, { freq: midi(n), start: t + i * 0.09, type: 'triangle', vol: 0.3, dur: 0.35 }));
      break;
    case 'wrong':
      tone(d, { freq: 220, start: t, type: 'sawtooth', vol: 0.12, dur: 0.25 });
      tone(d, { freq: 175, start: t + 0.18, type: 'sawtooth', vol: 0.12, dur: 0.35 });
      break;
    case 'whoosh':
      noise(d, t, 0.45, 0.18, 1200);
      break;
    case 'tap':
      tone(d, { freq: 700, start: t, type: 'sine', vol: 0.2, dur: 0.06 });
      break;
    case 'drumroll': {
      for (let i = 0; i < 40; i++) noise(d, t + i * 0.05, 0.05, 0.05 + i * 0.004, 1500);
      kick(d, t + 2.0, 0.6);
      break;
    }
    case 'fanfare': {
      const notes = [[60, 0], [64, 0.15], [67, 0.3], [72, 0.45], [67, 0.75], [72, 0.9]];
      notes.forEach(([n, o]) => {
        tone(d, { freq: midi(n), start: t + o, type: 'sawtooth', vol: 0.08, dur: o === 0.9 ? 1.2 : 0.25 });
        tone(d, { freq: midi(n), start: t + o, type: 'triangle', vol: 0.2, dur: o === 0.9 ? 1.2 : 0.25 });
      });
      [48, 55].forEach((n) => tone(d, { freq: midi(n), start: t + 0.9, type: 'triangle', vol: 0.25, dur: 1.4 }));
      break;
    }
    case 'lock': { // a team locks in: rising pitch as more teams answer
      const step = Math.min(12, (sfx.n = (sfx.n || 0) + 1) % 13);
      tone(d, { freq: midi(72 + step), start: t, type: 'sine', vol: 0.28, dur: 0.1 });
      tone(d, { freq: midi(79 + step), start: t + 0.04, type: 'triangle', vol: 0.18, dur: 0.12 });
      break;
    }
    case 'thunk': // a wrong answer drops away
      tone(d, { freq: 140, start: t, type: 'sine', vol: 0.35, dur: 0.16, attack: 0.002 });
      noise(d, t, 0.06, 0.08, 500);
      break;
    case 'stamp': // big word slams onto the screen
      kick(d, t, 0.7);
      noise(d, t, 0.12, 0.18, 2500);
      break;
    case 'boing': {
      if (!ctx) break;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.12); o.frequency.exponentialRampToValueAtTime(260, t + 0.35);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g); g.connect(d); o.start(t); o.stop(t + 0.45);
      break;
    }
    case 'sad': // nobody got it
      [67, 66, 65, 64].forEach((n, i) => tone(d, { freq: midi(n - 12), start: t + i * 0.28, type: 'sawtooth', vol: 0.09, dur: i === 3 ? 0.8 : 0.26 }));
      break;
    case 'heartbeat':
      kick(d, t, 0.5); kick(d, t + 0.16, 0.35);
      break;
    case 'react':
      tone(d, { freq: 900 + Math.random() * 500, start: t, type: 'sine', vol: 0.12, dur: 0.07 });
      break;
    case 'swap': // scoreboard rows change places
      [76, 81].forEach((n, i) => marimba(d, n, t + i * 0.07, 0.22));
      break;
    case 'crowd': { // short cheer made of filtered noise bursts
      for (let i = 0; i < 14; i++) noise(d, t + i * 0.07 + Math.random() * 0.05, 0.25, 0.05 + Math.random() * 0.05, 1800 + Math.random() * 1500);
      break;
    }
    default:
      break;
  }
}

// When the TV tab connects, stop playing here and let the TV play the current song.
export function handoff() {
  const n = wanted;
  stopLocal(0.2);
  fwd('mute', muted);
  if (n) fwd('music', n);
}
