// audio.js — all sounds are synthesized with WebAudio. No audio files, no network.
let ctx = null;
let master = null;
let muted = false;
let noiseBuf = null;

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    const len = ctx.sampleRate * 1.2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
}

export function setMuted(m) {
  muted = m;
  if (master) master.gain.value = m ? 0 : 0.5;
}
export function isMuted() { return muted; }

function noiseSrc() {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  return s;
}
function env(g, t0, a, peak, dec) {
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec);
}

// Impact thud: volume scales with impact speed (0..1).
export function thud(v = 0.5) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const vv = Math.min(1, Math.max(0.05, v));
  const g = ctx.createGain(); env(g, t, 0.004, 0.5 * vv, 0.14 + 0.1 * vv);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320 + 500 * vv;
  const s = noiseSrc(); s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.3);
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  const g2 = ctx.createGain(); env(g2, t, 0.004, 0.55 * vv, 0.16);
  o.connect(g2); g2.connect(master); o.start(t); o.stop(t + 0.2);
}

export function place() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'triangle';
  o.frequency.setValueAtTime(340, t); o.frequency.exponentialRampToValueAtTime(190, t + 0.07);
  const g = ctx.createGain(); env(g, t, 0.003, 0.28, 0.09);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.12);
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.2;
  const g2 = ctx.createGain(); env(g2, t, 0.002, 0.12, 0.05);
  s.connect(f); f.connect(g2); g2.connect(master); s.start(t); s.stop(t + 0.08);
}

export function click() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 880;
  const g = ctx.createGain(); env(g, t, 0.002, 0.1, 0.05);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.06);
}

export function crack() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  for (let i = 0; i < 3; i++) {
    const s = noiseSrc();
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 900;
    const g = ctx.createGain(); env(g, t + i * 0.03, 0.002, 0.22, 0.05);
    s.connect(f); f.connect(g); g.connect(master); s.start(t + i * 0.03); s.stop(t + i * 0.03 + 0.08);
  }
}

export function explosion(big = 1) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(90, t + 0.7 * big);
  const g = ctx.createGain(); env(g, t, 0.006, 0.9, 0.8 * big);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 0.9 * big);
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.65 * big);
  const g2 = ctx.createGain(); env(g2, t, 0.005, 0.85, 0.7 * big);
  o.connect(g2); g2.connect(master); o.start(t); o.stop(t + 0.8 * big);
}

export function thunder() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const s = noiseSrc();
  const f = ctx.createBiquadFilter(); f.type = 'lowpass';
  f.frequency.setValueAtTime(320, t); f.frequency.exponentialRampToValueAtTime(60, t + 1.6);
  const g = ctx.createGain(); env(g, t, 0.05, 0.4, 1.7);
  s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + 1.9);
}

export function win() {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((n, i) => {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = n;
    const g = ctx.createGain(); env(g, t + i * 0.09, 0.005, 0.3, 0.35);
    o.connect(g); g.connect(master); o.start(t + i * 0.09); o.stop(t + i * 0.09 + 0.45);
  });
}

export function engine(on) {
  // tiny looped hum while driving; created lazily
  if (!ctx || muted) return;
  if (on && !engine._o) {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 70;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
    const g = ctx.createGain(); g.gain.value = 0.05;
    o.connect(f); f.connect(g); g.connect(master); o.start();
    engine._o = o; engine._g = g; engine._f = f;
  } else if (!on && engine._o) {
    try { engine._o.stop(); } catch { /* already stopped */ }
    engine._o = null;
  }
}
export function enginePitch(rpm01) {
  if (engine._o) {
    engine._o.frequency.value = 60 + 140 * rpm01;
    engine._f.frequency.value = 280 + 900 * rpm01;
  }
}
