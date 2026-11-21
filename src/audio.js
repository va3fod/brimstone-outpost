/* Zoran's Doom shooter — all sound effects synthesized with WebAudio (no audio files). */
(function (root) {
'use strict';
const A = { ctx: null, master: null, muted: false, noise: null, last: {} };
A.init = function () {
  if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume().catch(() => {}); return; }
  const AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
  try { A.ctx = new AC(); } catch (e) { return; }
  A.master = A.ctx.createGain(); A.master.gain.value = A.muted ? 0 : 0.55;
  const comp = A.ctx.createDynamicsCompressor(); A.master.connect(comp); comp.connect(A.ctx.destination);
  const len = A.ctx.sampleRate * 1.5, buf = A.ctx.createBuffer(1, len, A.ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  A.noise = buf;
};
A.setMuted = function (m) { A.muted = !!m; if (A.master) A.master.gain.setTargetAtTime(A.muted ? 0 : 0.55, A.ctx.currentTime, 0.02); };
function out(vol, pan) {
  const g = A.ctx.createGain(); g.gain.value = vol;
  if (A.ctx.createStereoPanner && pan) { const p = A.ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(A.master); } else g.connect(A.master);
  return g;
}
function env(g, t, a, peak, dec) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function noise(dest, t, dur, type, f0, f1, peak, q) {
  const s = A.ctx.createBufferSource(); s.buffer = A.noise; const f = A.ctx.createBiquadFilter(); f.type = type || 'lowpass'; f.Q.value = q || 0.8;
  f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = A.ctx.createGain(); env(g, t, 0.004, peak, dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(dest, t, dur, type, f0, f1, peak, a) {
  const o = A.ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = A.ctx.createGain(); env(g, t, a || 0.005, peak, dur); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
}
const R = {
  pistol: (d, t) => { noise(d, t, 0.16, 'lowpass', 3200, 600, 0.9); tone(d, t, 0.12, 'sine', 160, 50, 0.8); },
  epistol: (d, t) => { noise(d, t, 0.15, 'lowpass', 2600, 500, 0.7); tone(d, t, 0.1, 'sine', 140, 50, 0.6); },
  shotgun: (d, t) => { noise(d, t, 0.38, 'lowpass', 2400, 260, 1.0); tone(d, t, 0.25, 'sine', 110, 38, 1.0); noise(d, t + 0.45, 0.08, 'bandpass', 1800, 0, 0.35, 4); noise(d, t + 0.58, 0.08, 'bandpass', 1400, 0, 0.35, 4); },
  eshotgun: (d, t) => { noise(d, t, 0.34, 'lowpass', 2000, 260, 0.8); tone(d, t, 0.2, 'sine', 100, 40, 0.8); },
  chaingun: (d, t) => { noise(d, t, 0.09, 'lowpass', 3600, 900, 0.7); tone(d, t, 0.07, 'square', 120, 60, 0.25); },
  launcher: (d, t) => { noise(d, t, 0.5, 'bandpass', 400, 2400, 0.7, 1.5); tone(d, t, 0.15, 'sine', 90, 40, 0.7); },
  boom: (d, t) => { noise(d, t, 0.9, 'lowpass', 1400, 120, 1.0); tone(d, t, 0.7, 'sine', 70, 25, 1.0); },
  punch: (d, t) => { noise(d, t, 0.1, 'lowpass', 900, 200, 0.9); tone(d, t, 0.08, 'sine', 90, 40, 0.8); },
  swing: (d, t) => { noise(d, t, 0.14, 'highpass', 900, 3000, 0.25); },
  door: (d, t) => { tone(d, t, 0.7, 'sawtooth', 52, 48, 0.25, 0.05); noise(d, t, 0.7, 'lowpass', 300, 200, 0.4); },
  doorclose: (d, t) => { tone(d, t, 0.5, 'sawtooth', 48, 44, 0.22, 0.05); noise(d, t + 0.45, 0.12, 'lowpass', 500, 100, 0.6); },
  item: (d, t) => { tone(d, t, 0.07, 'square', 880, 1200, 0.18); },
  weapon: (d, t) => { tone(d, t, 0.08, 'square', 523, 0, 0.18); tone(d, t + 0.08, 0.08, 'square', 659, 0, 0.18); tone(d, t + 0.16, 0.14, 'square', 784, 0, 0.18); },
  key: (d, t) => { tone(d, t, 0.12, 'triangle', 988, 0, 0.35); tone(d, t + 0.1, 0.2, 'triangle', 1318, 0, 0.35); },
  power: (d, t) => { tone(d, t, 0.45, 'triangle', 300, 1500, 0.35); },
  secret: (d, t) => { [523, 659, 784, 1046].forEach((f, i) => tone(d, t + i * 0.09, 0.18, 'triangle', f, 0, 0.3)); },
  noway: (d, t) => { tone(d, t, 0.16, 'square', 150, 110, 0.18); },
  switch: (d, t) => { noise(d, t, 0.05, 'bandpass', 2500, 0, 0.5, 3); tone(d, t + 0.05, 0.25, 'square', 220, 110, 0.2); },
  wswitch: (d, t) => { noise(d, t, 0.05, 'bandpass', 1800, 0, 0.25, 3); },
  pain: (d, t) => { tone(d, t, 0.22, 'sawtooth', 240, 130, 0.35); noise(d, t, 0.18, 'bandpass', 800, 400, 0.2, 2); },
  pdeath: (d, t) => { tone(d, t, 0.9, 'sawtooth', 260, 60, 0.4); noise(d, t, 0.8, 'lowpass', 900, 100, 0.3); },
  claw: (d, t) => { noise(d, t, 0.15, 'highpass', 1200, 4000, 0.4); },
  fireball: (d, t) => { noise(d, t, 0.45, 'bandpass', 300, 1200, 0.6, 1.2); },
  fbhit: (d, t) => { noise(d, t, 0.35, 'lowpass', 2000, 200, 0.6); },
  sight: (d, t, ty) => {
    if (ty === 'fiend') { noise(d, t, 0.5, 'bandpass', 1400, 600, 0.5, 3); tone(d, t, 0.4, 'sawtooth', 180, 120, 0.15); }
    else if (ty === 'maw') { tone(d, t, 0.7, 'sawtooth', 70, 50, 0.5, 0.05); noise(d, t, 0.6, 'lowpass', 500, 200, 0.4); }
    else if (ty === 'warlord') { tone(d, t, 1.4, 'sawtooth', 45, 35, 0.7, 0.1); tone(d, t, 1.4, 'square', 90, 70, 0.2, 0.1); noise(d, t, 1.2, 'lowpass', 400, 100, 0.5); }
    else { tone(d, t, 0.35, 'sawtooth', 120, 80, 0.3); noise(d, t, 0.3, 'bandpass', 600, 300, 0.25, 2); }
  },
  epain: (d, t, ty) => { tone(d, t, 0.18, 'sawtooth', ty === 'maw' ? 140 : 300, ty === 'maw' ? 90 : 180, 0.3); },
  edeath: (d, t, ty) => { tone(d, t, 0.6, 'sawtooth', ty === 'fiend' ? 260 : 180, 50, 0.35); noise(d, t + 0.35, 0.2, 'lowpass', 600, 100, 0.5); }
};
/* name, {x,y} listener {x,y,a} */
A.play = function (name, src, listener, type) {
  if (!A.ctx || A.muted || !R[name]) return;
  const now = A.ctx.currentTime; const key = name + (src ? '' : '_p');
  if (A.last[key] && now - A.last[key] < 0.03) return; A.last[key] = now;
  let vol = 1, pan = 0;
  if (src && listener && src.x != null) {
    const dx = src.x - listener.x, dy = src.y - listener.y, dist = Math.hypot(dx, dy);
    vol = 1 / (1 + dist * 0.22); if (vol < 0.04) return;
    const rel = Math.atan2(dy, dx) - listener.a; pan = Math.sin(rel) * 0.8;
  }
  try { R[name](out(vol, pan), now + 0.005, type); } catch (e) { /* ignore audio errors */ }
};
root.BOAudio = A;
})(typeof window !== 'undefined' ? window : globalThis);
