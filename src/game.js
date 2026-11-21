/* Zoran's Doom shooter — app shell: screens, input (keyboard/mouse/touch), HUD, automap, loop, save. */
(function () {
'use strict';
const BO = window.BO, A = window.BOAudio;
const $ = (id) => document.getElementById(id);
const canvas = $('screen'), ctx = canvas.getContext('2d', { alpha: false });
const store = (() => { try { const k = '__bo_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } }; } })();
const loaded = BO.loadSave(store); let save = loaded.save;
A.muted = !!save.settings.mute;

/* ---------------- assets ---------------- */
const TEXS = window.BOTex.buildTextures();
const SPR = window.BOSprites.buildSprites();
const WPN = window.BOSprites.weaponSprites();
const renderer = new window.BORender.Renderer(TEXS, SPR);
const buf = document.createElement('canvas'); const bctx = buf.getContext('2d', { alpha: false });
let img = null, img32 = null;

/* ---------------- state ---------------- */
const G = { state: 'title', W: null, demo: null, demoAp: {}, ap: null, map: false, msgs: [], touch: false, cssW: 0, cssH: 0, dpr: 1, hudH: 0, viewH: 0,
  scale: 0.75, fps: 0, frames: 0, fpsT: 0, cpuAvg: 8, adaptT: 0, fixedScale: null, hudSig: '', lastErr: null, pendingDiffFor: null, levelSel: null, startT: 0 };
const isCoarse = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
G.touch = isCoarse();
G.scale = G.touch ? 0.55 : 0.75;
const hudC = document.createElement('canvas'), hctx = hudC.getContext('2d');

/* ---------------- layout ---------------- */
function layout() {
  const cssW = window.innerWidth, cssH = window.innerHeight; const dpr = Math.min(window.devicePixelRatio || 1, 2);
  G.cssW = cssW; G.cssH = cssH; G.dpr = dpr;
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  G.hudH = Math.round(Math.max(44, Math.min(78, cssH * 0.15, cssW * 0.13)));
  G.viewH = cssH - G.hudH;
  hudC.width = canvas.width; hudC.height = Math.round(G.hudH * dpr); G.hudSig = '';
  $('touch').style.height = G.viewH + 'px';
  sizeBuffer();
  updateTouchUI();
}
function sizeBuffer() {
  const s = G.fixedScale || G.scale;
  let bw = Math.round(G.cssW * s), bh = Math.round((G.state === 'title' ? G.cssH : G.viewH) * s);
  bw = Math.max(160, Math.min(1000, bw)); bh = Math.max(90, Math.min(700, bh));
  if (bw !== buf.width || bh !== buf.height || !img) { buf.width = bw; buf.height = bh; img = bctx.createImageData(bw, bh); img32 = new Uint32Array(img.data.buffer); renderer.resize(bw, bh); }
}
function planeLen(w, h) { const asp = w / h; return Math.max(0.5, Math.min(1.2, asp * 0.6)); }
function updateTouchUI() {
  const show = G.touch && (G.state === 'play');
  $('touch').classList.toggle('hidden', !show);
  $('rotate-hint').classList.toggle('hidden', !(show && G.cssH > G.cssW));
  canvas.style.cursor = G.state === 'play' && !G.touch ? 'none' : 'default';
}
window.addEventListener('resize', () => { layout(); });
window.addEventListener('orientationchange', () => setTimeout(layout, 150));

/* ---------------- screens ---------------- */
const SCREENS = ['s-title', 's-help', 's-diff', 's-levels', 's-pause', 's-options', 's-about', 's-done', 's-dead', 's-victory'];
let optionsReturn = 'title';
function show(id) { for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id); const b = id && $(id).querySelector('.btn.hot:not(.hidden), .btn:not(.hidden)'); if (b && !G.touch) try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
function toTitle() {
  G.state = 'title'; G.W = null; G.map = false; exitLock(); show('s-title'); refreshTitle(); updateTouchUI(); sizeBuffer();
  if (!G.demo) startDemo();
}
function refreshTitle() {
  const c = save.cur, b = $('b-continue');
  if (c) { b.classList.remove('hidden'); b.innerHTML = `Continue<small>Level ${c.level + 1}: ${BO.LEVELS[c.level].name} · ${BO.DIFFS[c.diff].name}</small>`; }
  else b.classList.add('hidden');
  $('title-hint').textContent = G.touch ? 'Tip: play with your phone sideways. Left thumb moves, right thumb turns.' : 'Tip: click the game to capture the mouse. Esc releases it and pauses.';
}
function toast(text, ms) { const t = $('toast'); t.textContent = text; t.classList.remove('hidden'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms || 3500); }
function buildDiffList(onPick) {
  const box = $('diff-list'); box.innerHTML = '';
  BO.DIFFS.forEach((d, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (i === save.diff ? ' hot' : ''); b.dataset.diff = i; b.innerHTML = `${d.name}<small>${d.blurb}</small>`; b.onclick = () => { A.init(); onPick(i); }; box.appendChild(b); });
  show('s-diff');
}
function buildLevelList() {
  const box = $('level-list'); box.innerHTML = '';
  BO.LEVELS.forEach((L, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.dataset.level = i; const best = save.best[i];
    const locked = i > save.unlocked; b.disabled = locked;
    b.innerHTML = `${i + 1}. ${L.name}<small>${locked ? 'Locked' : best ? `Best ${fmtTime(best.time)} · kills ${best.kills}% · secrets ${best.secrets}%` : 'Not finished yet'}</small>`;
    b.onclick = () => buildDiffList((d) => startLevel(i, d, BO.kitForLevel(i), true));
    box.appendChild(b);
  });
  show('s-levels');
}
function fmtTime(s) { s = Math.round(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function persist() { if (!BO.writeSave(store, save)) toast('Could not save progress (storage is full or blocked).'); }

/* ---------------- game flow ---------------- */
function startLevel(level, diff, carry, record) {
  A.init();
  G.W = BO.createWorld(level, diff, carry, { autoAim: save.settings.autoAim, seed: (Date.now() & 0xffff) + level });
  if (G.cheats) Object.assign(G.W.cheats, G.cheats);
  save.diff = diff;
  if (record) { save.cur = { level, diff, carry: BO.sanitizeCarry(carry) || BO.defaultCarry() }; persist(); }
  G.state = 'play'; G.map = false; G.msgs = []; G.ap = G.ap ? {} : null; show(null); sizeBuffer(); updateTouchUI();
  const ic = $('intro-card'); $('intro-title').textContent = `Level ${level + 1}: ${G.W.L.name}`; $('intro-text').textContent = G.W.L.intro;
  ic.classList.remove('hidden'); ic.style.opacity = '1'; clearTimeout(startLevel._t); clearTimeout(startLevel._t2);
  startLevel._t = setTimeout(() => { ic.style.opacity = '0'; }, 3200); startLevel._t2 = setTimeout(() => ic.classList.add('hidden'), 4100);
  if (!G.touch) requestLock();
}
function restartLevel() { const W = G.W; if (!W) return; startLevel(W.levelIndex, W.diffIndex, W.startCarry, false); }
function pauseGame() { if (G.state !== 'play') return; G.state = 'paused'; exitLock(); releaseAllInput(); show('s-pause'); updateTouchUI(); }
function resumeGame() { if (G.state !== 'paused') return; G.state = 'play'; show(null); updateTouchUI(); if (!G.touch) requestLock(); }
function onLevelDone() {
  const W = G.W; const r = BO.recordLevelDone(save, W); persist(); exitLock(); releaseAllInput();
  const last = W.levelIndex >= BO.LEVELS.length - 1;
  const rows = [['Kills', `${r.kills}%`], ['Items', `${r.items}%`], ['Secrets', `${r.secrets}%`], ['Time', fmtTime(r.time)], ['Par', fmtTime(r.par)]];
  if (last) {
    G.state = 'victory'; $('vic-diff').textContent = W.diff.name;
    $('vic-stats').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    show('s-victory');
  } else {
    G.state = 'done'; $('done-title').textContent = `${W.L.name} complete`;
    $('done-stats').innerHTML = rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    $('b-next').innerHTML = `Next: ${BO.LEVELS[W.levelIndex + 1].name}`; show('s-done');
  }
  updateTouchUI();
}
function onDeath() { G.state = 'dead'; exitLock(); releaseAllInput(); show('s-dead'); updateTouchUI(); }

/* ---------------- demo (title backdrop) ---------------- */
function startDemo() { G.demo = BO.createWorld(0, 1, BO.kitForLevel(2), { seed: 99 }); G.demo.cheats.god = true; G.demo.cheats.ammo = true; G.demoAp = {}; }

/* ---------------- input ---------------- */
const keys = {}; const inp = { usePulse: false, firePulse: false, mdx: 0, mouseFire: false, slot: -1, cycle: 0, tFire: false, tUse: false, tTurn: 0, sx: 0, sy: 0 };
function releaseAllInput() { for (const k in keys) keys[k] = false; inp.usePulse = inp.firePulse = false; inp.mouseFire = false; inp.tFire = false; inp.tUse = false; inp.sx = inp.sy = 0; inp.mdx = 0; inp.tTurn = 0; stickId = lookId = fireId = null; $('stick').classList.remove('active'); document.querySelectorAll('.tbtn.down').forEach(b => b.classList.remove('down')); }
function gather() {
  const k = keys, sens = save.settings.sens;
  const i = BO.blankInput();
  i.fwd = ((k.KeyW || k.ArrowUp) ? 1 : 0) - ((k.KeyS || k.ArrowDown) ? 1 : 0) + inp.sy;
  i.strafe = ((k.KeyD || k.Period) ? 1 : 0) - ((k.KeyA || k.Comma) ? 1 : 0) + inp.sx;
  i.turnAxis = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0);
  if (k.ShiftLeft || k.ShiftRight) { i.fwd *= 0.5; i.strafe *= 0.5; i.turnAxis *= 0.5; }
  i.turn = inp.mdx * 0.0023 * sens + inp.tTurn * 0.0068 * sens; inp.mdx = 0; inp.tTurn = 0;
  i.fire = inp.mouseFire || k.ControlLeft || k.ControlRight || inp.tFire || inp.firePulse;
  i.use = k.KeyE || k.Space || inp.tUse || inp.usePulse; inp.firePulse = false; inp.usePulse = false;
  i.slot = inp.slot; inp.slot = -1; i.cycle = inp.cycle; inp.cycle = 0;
  return i;
}
document.addEventListener('keydown', (e) => {
  A.init();
  if (G.state === 'play') {
    if (e.code === 'Tab') { e.preventDefault(); G.map = !G.map; return; }
    if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); pauseGame(); return; }
    if (/^Digit[1-7]$/.test(e.code)) { inp.slot = +e.code.slice(5) - 1; return; }
    if (e.code === 'KeyQ') { inp.cycle = 1; return; }
    if (e.code === 'KeyM') { setMute(!save.settings.mute); return; }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyE' || e.code === 'Space') inp.usePulse = true;
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') inp.firePulse = true;
    keys[e.code] = true; return;
  }
  if (G.state === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) { e.preventDefault(); resumeGame(); return; }
  if (G.state === 'dead' && (e.code === 'Enter' || e.code === 'Space' || e.code.startsWith('Control'))) { e.preventDefault(); restartLevel(); return; }
  if (e.code === 'Escape') { const back = document.querySelector('.screen:not(.hidden) [data-back]'); if (back) back.click(); else if (!$('s-options').classList.contains('hidden')) $('b-options-back').click(); }
});
document.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { releaseAllInput(); pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { releaseAllInput(); pauseGame(); } });
function requestLock() { try { const r = canvas.requestPointerLock && canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* not allowed */ } }
function exitLock() { try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* ignore */ } }
let hadLock = false;
document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === canvas; if (!l && hadLock && G.state === 'play') pauseGame(); hadLock = l; });
canvas.addEventListener('mousedown', (e) => {
  if (G.touch && e.sourceCapabilities && e.sourceCapabilities.firesTouchEvents) return;
  A.init();
  if (G.state === 'dead') { restartLevel(); return; }
  if (G.state !== 'play') return;
  if (!document.pointerLockElement) requestLock();
  if (e.button === 0) { inp.mouseFire = true; inp.firePulse = true; } else if (e.button === 2) { keys.KeyE = true; inp.usePulse = true; }
});
window.addEventListener('mouseup', (e) => { if (e.button === 0) inp.mouseFire = false; else if (e.button === 2) keys.KeyE = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('mousemove', (e) => { if (G.state !== 'play') return; if (document.pointerLockElement === canvas || inp.mouseFire) inp.mdx += e.movementX || 0; });
canvas.addEventListener('wheel', (e) => { if (G.state === 'play') { e.preventDefault(); inp.cycle = e.deltaY > 0 ? 1 : -1; } }, { passive: false });

/* touch */
let stickId = null, lookId = null, fireId = null, sOX = 0, sOY = 0, lookX = 0, fireX = 0;
const touchLayer = $('touch');
function enableTouch() { if (!G.touch) { G.touch = true; layout(); refreshTitle(); } }
window.addEventListener('touchstart', () => { A.init(); enableTouch(); }, { passive: true });
function stickR() { return Math.max(40, Math.min(64, G.cssH * 0.14)); }
touchLayer.addEventListener('touchstart', (e) => {
  if (e.target.classList.contains('tbtn')) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.clientX < G.cssW * 0.42 && stickId === null) { stickId = t.identifier; sOX = t.clientX; sOY = t.clientY; const s = $('stick'); s.style.left = sOX + 'px'; s.style.top = sOY + 'px'; s.classList.add('active'); $('knob').style.transform = ''; }
    else if (lookId === null) { lookId = t.identifier; lookX = t.clientX; }
  }
}, { passive: false });
touchLayer.addEventListener('touchmove', (e) => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === stickId) {
      let dx = t.clientX - sOX, dy = t.clientY - sOY; const R = stickR(); const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      $('knob').style.transform = `translate(${dx}px,${dy}px)`;
      const nx = dx / R, ny = dy / R; inp.sx = Math.abs(nx) < 0.18 ? 0 : nx; inp.sy = Math.abs(ny) < 0.12 ? 0 : -ny;
    } else if (t.identifier === lookId) { inp.tTurn += t.clientX - lookX; lookX = t.clientX; }
    else if (t.identifier === fireId) { inp.tTurn += t.clientX - fireX; fireX = t.clientX; }
  }
}, { passive: false });
function touchEnd(e) {
  for (const t of e.changedTouches) {
    if (t.identifier === stickId) { stickId = null; inp.sx = inp.sy = 0; $('stick').classList.remove('active'); $('knob').style.transform = ''; const s = $('stick'); s.style.left = ''; s.style.top = ''; }
    if (t.identifier === lookId) lookId = null;
    if (t.identifier === fireId) { fireId = null; inp.tFire = false; $('t-fire').classList.remove('down'); }
  }
}
touchLayer.addEventListener('touchend', touchEnd); touchLayer.addEventListener('touchcancel', touchEnd);
function tbtn(id, down, up) {
  const el = $(id);
  el.addEventListener('touchstart', (e) => { e.preventDefault(); e.stopPropagation(); A.init(); el.classList.add('down'); down(e); }, { passive: false });
  const end = (e) => { e.preventDefault(); el.classList.remove('down'); if (up) up(e); };
  el.addEventListener('touchend', end, { passive: false }); el.addEventListener('touchcancel', end, { passive: false });
  el.addEventListener('mousedown', (e) => { e.preventDefault(); el.classList.add('down'); down(e); });
  el.addEventListener('mouseup', (e) => { el.classList.remove('down'); if (up) up(e); });
}
tbtn('t-fire', (e) => { inp.tFire = true; inp.firePulse = true; const t = e.changedTouches && e.changedTouches[0]; if (t) { fireId = t.identifier; fireX = t.clientX; } }, () => { inp.tFire = false; fireId = null; });
$('t-fire').addEventListener('touchmove', (e) => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === fireId) { inp.tTurn += t.clientX - fireX; fireX = t.clientX; } }, { passive: false });
tbtn('t-use', () => { inp.tUse = true; inp.usePulse = true; }, () => { inp.tUse = false; });
tbtn('t-wpn', () => { inp.cycle = 1; });
tbtn('t-map', () => { G.map = !G.map; });
tbtn('t-pause', () => { pauseGame(); });
document.addEventListener('touchmove', (e) => { if (G.state === 'play') e.preventDefault(); }, { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());
$('s-dead').addEventListener('click', (e) => { if (e.target.id !== 'b-dead-title') restartLevel(); });

/* buttons */
$('b-new').onclick = () => { A.init(); buildDiffList((d) => startLevel(0, d, BO.defaultCarry(), true)); };
$('b-continue').onclick = () => { const c = save.cur; if (c) startLevel(c.level, c.diff, c.carry, false); };
$('b-levels').onclick = () => buildLevelList();
$('b-options').onclick = () => { optionsReturn = 'title'; openOptions(); };
$('b-options2').onclick = () => { optionsReturn = 'pause'; openOptions(); };
$('b-about').onclick = () => show('s-about');
$('b-help').onclick = () => show('s-help');
$('b-resume').onclick = resumeGame;
$('b-restart').onclick = () => { restartLevel(); };
$('b-quit').onclick = () => toTitle();
$('b-next').onclick = () => { const c = save.cur; if (c) startLevel(c.level, c.diff, c.carry, false); else toTitle(); };
$('b-done-title').onclick = () => toTitle();
$('b-retry').onclick = (e) => { e.stopPropagation(); restartLevel(); };
$('b-dead-title').onclick = (e) => { e.stopPropagation(); toTitle(); };
$('b-vic-title').onclick = () => toTitle();
document.querySelectorAll('[data-back]').forEach(b => { b.onclick = () => { const t = b.dataset.back; if (t === 'title') { show('s-title'); refreshTitle(); } }; });
$('ver').textContent = BO.VERSION;
function openOptions() {
  $('o-sound').checked = !save.settings.mute; $('o-fps').checked = save.settings.showFps; $('o-autoaim').checked = save.settings.autoAim;
  $('o-sens').value = save.settings.sens; $('o-sens-v').textContent = (+save.settings.sens).toFixed(1); show('s-options');
}
function setMute(m) { save.settings.mute = m; A.setMuted(m); persist(); if (G.state === 'play') G.msgs.push({ text: m ? 'Sound off' : 'Sound on', t: 0 }); }
$('o-sound').onchange = (e) => { A.init(); setMute(!e.target.checked); };
$('o-fps').onchange = (e) => { save.settings.showFps = e.target.checked; persist(); };
$('o-autoaim').onchange = (e) => { save.settings.autoAim = e.target.checked; if (G.W) G.W.autoAim = e.target.checked; persist(); };
$('o-sens').oninput = (e) => { save.settings.sens = +e.target.value; $('o-sens-v').textContent = (+e.target.value).toFixed(1); };
$('o-sens').onchange = () => persist();
$('b-options-back').onclick = () => { if (optionsReturn === 'pause') show('s-pause'); else { show('s-title'); refreshTitle(); } };
$('controls-help').innerHTML = '<b>Keyboard + mouse:</b> WASD move · mouse / ←→ turn · click or Ctrl fire · E / Space / right-click open · 1–5 or wheel / Q weapons · Tab map · Shift walk · M mute · Esc pause<br><b>Touch:</b> left thumb moves · drag right side to turn · FIRE (slide to aim) · USE opens doors and switches · WPN next weapon';

/* ---------------- HUD ---------------- */
function faceState(W) {
  const p = W.player; const level = p.hp >= 80 ? 0 : p.hp >= 60 ? 1 : p.hp >= 40 ? 2 : p.hp >= 20 ? 3 : 4;
  let look = [0, -1, 0, 1][Math.floor(W.time / 1.6) % 4];
  if (p.hurtT < 0.8 && p.hurtA != null) look = Math.abs(p.hurtA) < 0.4 ? 0 : p.hurtA > 0 ? 1 : -1;
  return { level, look, ouch: p.hurtT < 0.3 && p.dmgFlash > 0.5, grin: p.grinT > 0, dead: p.dead, god: W.cheats.god };
}
function drawHud(W) {
  const p = W.player, w = hudC.width, h = hudC.height, d = G.dpr;
  const fs = faceState(W); const wpn = BO.WEAPONS[p.weapon];
  const sig = [w, h, p.hp, p.armor, p.weapon, p.ammo.bullets, p.ammo.shells, p.ammo.rockets, p.keys.red, p.keys.blue, p.keys.yellow, p.owned.join(''), fs.level, fs.look, fs.ouch, fs.grin, fs.dead, fs.god, p.backpack, W.cheats.ammo].join(',');
  if (sig !== G.hudSig) {
    G.hudSig = sig; const g = hctx;
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#5a5048'); bg.addColorStop(0.08, '#3a3230'); bg.addColorStop(1, '#1e1a18'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.04)'; for (let x = 0; x < w; x += 7 * d) g.fillRect(x, 0, 1, h);
    const narrow = G.cssW < 560; const face = h - 6 * d;
    const cols = narrow ? [['AMMO', 1.1], ['HEALTH', 1.4], ['FACE', 0], ['ARMOR', 1.4], ['KEYS', 0.5]] : [['AMMO', 1.1], ['HEALTH', 1.4], ['ARMS', 1.1], ['FACE', 0], ['ARMOR', 1.4], ['KEYS', 0.5], ['STOCK', 1.6]];
    const tot = cols.reduce((s, c) => s + c[1], 0); const unit = (w - face - 8 * d * cols.length) / tot;
    let x = 4 * d;
    const big = (txt, cx, cw, color) => { g.font = `900 ${Math.round(h * 0.5)}px Impact,"Arial Black",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(txt, cx + cw / 2 + 2 * d, h * 0.42 + 2 * d); g.fillStyle = color || '#e8301a'; g.fillText(txt, cx + cw / 2, h * 0.42); };
    const label = (txt, cx, cw) => { g.font = `700 ${Math.round(h * 0.16)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = '#c8b8a8'; g.fillText(txt, cx + cw / 2, h - 5 * d); };
    const panel = (cx, cw) => { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(cx, 3 * d, cw, h - 6 * d); g.strokeStyle = 'rgba(255,255,255,.08)'; g.strokeRect(cx + 0.5, 3 * d + 0.5, cw - 1, h - 6 * d - 1); };
    for (const [name, wt] of cols) {
      const cw = name === 'FACE' ? face : unit * wt; panel(x, cw);
      if (name === 'AMMO') { big(wpn.ammo ? (W.cheats.ammo ? '∞' : String(p.ammo[wpn.ammo])) : '—', x, cw); label('AMMO', x, cw); }
      else if (name === 'HEALTH') { big(p.hp + '%', x, cw, p.hp <= 25 ? '#ff3a3a' : '#e8301a'); label('HEALTH', x, cw); }
      else if (name === 'ARMOR') { big(p.armor + '%', x, cw, p.armorClass === 2 ? '#5a9aff' : p.armorClass === 1 ? '#5ad05a' : '#e8301a'); label('ARMOR', x, cw); }
      else if (name === 'ARMS') {
        g.font = `800 ${Math.round(h * 0.24)}px system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 1; i < 5; i++) { const gx = x + cw * (0.17 + (i - 1) * 0.22); g.fillStyle = p.owned[i] ? (p.weapon === i ? '#ffd23a' : '#f0e0c8') : '#5a5048'; g.fillText(String(i + 1), gx, h * 0.38); }
        label('ARMS', x, cw);
      } else if (name === 'FACE') { window.BOSprites.drawFace(g, x, 3 * d, face, fs); }
      else if (name === 'KEYS') {
        const kc = { red: '#ff2a2a', blue: '#3a7aff', yellow: '#ffd828' }; let ky = 7 * d; const kh = (h - 14 * d) / 3;
        for (const k of ['red', 'blue', 'yellow']) { g.fillStyle = p.keys[k] ? kc[k] : 'rgba(255,255,255,.07)'; g.fillRect(x + cw * 0.25, ky, cw * 0.5, kh - 3 * d); ky += kh; }
      } else if (name === 'STOCK') {
        const mul = p.backpack ? 2 : 1; g.font = `700 ${Math.round(h * 0.2)}px ui-monospace,monospace`; g.textBaseline = 'middle';
        [['BULL', 'bullets'], ['SHEL', 'shells'], ['RCKT', 'rockets']].forEach(([n, k], j) => { const yy = h * (0.25 + j * 0.25); g.textAlign = 'left'; g.fillStyle = '#c8b8a8'; g.fillText(n, x + 6 * d, yy); g.textAlign = 'right'; g.fillStyle = '#ffd23a'; g.fillText(`${p.ammo[k]}/${BO.MAX_AMMO[k] * mul}`, x + cw - 6 * d, yy); });
      }
      x += cw + 8 * d;
    }
  }
  ctx.drawImage(hudC, 0, Math.round(G.viewH * d));
}
function drawWeapon(W) {
  const p = W.player; if (p.dead) return; const d = G.dpr; const id = BO.WEAPONS[p.weapon].id; const frames = WPN[id];
  let f = 0; const t = p.fireT;
  if (id === 'fist') f = t < 0.22 ? 1 : 0;
  else if (id === 'pistol' || id === 'launcher') f = t < 0.08 ? 1 : 0;
  else if (id === 'shotgun') f = t < 0.08 ? 1 : (t > 0.25 && t < 0.65) ? 2 : 0;
  else if (id === 'chaingun') f = t < 0.1 ? 1 + (p.refire & 1) : 0;
  const img = frames[f]; const vh = G.viewH * d, vw = G.cssW * d;
  const s = Math.min(vh * 0.56 / 170, vw * (vw < vh ? 0.85 : 0.5) / 240);
  const bob = p.bob; let ox = Math.cos(p.bobPhase) * bob * 14 * s, oy = Math.abs(Math.sin(p.bobPhase)) * bob * 12 * s + 6 * s;
  if (p.switchT > 0) { const k = p.switchT > 0.18 ? (0.36 - p.switchT) / 0.18 : p.switchT / 0.18; oy += k * 170 * s; }
  if (t < 0.15 && id !== 'fist') oy += (0.15 - t) * 40 * s;
  ctx.drawImage(img, Math.round(vw / 2 - 120 * s + ox), Math.round(vh - 170 * s + oy), Math.round(240 * s), Math.round(170 * s));
}
function drawAutomap(W) {
  const L = W.L, d = G.dpr, vw = G.cssW * d, vh = G.viewH * d; const p = W.player;
  ctx.fillStyle = 'rgba(0,0,0,.82)'; ctx.fillRect(0, 0, vw, vh);
  const cs = Math.max(6 * d, Math.min(vw / (L.w + 2), vh / (L.h + 2)));
  const ox = vw / 2 - p.x * cs, oy = vh / 2 - p.y * cs;
  const fitX = (vw - L.w * cs) / 2, fitY = (vh - L.h * cs) / 2; const bigMap = L.w * cs <= vw && L.h * cs <= vh;
  const X = bigMap ? fitX : ox, Y = bigMap ? fitY : oy;
  for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
    const i = y * L.w + x; if (!W.seen[i] && !W.cheats.map) continue; const k = L.kind[i];
    if (k === BO.K_EMPTY) { ctx.fillStyle = 'rgba(120,90,60,.25)'; ctx.fillRect(X + x * cs, Y + y * cs, cs, cs); continue; }
    if (k === BO.K_WALL) { const dd = W.doors; void dd; ctx.fillStyle = '#a03a1e'; }
    else if (k === BO.K_EXIT) ctx.fillStyle = '#3aff6a';
    else { const dr = W.doors[L.doorAt[i]]; ctx.fillStyle = dr.secret ? '#a03a1e' : dr.key === 'red' ? '#ff3030' : dr.key === 'blue' ? '#4a8aff' : dr.key === 'yellow' ? '#ffe030' : '#e0c060'; }
    ctx.fillRect(X + x * cs + 1, Y + y * cs + 1, cs - 2, cs - 2);
  }
  const px = X + p.x * cs, py = Y + p.y * cs; ctx.save(); ctx.translate(px, py); ctx.rotate(p.a); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cs * 0.8, 0); ctx.lineTo(-cs * 0.5, cs * 0.45); ctx.lineTo(-cs * 0.25, 0); ctx.lineTo(-cs * 0.5, -cs * 0.45); ctx.closePath(); ctx.fill(); ctx.restore();
  const s = W.stats; ctx.fillStyle = '#ffd0a0'; ctx.font = `700 ${14 * d}px system-ui,sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
  ctx.fillText(`${L.name}   Kills ${s.kills}/${s.totalKills}   Items ${s.items}/${s.totalItems}   Secrets ${s.secrets}/${s.totalSecrets}   ${fmtTime(s.time)}`, 10 * d, vh - 8 * d);
}
function drawOverlay(W) {
  const d = G.dpr, vw = G.cssW * d, vh = G.viewH * d, p = W.player;
  if (p.dmgFlash > 0) { ctx.fillStyle = `rgba(255,0,0,${Math.min(0.55, p.dmgFlash * 0.45)})`; ctx.fillRect(0, 0, vw, vh); }
  if (p.bonusFlash > 0) { ctx.fillStyle = `rgba(255,220,80,${p.bonusFlash * 0.28})`; ctx.fillRect(0, 0, vw, vh); }
  if (!G.map && !p.dead) { ctx.fillStyle = 'rgba(255,230,200,.55)'; ctx.fillRect(vw / 2 - 1 * d, vh / 2 - 6 * d, 2 * d, 4 * d); ctx.fillRect(vw / 2 - 1 * d, vh / 2 + 2 * d, 2 * d, 4 * d); ctx.fillRect(vw / 2 - 6 * d, vh / 2 - 1 * d, 4 * d, 2 * d); ctx.fillRect(vw / 2 + 2 * d, vh / 2 - 1 * d, 4 * d, 2 * d); }
  // messages
  G.msgs = G.msgs.filter(m => m.t < 3.2).slice(-3);
  ctx.font = `700 ${Math.round(14 * d)}px system-ui,sans-serif`; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  G.msgs.forEach((m, i) => { const y = (8 + i * 19) * d; ctx.fillStyle = '#000'; ctx.fillText(m.text, 11 * d, y + 1 * d); ctx.fillStyle = '#ffcf7a'; ctx.fillText(m.text, 10 * d, y); });
  if (save.settings.showFps) { ctx.textAlign = 'right'; ctx.fillStyle = '#9f9'; ctx.fillText(`${G.fps} fps · ${buf.width}×${buf.height}`, vw - (G.touch ? 120 : 10) * d, 8 * d); }
}

/* ---------------- loop ---------------- */
function handleEvents(W, silent) {
  for (const e of W.events) {
    if (e.type === 'sound') { if (!silent) A.play(e.s, e.x != null ? { x: e.x, y: e.y } : null, W.player, e.mt); }
    else if (e.type === 'msg') { if (!silent) G.msgs.push({ text: e.text, t: 0 }); }
    else if (e.type === 'levelDone') { if (!silent && W === G.W) onLevelDone(); }
  }
}
function stepWorld(W, dt, input, silent) {
  const n = Math.max(1, Math.ceil(dt / 0.025)); const sd = dt / n;
  for (let i = 0; i < n; i++) {
    const inpt = typeof input === 'function' ? input(sd) : input;
    BO.update(W, inpt, sd);
    handleEvents(W, silent);
    if (W.done) break;
    if (typeof input !== 'function') { input.turn = 0; input.slot = -1; input.cycle = 0; }
  }
}
function drawView(W, full) {
  const bw = buf.width, bh = buf.height;
  const p = W.player; const bobY = p.dead ? bh * 0.35 * Math.min(1, W.deadT * 2) : Math.sin(p.bobPhase * 2) * p.bob * bh * 0.012;
  renderer.render(W, img32, { planeLen: planeLen(bw, bh), bobY: bobY });
  bctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const d = G.dpr; ctx.drawImage(buf, 0, 0, Math.round(G.cssW * d), Math.round((full ? G.cssH : G.viewH) * d));
}
let last = performance.now();
function frame(ts) {
  requestAnimationFrame(frame);
  let dt = (ts - last) / 1000; last = ts; if (!(dt > 0)) dt = 0.016; if (dt > 0.1) dt = 0.1;
  const t0 = performance.now();
  try {
    if (G.state === 'title' && G.demo) {
      sizeBuffer();
      stepWorld(G.demo, dt, (sd) => BO.autopilot(G.demo, G.demoAp, sd), true);
      if (G.demo.done || G.demo.time > 90) startDemo();
      drawView(G.demo, true);
    } else if (G.W) {
      const W = G.W;
      if (G.state === 'play') {
        if (G.ap) stepWorld(W, dt, (sd) => BO.autopilot(W, G.ap, sd), false);
        else stepWorld(W, dt, gather(), false);
        for (const m of G.msgs) m.t += dt;
        if (W.player.dead && W.deadT > 1.3 && G.state === 'play') onDeath();
      }
      if (G.W) { drawView(G.W, false); drawWeapon(G.W); if (G.map) drawAutomap(G.W); drawOverlay(G.W); drawHud(G.W); }
    }
  } catch (err) { G.lastErr = String(err && err.stack || err); console.error(err); }
  const cpu = performance.now() - t0; G.cpuAvg = G.cpuAvg * 0.9 + cpu * 0.1;
  G.frames++; G.fpsT += dt; if (G.fpsT >= 1) { G.fps = Math.round(G.frames / G.fpsT); G.frames = 0; G.fpsT = 0; }
  G.adaptT += dt;
  if (G.adaptT > 1 && !G.fixedScale) {
    G.adaptT = 0; const target = 11;
    if ((G.cpuAvg > target || G.fps < 50) && G.scale > 0.34) { G.scale = Math.max(0.34, G.scale * 0.88); sizeBuffer(); }
    else if (G.cpuAvg < 6 && G.fps >= 57 && G.scale < 1) { G.scale = Math.min(1, G.scale * 1.06); sizeBuffer(); }
  }
}

/* ---------------- test / debug hooks ---------------- */
window.__game = {
  get state() { return G.state; },
  world: () => G.W,
  save: () => JSON.parse(JSON.stringify(save)),
  fps: () => G.fps, cpu: () => G.cpuAvg, buffer: () => [buf.width, buf.height], scale: () => G.scale, lastErr: () => G.lastErr, touch: () => G.touch,
  start: (level, diff, kit) => startLevel(level, diff == null ? 1 : diff, kit === 'default' ? BO.defaultCarry() : BO.kitForLevel(level), true),
  cheats: (c) => { G.cheats = c; if (G.W) Object.assign(G.W.cheats, c); },
  autopilot: (on) => { G.ap = on ? {} : null; },
  fastForward: (seconds) => { const W = G.W; if (!W || G.state !== 'play') return null; const ap = G.ap || {}; let t = 0; while (t < seconds && !W.done && G.state === 'play') { stepWorld(W, 0.05, (sd) => BO.autopilot(W, ap, sd), true); t += 0.05; } if (W.done && G.state === 'play') onLevelDone(); return { done: W.done, t }; },
  setScale: (s) => { G.fixedScale = s; sizeBuffer(); },
  info: () => { const W = G.W; if (!W) return null; const p = W.player; return { level: W.levelIndex, x: p.x, y: p.y, a: p.a, hp: p.hp, armor: p.armor, weapon: p.weapon, ammo: Object.assign({}, p.ammo), keys: Object.assign({}, p.keys), stats: Object.assign({}, W.stats), done: W.done, dead: p.dead, doors: W.doors.map(d => d.open), map: G.map, msgs: G.msgs.map(m => m.text) }; }
};

/* ---------------- boot ---------------- */
layout();
toTitle();
if (loaded.status === 'corrupt') toast('Your saved progress could not be read, so a fresh save was started (a backup copy was kept).', 6000);
requestAnimationFrame((t) => { last = t; frame(t); });
})();
