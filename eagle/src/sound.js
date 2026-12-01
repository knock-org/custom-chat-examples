// Opt-in sound, synthesised with WebAudio: nothing is created or decoded until the visitor turns sound on.
// Cues: whoosh, clack, gulp, call, tweet, screech. Gain is capped at .5, and sound stops while the tab is hidden.

const KEY = 'eagle-live:sound';
let ctx = null, master = null, on = false;
try { on = localStorage.getItem(KEY) === '1'; } catch { /* storage blocked */ }

export const soundOn = () => on;
/** Call only from a user gesture: it is what unlocks audio. */
export function setSound(value) {
  on = !!value;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch { /* storage blocked */ }
  if (on) ensure();
  else if (ctx) ctx.suspend();
}
export function unlock() { if (on) ensure(); }
function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });

function noise(seconds) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}
function env(gain, t, a, peak, r) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(peak, t + a);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + a + r);
}
const SYNTH = {
  whoosh() {
    const t = ctx.currentTime, n = noise(1), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'bandpass'; f.Q.value = 0.9;
    f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.45); f.frequency.exponentialRampToValueAtTime(320, t + 0.9);
    env(g, t, 0.35, 0.9, 0.55);
    n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + 1);
  },
  clack() {
    const t = ctx.currentTime, n = noise(0.05), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass'; f.frequency.value = 1800;
    env(g, t, 0.003, 0.6, 0.04);
    n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + 0.06);
  },
  gulp() {
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(80, t + 0.18);
    env(g, t, 0.01, 0.7, 0.2);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.25);
  },
  call() {
    for (let k = 0; k < 3; k++) {
      const t = ctx.currentTime + k * 0.16, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(2300, t); o.frequency.exponentialRampToValueAtTime(1700, t + 0.12);
      f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 3;
      env(g, t, 0.01, 0.35, 0.12);
      o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + 0.15);
    }
  },
  tweet() {
    for (let k = 0; k < 2; k++) {
      const t = ctx.currentTime + k * 0.11, o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(3200, t); o.frequency.exponentialRampToValueAtTime(4900, t + 0.07);
      env(g, t, 0.005, 0.4, 0.07);
      o.connect(g).connect(master); o.start(t); o.stop(t + 0.09);
    }
  },
  screech() {
    const t = ctx.currentTime, o = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square';
    o.frequency.setValueAtTime(3000, t); o.frequency.exponentialRampToValueAtTime(1900, t + 1.1);
    o2.frequency.setValueAtTime(3020, t); o2.frequency.exponentialRampToValueAtTime(1880, t + 1.1);
    lfo.frequency.value = 28; lg.gain.value = 140; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 2;
    env(g, t, 0.04, 0.45, 1.05);
    o.connect(f); o2.connect(f); f.connect(g).connect(master);
    [o, o2, lfo].forEach((x) => { x.start(t); x.stop(t + 1.15); });
  },
};
export function play(name) {
  if (!on || !ctx || document.hidden) return;
  try { SYNTH[name]?.(); } catch { /* sound is decoration */ }
}
