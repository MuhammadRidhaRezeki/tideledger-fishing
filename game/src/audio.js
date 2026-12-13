// Tideledger sound: every noise is synthesised with WebAudio — no audio files, no network.
// The context is created lazily on the first user gesture so browsers never block it.

let ctx = null;
let master = null;
let enabled = true;
let ambientNodes = null;

export function setSound(on) {
  enabled = on;
  if (master) master.gain.value = on ? 0.5 : 0;
  if (!on) stopAmbient();
}

export function soundOn() { return enabled; }

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = enabled ? 0.5 : 0;
  master.connect(ctx.destination);
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!enabled || !ensure()) return;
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
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.2, low = 400, high = 2400, delay = 0, sweepTo = null } = {}) {
  if (!enabled || !ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime((low + high) / 2, t0);
  if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + dur);
  filter.Q.value = 0.7;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  cast()   { noise(0.45, { gain: 0.16, low: 600, high: 3200, sweepTo: 500 }); },
  splash() { noise(0.35, { gain: 0.28, low: 300, high: 1800, sweepTo: 300 }); tone(220, 0.18, { gain: 0.08, slideTo: 90 }); },
  plip()   { tone(880, 0.14, { gain: 0.16, slideTo: 420 }); },
  bite()   { tone(1240, 0.1, { type: 'triangle', gain: 0.22 }); tone(1560, 0.16, { type: 'triangle', gain: 0.22, delay: 0.09 }); noise(0.2, { gain: 0.14, low: 400, high: 2000 }); },
  hook()   { tone(520, 0.12, { type: 'triangle', gain: 0.2, slideTo: 980 }); },
  reelTick() { tone(1900 + Math.random() * 500, 0.03, { type: 'square', gain: 0.035 }); },
  strain() { tone(140, 0.22, { type: 'sawtooth', gain: 0.05, slideTo: 190 }); },
  snap()   { noise(0.16, { gain: 0.3, low: 1200, high: 5000 }); tone(300, 0.3, { gain: 0.12, slideTo: 70 }); },
  escape() { noise(0.4, { gain: 0.18, low: 300, high: 1400, sweepTo: 250 }); tone(660, 0.3, { gain: 0.1, slideTo: 330 }); },
  catchJingle(rare) {
    const base = rare ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
    base.forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.18, delay: i * 0.09 }));
  },
  coin()   { tone(1568, 0.09, { type: 'square', gain: 0.07 }); tone(2093, 0.22, { type: 'square', gain: 0.07, delay: 0.07 }); },
  buy()    { sfx.coin(); tone(784, 0.25, { type: 'triangle', gain: 0.14, delay: 0.12 }); },
  denied() { tone(196, 0.18, { type: 'square', gain: 0.08 }); tone(147, 0.24, { type: 'square', gain: 0.08, delay: 0.12 }); },
  page()   { noise(0.12, { gain: 0.1, low: 900, high: 3600 }); },
  dusk()   { [392, 330, 262].forEach((f, i) => tone(f, 0.7, { type: 'triangle', gain: 0.14, delay: i * 0.28 })); },
};

// Gentle lake ambience: filtered noise swells (waves) plus occasional soft bird chirps.
export function startAmbient() {
  if (!enabled || ambientNodes || !ensure()) return;
  const len = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 520;
  const g = ctx.createGain(); g.gain.value = 0.05;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
  const lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
  lfo.connect(lfoGain).connect(g.gain);
  src.connect(filter).connect(g).connect(master);
  src.start(); lfo.start();
  const chirpTimer = setInterval(() => {
    if (!enabled || Math.random() < 0.45) return;
    const f = 2200 + Math.random() * 1400;
    tone(f, 0.12, { gain: 0.03, slideTo: f * 1.25 });
    tone(f * 1.1, 0.1, { gain: 0.025, slideTo: f * 0.9, delay: 0.16 });
  }, 4200);
  ambientNodes = { src, lfo, chirpTimer };
}

export function stopAmbient() {
  if (!ambientNodes) return;
  try { ambientNodes.src.stop(); ambientNodes.lfo.stop(); } catch { /* already stopped */ }
  clearInterval(ambientNodes.chirpTimer);
  ambientNodes = null;
}
