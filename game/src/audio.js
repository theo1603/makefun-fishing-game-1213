// Dawncatch sound: every noise is synthesised with WebAudio — no audio
// files, nothing fetched. A soft lake bed (filtered noise), occasional
// birdsong, and little one-shot cues for casting, bites, splashes and coins.

let ctx = null;
let master = null;
let muted = false;
let ambienceOn = false;

export function audioReady() { return ctx !== null; }
export function isMuted() { return muted; }
export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.9;
}

/** Create the context on the first user gesture (browser autoplay rules). */
export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  startAmbience();
}

function tone(freq, dur, { type = 'sine', gain = 0.15, slideTo = null, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, { gain = 0.2, freq = 800, q = 0.8, delay = 0, type = 'bandpass' } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

/** The lake itself: slow-breathing water noise plus sparse birdsong. */
function startAmbience() {
  if (!ctx || ambienceOn) return;
  ambienceOn = true;
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {           // brownish noise, soft as water
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const g = ctx.createGain();
  g.gain.value = 0.05;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 0.022;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(master);
  src.start();
  lfo.start();
  const chirp = () => {
    if (!ctx) return;
    const base = 2100 + Math.random() * 1400;
    const notes = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < notes; i++) {
      tone(base * (1 + Math.random() * 0.18), 0.11, { type: 'sine', gain: 0.028, slideTo: base * 0.82, delay: i * 0.14 });
    }
    setTimeout(chirp, 3500 + Math.random() * 7000);
  };
  setTimeout(chirp, 1200);
}

export const sfx = {
  cast()    { noiseBurst(0.35, { gain: 0.10, freq: 1400, q: 1.6 }); tone(620, 0.3, { gain: 0.03, slideTo: 240 }); },
  plop()    { tone(340, 0.16, { gain: 0.16, slideTo: 90 }); noiseBurst(0.12, { gain: 0.08, freq: 700 }); },
  nibble()  { tone(880, 0.07, { type: 'triangle', gain: 0.05 }); },
  bite()    { tone(1180, 0.14, { type: 'triangle', gain: 0.16 }); tone(1560, 0.18, { type: 'triangle', gain: 0.14, delay: 0.09 }); noiseBurst(0.2, { gain: 0.12, freq: 900 }); },
  hook()    { tone(520, 0.12, { type: 'triangle', gain: 0.14, slideTo: 900 }); noiseBurst(0.25, { gain: 0.14, freq: 1100 }); },
  splash(big = 1) { noiseBurst(0.3 * big, { gain: 0.13 * big, freq: 650, q: 0.6 }); },
  reelTick(){ tone(1900, 0.03, { type: 'square', gain: 0.018 }); },
  strain()  { tone(140, 0.2, { type: 'sawtooth', gain: 0.035, slideTo: 110 }); },
  snap()    { noiseBurst(0.1, { gain: 0.2, freq: 2600, q: 2 }); tone(900, 0.25, { gain: 0.1, slideTo: 160 }); },
  escape()  { tone(700, 0.3, { gain: 0.08, slideTo: 300 }); noiseBurst(0.3, { gain: 0.1, freq: 600 }); },
  coin()    { tone(1320, 0.09, { type: 'triangle', gain: 0.1 }); tone(1760, 0.16, { type: 'triangle', gain: 0.1, delay: 0.07 }); },
  catchJingle(rarity = 1) {
    const scale = [523, 659, 784, 1047, 1319, 1568];
    const n = Math.min(3 + rarity, scale.length);
    for (let i = 0; i < n; i++) tone(scale[i], 0.22, { type: 'triangle', gain: 0.11, delay: i * 0.09 });
    if (rarity >= 4) tone(2093, 0.5, { type: 'sine', gain: 0.08, delay: n * 0.09 });
  },
  quest()   { tone(784, 0.14, { type: 'triangle', gain: 0.1 }); tone(988, 0.14, { type: 'triangle', gain: 0.1, delay: 0.1 }); tone(1175, 0.26, { type: 'triangle', gain: 0.11, delay: 0.2 }); },
  buy()     { tone(988, 0.1, { type: 'triangle', gain: 0.11 }); tone(1319, 0.1, { type: 'triangle', gain: 0.11, delay: 0.08 }); tone(1568, 0.2, { type: 'triangle', gain: 0.1, delay: 0.16 }); },
  deny()    { tone(220, 0.16, { type: 'square', gain: 0.05 }); tone(185, 0.2, { type: 'square', gain: 0.05, delay: 0.12 }); },
  click()   { tone(740, 0.05, { type: 'triangle', gain: 0.06 }); },
  dayEnd()  { [659, 587, 523, 440].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.09, delay: i * 0.22 })); },
};
