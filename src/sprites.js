/* Zoran's Doom shooter — procedural sprites drawn with Canvas 2D at startup (no image files). */
(function (root) {
'use strict';
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/* converts a canvas into a column-major Uint32 sprite with binary alpha */
function toSprite(c, worldH, opts) {
  opts = opts || {};
  const w = c.width, h = c.height, id = c.getContext('2d').getImageData(0, 0, w, h).data; const data = new Uint32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (id[i + 3] > 110) data[x * h + y] = ((255 << 24) | (id[i + 2] << 16) | (id[i + 1] << 8) | id[i]) >>> 0; }
  return { w, h, data, worldH, lift: opts.lift || 0, bright: !!opts.bright, canvas: c };
}
function paint(w, h, fn, worldH, opts) { const c = cv(w, h); const g = c.getContext('2d'); fn(g, w, h); return toSprite(c, worldH, opts); }
function rg(g, x, y, r, c0, c1) { const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); return gr; }
function ellipse(g, x, y, rx, ry, fill, rot) { g.beginPath(); g.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), rot || 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
function poly(g, pts, fill, stroke) { g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = fill; g.fill(); if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); } }
function blood(g, x, y, s, n, seed) { let r = seed || 3; const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280; }; for (let i = 0; i < n; i++) ellipse(g, x + (rnd() - 0.5) * s, y + (rnd() - 0.5) * s * 0.6, 1 + rnd() * s * 0.15, 1 + rnd() * s * 0.1, i % 2 ? '#8a0808' : '#c01010'); }

