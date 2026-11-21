/* Zoran's Doom shooter — procedural textures (pure pixel math, no image files). */
(function (root) {
'use strict';
const BO = root.BO || (typeof require !== 'undefined' ? require('./engine.js') : null);
const S = 64;
function rgb(r, g, b) { r = r < 0 ? 0 : r > 255 ? 255 : r | 0; g = g < 0 ? 0 : g > 255 ? 255 : g | 0; b = b < 0 ? 0 : b > 255 ? 255 : b | 0; return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0; }
function noiseGrid(rng, n) { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rng(); return g; }
/* periodic value noise: period P grid cells across the 64px tile, so every texture tiles seamlessly */
function vnoise(g, x, y, P) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const m = (v) => ((v % P) + P) % P;
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1);
  const a = g[y0 * 64 + x0], b = g[y0 * 64 + x1], c = g[y1 * 64 + x0], d = g[y1 * 64 + x1];
  const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
function fbm(g, x, y, P, oct) { let v = 0, amp = 0.5, tot = 0; for (let o = 0; o < oct; o++) { const per = Math.min(64, P << o); v += vnoise(g, x * per / 64, y * per / 64, per) * amp; tot += amp; amp *= 0.5; } return v / tot; }
function make(fn, seed) {
  const rng = BO.makeRng(seed); const g = noiseGrid(rng, 64); const d = new Uint32Array(S * S);
  const nz = (x, y, sc, oct) => fbm(g, x, y, Math.max(1, Math.round(64 * sc / 4)), oct || 3);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) d[y * S + x] = fn(x, y, nz, rng);
  return d;
}
const GEN = {
  brick: () => make((x, y, nz, rng) => {
    const row = y >> 4, off = (row & 1) ? 16 : 0, bx = ((x + off) & 63) >> 5, by = y & 15, bxx = (x + off) & 31;
    const mortar = by === 0 || by === 15 || bxx === 0 || bxx === 31;
    const n = nz(x, y, 0.25, 4), tint = ((row * 7 + bx * 13) % 5) * 6;
    if (mortar) return rgb(48 + n * 20, 44 + n * 18, 40 + n * 16);
    const edge = (by === 1 || bxx === 1) ? 18 : (by === 14 || bxx === 30) ? -18 : 0;
    const v = 96 + n * 70 + tint + edge; return rgb(v * 1.02, v * 0.93, v * 0.84);
  }, 11),
  tech: () => make((x, y, nz) => {
    const px = x & 31, py = y & 31, n = nz(x, y, 0.3, 3);
    let v = 70 + n * 30; let r = v * 0.82, g = v * 0.9, b = v * 1.08;
    if (px === 0 || py === 0) { r += 40; g += 40; b += 45; } if (px === 31 || py === 31) { r -= 35; g -= 35; b -= 30; }
    if ((px === 4 || px === 27) && (py === 4 || py === 27)) { r = 170; g = 175; b = 180; }
    if (y >= 28 && y <= 35 && x > 6 && x < 58) { const glow = (y === 31 || y === 32) ? 1 : 0.6; r = 40 * glow; g = 170 * glow + n * 40; b = 220 * glow; }
    if (px > 8 && px < 23 && py > 10 && py < 21 && (py & 2)) { r -= 15; g -= 15; b -= 12; }
    return rgb(r, g, b);
  }, 23),
  rust: () => make((x, y, nz) => {
    const n = nz(x, y, 0.2, 4), streak = nz(x * 4, y, 0.0625, 2);
    let r = 120 + n * 70 - streak * 40, g = 64 + n * 40 - streak * 25, b = 34 + n * 20;
    if ((y & 31) === 0) { r -= 50; g -= 35; b -= 20; } if ((y & 31) === 1) { r += 30; g += 20; b += 10; }
    if (((x + 3) & 15) === 0 && ((y & 31) === 4 || (y & 31) === 27)) { r = 60; g = 40; b = 30; }
    return rgb(r, g, b);
  }, 37),
  flesh: () => make((x, y, nz) => {
    const n = nz(x, y, 0.5, 4), r1 = Math.abs(nz(x + 17, y + 5, 0.25, 3) - 0.5), r2 = Math.abs(nz(x + 40, y + 29, 0.5, 2) - 0.5);
    let r = 112 + n * 90, g = 34 + n * 34, b = 30 + n * 22;
    if (r1 < 0.045) { const k = 1 - r1 / 0.045; r -= 70 * k; g -= 22 * k; b -= 14 * k; }
    else if (r1 < 0.07) { r += 40; g += 14; }
    if (r2 < 0.03) { r = r * 0.55; g *= 0.5; b *= 0.6; }
    if (n > 0.7) { r += 40; g += 26; b += 10; }
    return rgb(r, g, b);
  }, 41),
  moss: () => make((x, y, nz) => {
    const row = y >> 4, off = (row & 1) ? 16 : 0, bxx = (x + off) & 31, by = y & 15;
    const n = nz(x, y, 0.3, 4), m = nz(x + 50, y, 0.15, 3);
    if (by === 0 || bxx === 0) return rgb(30, 36, 28);
    let v = 80 + n * 60; let r = v * 0.85, g = v, b = v * 0.8; if (m > 0.55) { r *= 0.6; g *= 1.05; b *= 0.5; }
    return rgb(r, g, b);
  }, 53),
  wood: () => make((x, y, nz) => {
    const pl = x >> 4, n = nz(x * 0.3, y * 3, 0.2, 3), grain = Math.sin((y * 0.39270 + n * 6 + pl * 3)) * 0.5 + 0.5;
    let v = 90 + grain * 50 + n * 20; if ((x & 15) === 0) v = 40;
    return rgb(v * 1.05, v * 0.72, v * 0.42);
  }, 59),
  door: () => make((x, y, nz) => {
    const n = nz(x, y, 0.3, 3); let v = 108 + n * 30; let r = v, g = v * 1.0, b = v * 1.06;
    if ((y & 7) === 0) { r -= 40; g -= 40; b -= 40; } if ((y & 7) === 1) { r += 25; g += 25; b += 25; }
    if (x < 3 || x > 60) { r = 60; g = 60; b = 66; }
    if (y > 50) { const s = ((x + y) >> 2) & 1; r = s ? 220 : 30; g = s ? 170 : 30; b = s ? 20 : 30; }
    if (y > 14 && y < 34 && Math.abs(x - 32) < (y - 14) * 0.6 && Math.abs(x - 32) > (y - 14) * 0.6 - 3) { r = 230; g = 150; b = 30; }
    return rgb(r, g, b);
  }, 61),
  jamb: () => make((x, y, nz) => { const n = nz(x, y, 0.4, 2); const v = 80 + n * 25 + ((y & 3) === 0 ? -20 : 0); return rgb(v, v, v * 1.05); }, 67),
  floorTile: () => make((x, y, nz) => {
    const n = nz(x, y, 0.3, 3), t = ((x >> 4) + (y >> 4)) & 1; let v = (t ? 92 : 76) + n * 28;
    if ((x & 15) === 0 || (y & 15) === 0) v = 42; return rgb(v, v * 0.97, v * 0.92);
  }, 71),
  floorGrate: () => make((x, y, nz) => {
    const n = nz(x, y, 0.3, 3); const hole = ((x & 7) > 1 && (x & 7) < 6) && ((y & 7) > 1 && (y & 7) < 6);
    if (hole) return rgb(14, 18, 22); const v = 82 + n * 40; return rgb(v * 0.9, v * 0.95, v);
  }, 73),
  floorDirt: () => make((x, y, nz) => { const n = nz(x, y, 0.22, 5); const p = nz(x + 7, y + 3, 0.6, 2); const v = 70 + n * 60 + (p > 0.7 ? 25 : 0); return rgb(v * 1.05, v * 0.82, v * 0.58); }, 79),
  floorRock: () => make((x, y, nz) => { const n = nz(x, y, 0.2, 5); const c = Math.abs(nz(x, y, 0.12, 2) - 0.5) < 0.03; let v = 64 + n * 60; if (c) return rgb(160, 50, 10); return rgb(v * 1.1, v * 0.66, v * 0.55); }, 83),
  ceilPanel: () => make((x, y, nz) => {
    const n = nz(x, y, 0.3, 2), px = x & 31, py = y & 31; let v = 74 + n * 20;
    if (px === 0 || py === 0) v = 40;
    if (px > 8 && px < 24 && py > 8 && py < 24) return rgb(225 - (px === 9 || py === 9 ? 30 : 0), 228, 235);
    return rgb(v, v, v * 1.06);
  }, 89),
  ceilDark: () => make((x, y, nz) => { const n = nz(x, y, 0.3, 3); let v = 44 + n * 26; if ((x & 15) === 0) v -= 20; if ((y & 31) < 3) v += 22; return rgb(v, v * 0.95, v * 0.9); }, 97),
  ceilRock: () => make((x, y, nz) => { const n = nz(x, y, 0.2, 5); const v = 40 + n * 46; return rgb(v * 1.15, v * 0.7, v * 0.6); }, 101)
};
function keyDoor(color) {
  const base = GEN.door(); const c = color === 'red' ? [220, 30, 30] : color === 'blue' ? [40, 90, 240] : [240, 210, 30];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const band = (x >= 4 && x <= 9) || (x >= 54 && x <= 59);
    const card = x > 24 && x < 40 && y > 20 && y < 42; const cardEdge = card && (x === 25 || x === 39 || y === 21 || y === 41);
    if (band || (card && !cardEdge)) { const k = band && (y & 3) === 0 ? 0.6 : 1; base[y * S + x] = rgb(c[0] * k, c[1] * k, c[2] * k); }
    if (cardEdge) base[y * S + x] = rgb(20, 20, 20);
    if (card && y > 34 && y < 38 && x > 27 && x < 37) base[y * S + x] = rgb(250, 250, 250);
  }
  return base;
}
const FONT = { E: ['111', '100', '110', '100', '111'], X: ['101', '101', '010', '101', '101'], I: ['111', '010', '010', '010', '111'], T: ['111', '010', '010', '010', '010'] };
function exitTex(on, sealed) {
  const d = GEN.tech();
  for (let y = 12; y < 52; y++) for (let x = 18; x < 46; x++) { const edge = x === 18 || x === 45 || y === 12 || y === 51; d[y * S + x] = edge ? rgb(20, 20, 24) : rgb(58, 60, 66); }
  const lamp = sealed ? [255, 40, 20] : on ? [40, 255, 80] : [255, 60, 40];
  for (let y = 15; y < 22; y++) for (let x = 28; x < 36; x++) d[y * S + x] = rgb(...lamp);
  // lever
  for (let y = 0; y < 16; y++) { const yy = on ? 40 - y : 26 + y; for (let x = 30; x < 34; x++) d[yy * S + x] = rgb(200, 200, 210); }
  const ky = on ? 24 : 42; for (let y = ky; y < ky + 5; y++) for (let x = 27; x < 37; x++) d[y * S + x] = rgb(200, 30, 30);
  // EXIT letters
  let cx = 17; for (const ch of 'EXIT') { const f = FONT[ch]; for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (f[j][i] === '1') for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) d[(55 + j) * S + cx + i * 2 + a] = rgb(on ? 60 : 250, on ? 250 : 70, 60); cx += 8; void 0; }
  if (sealed) for (let y = 12; y < 52; y++) for (let x = 18; x < 46; x++) if (((x + y) & 7) < 2) d[y * S + x] = rgb(140, 20, 10);
  return d;
}
function sky() {
  const W = 256, H = 128, d = new Uint32Array(W * H), rng = BO.makeRng(5);
  const g64 = noiseGrid(rng, 64); const sk = (x, y, P, o) => fbm(g64, x * 64 / W, y, P, o);
  const ridge = []; for (let x = 0; x < W; x++) ridge.push(92 + sk(x, 3.3, 8, 4) * 30 - 12);
  const ridge2 = []; for (let x = 0; x < W; x++) ridge2.push(104 + sk(x, 40.1, 16, 3) * 22 - 8);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const t = y / H, cl = sk(x, y * 0.5, 4, 4);
    let r = 40 + t * 200 + cl * 40, gg = 6 + t * t * 110 + cl * 20, b = 12 + t * 20;
    if (y > ridge[x]) { const k = (y - ridge[x]) / 30; r = 46 - k * 10; gg = 18; b = 20; }
    if (y > ridge2[x]) { r = 22; gg = 10; b = 12; }
    d[x * H + y] = rgb(r, gg, b); // stored column-major
  }
  return { w: W, h: H, data: d };
}
/* Builds all textures in transposed (column-major) layout, plus NL shade levels each. */
const NL = 32, BRIGHT = 25;
function transpose(d) { const t = new Uint32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) t[x * S + y] = d[y * S + x]; return t; }
function shadeLevels(d) {
  const out = [];
  for (let l = 0; l < NL; l++) { const m = l / BRIGHT; const o = new Uint32Array(d.length);
    for (let i = 0; i < d.length; i++) { const c = d[i]; let r = (c & 255) * m, g = ((c >> 8) & 255) * m, b = ((c >> 16) & 255) * m; o[i] = rgb(r, g, b); }
    out.push(o); }
  return out;
}
function buildTextures() {
  const raw = {};
  for (const name of BO.TEX) {
    if (GEN[name]) raw[name] = GEN[name]();
    else if (name === 'doorRed') raw[name] = keyDoor('red'); else if (name === 'doorBlue') raw[name] = keyDoor('blue'); else if (name === 'doorYellow') raw[name] = keyDoor('yellow');
    else if (name === 'exitOff') raw[name] = exitTex(false); else if (name === 'exitOn') raw[name] = exitTex(true); else if (name === 'exitSealed') raw[name] = exitTex(false, true);
  }
  const shaded = BO.TEX.map(n => shadeLevels(transpose(raw[n])));
  return { raw, shaded, sky: sky(), NL, BRIGHT, S };
}
const BOTex = { rgb, buildTextures, NL, BRIGHT, S };
root.BOTex = BOTex;
if (typeof module !== 'undefined' && module.exports) module.exports = BOTex;
})(typeof window !== 'undefined' ? window : globalThis);