/* ---------- humanoid soldiers (grunt / gunner / warlord) ---------- */
function soldier(g, W, H, o, pose) {
  g.save(); g.translate(W / 2, H); const s = W / 64; g.scale(s, s);
  const legY = -26, step = pose === 'walk0' ? 4 : pose === 'walk1' ? -4 : 0;
  if (pose === 'dead') {
    ellipse(g, 0, -4, 26, 4, '#5a0606'); blood(g, 0, -5, 40, 9, 7);
    ellipse(g, -4, -7, 20, 5, o.armor); ellipse(g, 14, -8, 6, 5, o.helmet); ellipse(g, -16, -6, 8, 3, o.armor2); ellipse(g, 4, -8, 5, 2, '#c01010');
    g.restore(); return;
  }
  if (pose === 'die1') { g.rotate(0.9); g.translate(10, 10); }
  if (pose === 'die0') { g.rotate(0.35); }
  // legs
  ellipse(g, -7 + step, legY + 13, 5, 13, o.armor2); ellipse(g, 7 - step, legY + 13, 5, 13, o.armor2);
  ellipse(g, -7 + step, -2, 6, 3, '#1a1a1a'); ellipse(g, 7 - step, -2, 6, 3, '#1a1a1a');
  // torso
  g.fillStyle = rg(g, 0, -38, 16, o.armorHi, o.armor); g.beginPath(); g.moveTo(-14, -50); g.lineTo(14, -50); g.lineTo(11, -24); g.lineTo(-11, -24); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke();
  g.fillStyle = o.belt; g.fillRect(-11, -28, 22, 4);
  if (o.chest) { g.fillStyle = o.chest; g.fillRect(-7, -46, 14, 9); }
  // arms + gun
  const aim = pose === 'atk' || pose === 'atk2';
  ellipse(g, -15, -42, 5, 9, o.armor); ellipse(g, 15, -42, 5, 9, o.armor);
  if (aim) {
    g.fillStyle = '#222'; g.fillRect(-4, -44, 8, o.gun === 'cannon' ? 26 : 18);
    if (o.gun === 'shotgun') { g.fillStyle = '#4a3020'; g.fillRect(-5, -36, 10, 6); }
    ellipse(g, -6, -38, 4, 4, o.skin); ellipse(g, 6, -38, 4, 4, o.skin);
    if (pose === 'atk2' || o.flashAll) { ellipse(g, 0, -16, 9, 7, '#fff2a0'); ellipse(g, 0, -16, 5, 4, '#ffffff'); }
  } else {
    g.fillStyle = '#222'; g.save(); g.translate(12, -36); g.rotate(-0.5); g.fillRect(-3, -14, 6, 26); g.restore();
    ellipse(g, 13, -32, 4, 4, o.skin);
  }
  if (o.gun === 'cannon') { g.fillStyle = '#3a3a3a'; g.fillRect(14, -54, 12, 30); ellipse(g, 20, -24, 6, 4, aim ? '#ffb030' : '#555'); }
  // head
  ellipse(g, 0, -56, 8, 8, o.skin);
  g.fillStyle = rg(g, 0, -60, 10, o.helmetHi, o.helmet); g.beginPath(); g.arc(0, -57, 9, Math.PI, 0); g.fill();
  if (o.horns) { poly(g, [-8, -60, -14, -72, -5, -63], '#d8d0b0'); poly(g, [8, -60, 14, -72, 5, -63], '#d8d0b0'); }
  g.fillStyle = pose === 'pain' ? '#ffffff' : o.visor; g.fillRect(-6, -57, 12, 3);
  if (pose === 'pain' || pose === 'die0' || pose === 'die1') blood(g, 0, -40, 20, 6, pose.length);
  g.restore();
}
/* ---------- fiend (imp-like caster) ---------- */
function fiend(g, W, H, pose) {
  g.save(); g.translate(W / 2, H); const s = W / 64; g.scale(s, s);
  const skin = '#8a4a2a', hi = '#c07a48';
  if (pose === 'dead') { ellipse(g, 0, -4, 24, 4, '#4a0a04'); blood(g, 0, -5, 36, 8, 5); ellipse(g, -3, -7, 18, 5, skin); ellipse(g, 12, -8, 6, 4, hi); g.restore(); return; }
  if (pose === 'die0') g.rotate(-0.3); if (pose === 'die1') { g.rotate(-1.0); g.translate(-12, 8); }
  const step = pose === 'walk0' ? 4 : pose === 'walk1' ? -4 : 0;
  // legs (digitigrade)
  poly(g, [-10 + step, -28, -4 + step, -28, -7 + step, -14, -2 + step, 0, -12 + step, 0, -14 + step, -14], skin);
  poly(g, [4 - step, -28, 10 - step, -28, 14 - step, -14, 12 - step, 0, 2 - step, 0, 7 - step, -14], skin);
  // torso hunched
  g.fillStyle = rg(g, 0, -40, 18, hi, skin); g.beginPath(); g.ellipse(0, -40, 14, 15, 0, 0, Math.PI * 2); g.fill();
  // spikes
  for (let i = -2; i <= 2; i++) poly(g, [i * 6 - 3, -50, i * 6, -60 + Math.abs(i) * 3, i * 6 + 3, -50], '#e8dcc0');
  // arms
  const up = pose === 'atk';
  if (up) { ellipse(g, -16, -54, 4, 10, skin, -0.4); ellipse(g, 16, -54, 4, 10, skin, 0.4); ellipse(g, 0, -66, 8, 7, '#ff9a20'); ellipse(g, 0, -66, 4, 4, '#fff0a0'); }
  else { ellipse(g, -16, -34, 4, 11, skin, 0.3); ellipse(g, 16, -34, 4, 11, skin, -0.3); poly(g, [-19, -24, -21, -18, -16, -22], '#eee'); poly(g, [19, -24, 21, -18, 16, -22], '#eee'); }
  // head
  ellipse(g, 0, -55, 8, 7, hi);
  poly(g, [-6, -59, -12, -68, -3, -61], '#d8d0b0'); poly(g, [6, -59, 12, -68, 3, -61], '#d8d0b0');
  ellipse(g, -3, -56, 2, 1.5, pose === 'pain' ? '#fff' : '#ffd200'); ellipse(g, 3, -56, 2, 1.5, pose === 'pain' ? '#fff' : '#ffd200');
  g.fillStyle = '#300'; g.fillRect(-4, -51, 8, 2);
  if (pose === 'pain' || pose === 'die0' || pose === 'die1') blood(g, 0, -42, 18, 6, 9);
  g.restore();
}
/* ---------- maw (charging beast) ---------- */
function maw(g, W, H, pose) {
  g.save(); g.translate(W / 2, H); const s = W / 64; g.scale(s, s);
  const skin = '#b05a78', hi = '#e090a8', dark = '#5a2038';
  if (pose === 'dead') { ellipse(g, 0, -5, 28, 5, '#4a0610'); blood(g, 0, -6, 44, 10, 4); ellipse(g, 0, -9, 22, 7, skin); poly(g, [-8, -12, -4, -6, 0, -12, 4, -6, 8, -12], '#eee'); g.restore(); return; }
  if (pose === 'die0') g.scale(1.05, 0.85); if (pose === 'die1') { g.scale(1.15, 0.5); }
  const step = pose === 'walk0' ? 3 : pose === 'walk1' ? -3 : 0;
  ellipse(g, -14 + step, -9, 7, 10, dark); ellipse(g, 14 - step, -9, 7, 10, dark);
  ellipse(g, -14 + step, -1, 8, 3, '#2a1018'); ellipse(g, 14 - step, -1, 8, 3, '#2a1018');
  g.fillStyle = rg(g, 0, -30, 26, hi, skin); g.beginPath(); g.ellipse(0, -28, 26, 20, 0, 0, Math.PI * 2); g.fill();
  // mouth
  const open = pose === 'atk' ? 12 : pose === 'pain' ? 9 : 5;
  ellipse(g, 0, -22, 17, open, '#3a0008');
  for (let i = -3; i <= 3; i++) { poly(g, [i * 5 - 2, -22 - open, i * 5, -22 - open + 5, i * 5 + 2, -22 - open], '#f4f0e0'); poly(g, [i * 5 - 2, -22 + open, i * 5, -22 + open - 5, i * 5 + 2, -22 + open], '#f4f0e0'); }
  ellipse(g, -9, -40, 3, 2.5, '#ffe000'); ellipse(g, 9, -40, 3, 2.5, '#ffe000'); ellipse(g, -9, -40, 1, 2, '#000'); ellipse(g, 9, -40, 1, 2, '#000');
  poly(g, [-16, -42, -24, -54, -12, -46], '#e8e0c8'); poly(g, [16, -42, 24, -54, 12, -46], '#e8e0c8');
  if (pose === 'pain' || pose === 'die0' || pose === 'die1') blood(g, 0, -30, 30, 8, 2);
  g.restore();
}
/* ---------- items & decor ---------- */
function itemSprites() {
  const S = {};
  S.stim = paint(32, 32, (g) => { g.fillStyle = '#ddd'; g.fillRect(12, 8, 8, 22); g.fillStyle = '#2ad04a'; g.fillRect(13, 16, 6, 13); g.fillStyle = '#999'; g.fillRect(11, 6, 10, 3); }, 0.3);
  S.medkit = paint(40, 32, (g) => { g.fillStyle = rg(g, 20, 16, 22, '#ffffff', '#b8b8b8'); g.fillRect(3, 9, 34, 22); g.strokeStyle = '#777'; g.strokeRect(3.5, 9.5, 33, 21); g.fillStyle = '#18a040'; g.fillRect(17, 12, 6, 16); g.fillRect(12, 17, 16, 6); g.fillStyle = '#666'; g.fillRect(15, 5, 10, 4); }, 0.33);
  S.orb = paint(32, 40, (g) => { ellipse(g, 16, 18, 14, 14, rg(g, 16, 18, 14, '#d8f0ff', '#1840c0')); ellipse(g, 11, 13, 4, 3, '#ffffff'); ellipse(g, 16, 37, 8, 2, '#103080'); }, 0.42, { lift: 0.1, bright: true });
  const vest = (c1, c2) => paint(40, 32, (g) => { g.fillStyle = rg(g, 20, 14, 22, c1, c2); g.beginPath(); g.moveTo(6, 6); g.lineTo(15, 3); g.lineTo(20, 8); g.lineTo(25, 3); g.lineTo(34, 6); g.lineTo(33, 30); g.lineTo(7, 30); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.5)'; g.stroke(); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(19, 9, 2, 20); }, 0.34);
  S.vest = vest('#7de07a', '#1a7a22'); S.plate = vest('#8ab8ff', '#1b3fa8');
  S.clip = paint(24, 24, (g) => { g.fillStyle = '#333'; g.fillRect(8, 6, 8, 16); g.fillStyle = '#d0a030'; g.fillRect(9, 3, 6, 4); }, 0.18);
  S.ammobox = paint(40, 28, (g) => { g.fillStyle = rg(g, 20, 14, 22, '#6a8a3a', '#2e4416'); g.fillRect(3, 8, 34, 18); for (let i = 0; i < 6; i++) { g.fillStyle = '#d8a828'; g.fillRect(6 + i * 5, 2, 3, 7); } g.fillStyle = '#ddd'; g.font = 'bold 7px monospace'; g.fillText('AMMO', 11, 21); }, 0.3);
  S.shells = paint(32, 24, (g) => { for (let i = 0; i < 4; i++) { g.fillStyle = '#c02020'; g.fillRect(5 + i * 6, 6, 5, 13); g.fillStyle = '#d8b040'; g.fillRect(5 + i * 6, 17, 5, 4); } }, 0.22);
  S.shellbox = paint(40, 28, (g) => { g.fillStyle = rg(g, 20, 14, 22, '#a04030', '#501810'); g.fillRect(3, 8, 34, 18); for (let i = 0; i < 6; i++) { g.fillStyle = '#d02020'; g.fillRect(6 + i * 5, 1, 4, 8); } g.fillStyle = '#ffd040'; g.fillRect(5, 15, 30, 3); }, 0.3);
  S.rocket = paint(16, 40, (g) => { g.fillStyle = '#9aa0a8'; g.fillRect(5, 8, 6, 26); poly(g, [5, 8, 8, 1, 11, 8], '#d03020'); poly(g, [3, 34, 5, 28, 5, 34], '#555'); poly(g, [13, 34, 11, 28, 11, 34], '#555'); }, 0.4);
  S.rocketbox = paint(48, 32, (g) => { g.fillStyle = rg(g, 24, 18, 26, '#8a7a50', '#3a3018'); g.fillRect(2, 12, 44, 18); for (let i = 0; i < 5; i++) { g.fillStyle = '#9aa0a8'; g.fillRect(6 + i * 8, 3, 5, 10); g.fillStyle = '#d03020'; g.fillRect(6 + i * 8, 1, 5, 3); } }, 0.36);
  const gun = (fn, w) => paint(w, 24, fn, 0.26);
  S.shotgun = gun((g) => { g.fillStyle = '#5a3a1e'; g.fillRect(2, 11, 18, 7); g.fillStyle = '#2a2a2e'; g.fillRect(16, 8, 40, 5); g.fillStyle = '#6a4a28'; g.fillRect(30, 13, 12, 4); }, 60);
  S.chaingun = gun((g) => { g.fillStyle = '#3a3a40'; g.fillRect(4, 8, 30, 10); for (let i = 0; i < 3; i++) { g.fillStyle = i % 2 ? '#666' : '#888'; g.fillRect(30, 7 + i * 4, 28, 3); } g.fillStyle = '#222'; g.fillRect(12, 16, 6, 7); }, 60);
  S.launcher = gun((g) => { g.fillStyle = '#4a5a3a'; g.fillRect(4, 6, 54, 11); g.fillStyle = '#2a2a2a'; g.fillRect(54, 5, 6, 13); g.fillStyle = '#222'; g.fillRect(20, 16, 6, 7); g.fillStyle = '#d0b020'; g.fillRect(10, 9, 8, 3); }, 64);
  const key = (c) => paint(24, 24, (g) => { g.fillStyle = c; g.fillRect(5, 4, 14, 18); g.fillStyle = '#111'; g.fillRect(7, 7, 10, 3); g.fillStyle = '#fff'; g.fillRect(8, 15, 8, 2); g.strokeStyle = '#000'; g.strokeRect(5.5, 4.5, 13, 17); }, 0.24, { bright: true });
  S.keyRed = key('#ff2a2a'); S.keyBlue = key('#3a7aff'); S.keyYellow = key('#ffd828');
  S.backpack = paint(32, 32, (g) => { g.fillStyle = rg(g, 16, 16, 18, '#9a7a4a', '#4a3218'); g.beginPath(); g.ellipse(16, 18, 12, 13, 0, 0, Math.PI * 2); g.fill(); g.fillStyle = '#3a2810'; g.fillRect(9, 16, 14, 3); }, 0.32);
  // decor
  S.lamp = paint(24, 72, (g) => { g.fillStyle = '#555a60'; g.fillRect(10, 18, 4, 50); g.fillRect(5, 66, 14, 5); ellipse(g, 12, 12, 9, 11, rg(g, 12, 12, 11, '#ffffff', '#a8d8ff')); }, 1.0, { bright: true });
  for (const f of [0, 1, 2]) S['torch' + f] = paint(24, 72, (g) => { g.fillStyle = '#3a2a22'; g.fillRect(9, 26, 6, 42); g.fillRect(4, 66, 16, 5); g.fillStyle = '#5a4030'; g.fillRect(5, 22, 14, 6); const h = [18, 22, 15][f]; poly(g, [5, 24, 8, 24 - h * 0.6, 12, 24 - h, 15, 24 - h * 0.7, 19, 24], '#ff6a10'); poly(g, [8, 24, 12, 24 - h * 0.7, 16, 24], '#ffe060'); }, 1.0, { bright: true });
  S.pillar = paint(32, 80, (g) => { const gr = g.createLinearGradient(4, 0, 28, 0); gr.addColorStop(0, '#4a4440'); gr.addColorStop(0.4, '#a09890'); gr.addColorStop(1, '#3a3430'); g.fillStyle = gr; g.fillRect(6, 6, 20, 70); g.fillStyle = '#6a625a'; g.fillRect(2, 0, 28, 7); g.fillRect(2, 74, 28, 6); g.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 12; y < 74; y += 12) g.fillRect(6, y, 20, 1); }, 1.0);
  S.barrel = paint(32, 40, (g) => { const gr = g.createLinearGradient(3, 0, 29, 0); gr.addColorStop(0, '#5a2a10'); gr.addColorStop(0.45, '#c86a20'); gr.addColorStop(1, '#4a2008'); g.fillStyle = gr; g.fillRect(4, 4, 24, 35); g.fillStyle = '#2a1206'; g.fillRect(4, 10, 24, 2); g.fillRect(4, 30, 24, 2); ellipse(g, 16, 4, 12, 3, '#3a1a08'); g.fillStyle = '#ffd020'; poly(g, [16, 15, 22, 26, 10, 26], '#ffd020'); g.fillStyle = '#000'; g.fillRect(15, 18, 2, 5); }, 0.52);
  // projectiles & particles
  for (const f of [0, 1]) S['fireball' + f] = paint(24, 24, (g) => { ellipse(g, 12, 12, 10 - f, 10 - f, rg(g, 12, 12, 11, '#fff6b0', '#ff4010')); ellipse(g, 12 + (f ? 3 : -3), 12, 4, 4, '#fffff0'); }, 0.26, { lift: 0.37, bright: true });
  S.rocketProj = paint(24, 24, (g) => { ellipse(g, 12, 12, 9, 9, rg(g, 12, 12, 10, '#ffffff', '#ff8a20')); ellipse(g, 12, 12, 4, 4, '#8a8a8a'); }, 0.2, { lift: 0.4, bright: true });
  for (const f of [0, 1, 2]) S['boom' + f] = paint(64, 64, (g) => { const r = 14 + f * 9; ellipse(g, 32, 32, r, r, rg(g, 32, 32, r, f === 2 ? '#a04010' : '#fff4a0', f === 2 ? '#401008' : '#ff3a00')); if (f < 2) ellipse(g, 26, 28, r * 0.4, r * 0.4, '#ffffd0'); }, 1.0, { lift: 0.0, bright: true });
  for (const f of [0, 1, 2]) S['puff' + f] = paint(16, 16, (g) => { ellipse(g, 8, 8, 3 + f * 2, 3 + f * 2, f === 0 ? '#ffffff' : f === 1 ? '#c8c8c8' : '#8a8a8a'); }, 0.14, { lift: 0.4 });
  for (const f of [0, 1, 2]) S['blood' + f] = paint(16, 16, (g) => { blood(g, 8, 8, 6 + f * 3, 4 + f, 11 + f); }, 0.16, { lift: 0.4 });
  for (const f of [0, 1]) S['fbhit' + f] = paint(32, 32, (g) => { ellipse(g, 16, 16, 8 + f * 5, 8 + f * 5, rg(g, 16, 16, 12, '#ffffa0', '#ff3010')); }, 0.45, { lift: 0.27, bright: true });
  S.smoke = paint(16, 16, (g) => { ellipse(g, 8, 8, 5, 5, '#9a9a9a'); }, 0.12, { lift: 0.44 });
  return S;
}
function enemySprites() {
  const S = {};
  const poses = ['walk0', 'walk1', 'atk', 'atk2', 'pain', 'die0', 'die1', 'dead'];
  const grunt = { skin: '#d0a080', armor: '#5a6a3a', armorHi: '#8a9a5a', armor2: '#3e4a28', belt: '#2a2a1a', helmet: '#4a4f50', helmetHi: '#8a9090', visor: '#ff3020', gun: 'rifle' };
  const gunner = { skin: '#c09070', armor: '#2e2e34', armorHi: '#5a5a64', armor2: '#1e1e22', belt: '#6a2a10', helmet: '#262628', helmetHi: '#6a6a70', visor: '#30d0ff', gun: 'shotgun', chest: '#d06010' };
  const warlord = { skin: '#7a2a1a', armor: '#5a1610', armorHi: '#a03020', armor2: '#3a0c08', belt: '#1a1a1a', helmet: '#2a1a18', helmetHi: '#6a3a30', visor: '#ffd000', gun: 'cannon', horns: true, chest: '#ffb020' };
  for (const p of poses) {
    S['grunt_' + p] = paint(64, 72, (g, w, h) => soldier(g, w, h, grunt, p), 0.84);
    S['gunner_' + p] = paint(64, 72, (g, w, h) => soldier(g, w, h, gunner, p), 0.84);
    S['warlord_' + p] = paint(112, 126, (g, w, h) => soldier(g, w, h, warlord, p), 1.5);
    S['fiend_' + p] = paint(64, 72, (g, w, h) => fiend(g, w, h, p === 'atk2' ? 'atk' : p), 0.86);
    S['maw_' + p] = paint(72, 64, (g, w, h) => maw(g, w, h, p === 'atk2' ? 'atk' : p), 0.74);
  }
  return S;
}
/* ---------- first-person weapons (drawn as canvases) ---------- */
function weaponSprites() {
  const out = {}; const W = 240, H = 170;
  const mk = (fn) => { const c = cv(W, H); const g = c.getContext('2d'); fn(g); return c; };
  const lin = (g, x0, x1, stops) => { const gr = g.createLinearGradient(x0, 0, x1, 0); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); return gr; };
  const steel = ['#16161a', '#3a3c44', '#8a8e9a', '#4a4c56', '#121216'];
  const glove = (g, x, y, s, rot) => {
    g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(s, s);
    g.fillStyle = lin(g, -30, 30, ['#2a1e16', '#5a4232', '#3a2a1e']); g.beginPath(); g.moveTo(-26, 60); g.lineTo(-22, 0); g.quadraticCurveTo(0, -14, 22, 0); g.lineTo(26, 60); g.closePath(); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = rg(g, -15 + i * 10, -4, 8, '#7a5a42', '#3a2818'); g.beginPath(); g.ellipse(-15 + i * 10, -2, 5.5, 8, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#1e1610'; g.fillRect(-24, 26, 48, 6); g.restore();
  };
  const flash = (g, x, y, r) => {
    g.save(); g.translate(x, y); const n = 9; g.beginPath();
    for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n + 0.2, rr = i % 2 ? r * 0.42 : r * (0.8 + ((i * 37) % 5) * 0.06); g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.75); }
    g.closePath(); const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, '#fff3a0'); gr.addColorStop(0.7, '#ff9a20'); gr.addColorStop(1, '#ff4a00'); g.fillStyle = gr; g.fill();
    ellipse(g, 0, 0, r * 0.3, r * 0.22, '#ffffff'); g.restore();
  };
  // fist
  const fist = (g, punch) => {
    if (!punch) { glove(g, 168, 150, 1.5, -0.25); glove(g, 66, 160, 1.2, 0.3); return; }
    g.save(); g.translate(120, 92); g.scale(2.1, 2.1);
    g.fillStyle = lin(g, -30, 30, ['#2a1e16', '#6a4e3a', '#3a2a1e']); g.beginPath(); g.roundRect ? g.roundRect(-26, -16, 52, 40, 12) : g.rect(-26, -16, 52, 40); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = rg(g, -18 + i * 12, -14, 9, '#8a6a50', '#3a2818'); g.beginPath(); g.ellipse(-18 + i * 12, -12, 6.5, 6, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#1e1610'; g.fillRect(-22, 22, 44, 30); g.restore();
  };
  out.fist = [mk(g => fist(g, false)), mk(g => fist(g, true))];
  // pistol
  const pistol = (g, fire) => {
    if (fire) flash(g, 120, 50, 34);
    g.fillStyle = lin(g, 98, 142, steel); g.beginPath(); g.moveTo(106, 62); g.lineTo(134, 62); g.lineTo(144, 138); g.lineTo(96, 138); g.closePath(); g.fill();
    g.fillStyle = '#0c0c0e'; g.fillRect(116, 58, 8, 8); ellipse(g, 120, 63, 5, 3, '#050505');
    g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(118, 66, 4, 66);
    g.fillStyle = '#222'; for (let y = 104; y < 134; y += 5) g.fillRect(100 + (y - 104) * 0.06, y, 40 - (y - 104) * 0.12, 2);
    g.fillStyle = '#d02020'; g.fillRect(118, 70, 4, 3);
    glove(g, 120, 150, 1.0);
  };
  out.pistol = [mk(g => pistol(g, false)), mk(g => pistol(g, true))];
  // scattergun (pump)
  const shotgun = (g, fire, pump) => {
    const k = pump ? 16 : 0;
    if (fire) flash(g, 120, 30, 50);
    g.fillStyle = lin(g, 102, 138, steel); g.beginPath(); g.moveTo(110, 30); g.lineTo(130, 30); g.lineTo(142, 120); g.lineTo(98, 120); g.closePath(); g.fill();
    ellipse(g, 120, 31, 10, 4, '#050505'); ellipse(g, 120, 31, 6, 2.5, '#000');
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(117, 34, 4, 84);
    // pump forend
    g.save(); g.translate(0, k);
    g.fillStyle = lin(g, 92, 148, ['#3a200e', '#8a5a2a', '#b07a3a', '#6a4018', '#2a1608']); g.beginPath(); g.moveTo(100, 84); g.lineTo(140, 84); g.lineTo(150, 134); g.lineTo(90, 134); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 90; y < 132; y += 7) g.fillRect(96, y, 48, 2);
    glove(g, 120, 146, 1.15); g.restore();
  };
  out.shotgun = [mk(g => shotgun(g, false)), mk(g => shotgun(g, true)), mk(g => shotgun(g, false, true))];
  // rotary gun
  const chain = (g, fire, rot) => {
    if (fire) flash(g, 120, 30, 40);
    for (let i = 0; i < 3; i++) { const off = [-10, 0, 10][(i + rot) % 3], shade = [0.7, 1, 0.8][(i + rot) % 3];
      g.fillStyle = lin(g, 112 + off, 128 + off, ['#101014', `rgba(${150 * shade | 0},${152 * shade | 0},${160 * shade | 0},1)`, '#101014']);
      g.beginPath(); g.moveTo(115 + off * 0.6, 34); g.lineTo(125 + off * 0.6, 34); g.lineTo(128 + off * 1.3, 112); g.lineTo(112 + off * 1.3, 112); g.closePath(); g.fill(); ellipse(g, 120 + off * 0.6, 34, 5, 2.5, '#050505'); }
    g.fillStyle = lin(g, 104, 136, steel); g.fillRect(104, 50, 32, 7); g.fillRect(102, 90, 36, 7);
    g.fillStyle = lin(g, 86, 154, ['#121216', '#3e4048', '#6a6e78', '#2a2c32', '#0e0e12']); g.beginPath(); g.moveTo(94, 108); g.lineTo(146, 108); g.lineTo(156, 170); g.lineTo(84, 170); g.closePath(); g.fill();
    g.fillStyle = '#c8a030'; g.fillRect(96, 116, 48, 3);
    glove(g, 76, 160, 1.0, 0.35); glove(g, 164, 160, 1.0, -0.35);
  };
  out.chaingun = [mk(g => chain(g, false, 0)), mk(g => chain(g, true, 1)), mk(g => chain(g, true, 2))];
  // rocket launcher
  const launcher = (g, fire) => {
    if (fire) flash(g, 120, 40, 44);
    g.fillStyle = lin(g, 86, 154, ['#1a2010', '#4a5a30', '#8a9a62', '#4a5a30', '#141a0c']); g.beginPath(); g.moveTo(96, 44); g.lineTo(144, 44); g.lineTo(162, 170); g.lineTo(78, 170); g.closePath(); g.fill();
    ellipse(g, 120, 45, 24, 9, '#2a3020'); ellipse(g, 120, 46, 18, 6.5, '#050505');
    g.fillStyle = '#e0b020'; g.beginPath(); g.moveTo(92, 92); g.lineTo(148, 92); g.lineTo(150, 100); g.lineTo(90, 100); g.closePath(); g.fill();
    g.fillStyle = '#1a1a1a'; g.fillRect(140, 56, 10, 22); g.fillStyle = '#40ff60'; g.fillRect(142, 58, 6, 4);
    glove(g, 70, 160, 1.0, 0.35); glove(g, 170, 160, 1.0, -0.35);
  };
  out.launcher = [mk(g => launcher(g, false)), mk(g => launcher(g, true))];
  return out;
}
/* ---------- status face (drawn into HUD) ---------- */
function drawFace(g, x, y, s, st) {
  g.save(); g.translate(x, y); g.scale(s / 64, s / 64);
  g.fillStyle = '#1a1208'; g.fillRect(0, 0, 64, 64);
  const hurt = st.level; // 0 healthy .. 4 nearly dead
  if (st.dead) { ellipse(g, 32, 34, 20, 24, '#8a6a58'); ellipse(g, 32, 40, 18, 18, '#6a1010'); g.strokeStyle = '#000'; g.lineWidth = 3; for (const ex of [24, 40]) { g.beginPath(); g.moveTo(ex - 4, 26); g.lineTo(ex + 4, 32); g.moveTo(ex + 4, 26); g.lineTo(ex - 4, 32); g.stroke(); } g.restore(); return; }
  ellipse(g, 32, 34, 20, 25, rg(g, 32, 30, 26, '#f0c098', '#a06a48'));
  g.fillStyle = '#4a3020'; g.beginPath(); g.ellipse(32, 14, 20, 9, 0, Math.PI, 0); g.fill(); g.fillRect(12, 12, 40, 6);
  const look = st.look || 0;
  for (const ex of [24, 40]) { ellipse(g, ex, 30, 5, st.ouch ? 5 : 3.5, '#fff'); ellipse(g, ex + look * 2.5, 30, 2, 2.5, st.god ? '#ffd000' : '#2a4a8a'); }
  g.strokeStyle = '#3a2010'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(18, 23 + (hurt > 2 ? 2 : 0)); g.lineTo(29, 24); g.moveTo(35, 24); g.lineTo(46, 23 + (hurt > 2 ? 2 : 0)); g.stroke();
  g.beginPath();
  if (st.ouch) { ellipse(g, 32, 48, 6, 7, '#3a0808'); }
  else if (st.grin) { g.arc(32, 44, 10, 0.15 * Math.PI, 0.85 * Math.PI); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
  else { g.moveTo(24, 48 + (hurt > 1 ? 2 : 0)); g.lineTo(40, 48 - (hurt > 1 ? 1 : 0)); g.stroke(); }
  if (hurt >= 1) blood(g, 18, 40, 8, 2 + hurt, 3);
  if (hurt >= 2) blood(g, 46, 22, 10, 2 + hurt, 5);
  if (hurt >= 3) { blood(g, 30, 16, 14, 4 + hurt, 8); ellipse(g, 40, 30, 6, 4, 'rgba(90,10,10,.8)'); }
  if (hurt >= 4) blood(g, 32, 40, 24, 10, 13);
  g.restore();
}
function buildSprites() { return Object.assign({}, itemSprites(), enemySprites()); }
root.BOSprites = { buildSprites, weaponSprites, drawFace };
})(typeof window !== 'undefined' ? window : globalThis);
