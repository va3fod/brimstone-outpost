/* Zoran's Doom shooter — software raycaster: textured walls, sliding doors, floor/ceiling casting, sky, lighting/fog, billboard sprites. */
(function (root) {
'use strict';
const BO = root.BO || (typeof require !== 'undefined' ? require('./engine.js') : null);
function Renderer(tex, sprites) {
  this.tex = tex; this.spr = sprites; this.w = 0; this.h = 0; this.zbuf = null; this.rowDist = null; this.list = [];
}
Renderer.prototype.resize = function (w, h) {
  this.w = w; this.h = h; this.zbuf = new Float32Array(w); this.rowDist = new Float32Array(h * 2 + 2); this.rowFog = new Float32Array(h * 2 + 2);
};
function fog(d) { const f = 1.55 / (1 + 0.24 * d); return f > 1 ? 1 : f; }
Renderer.prototype.spriteFor = function (W, o, kind) {
  const S = this.spr, t = W.time;
  if (kind === 'actor') {
    if (o.cls === 'enemy') {
      let pose;
      if (o.state === 'dead' || (o.state === 'dying' && o.stateT >= 0.6)) pose = 'dead';
      else if (o.state === 'dying') pose = o.stateT < 0.3 ? 'die0' : 'die1';
      else if (o.state === 'pain') pose = 'pain';
      else if (o.state === 'attack') pose = o.muzzle > 0 ? 'atk2' : 'atk';
      else if (o.state === 'chase') pose = (Math.floor(o.anim * 2) & 1) ? 'walk1' : 'walk0';
      else pose = 'walk0';
      return S[o.type + '_' + pose];
    }
    if (o.dead) return null;
    if (o.type === 'torch') return S['torch' + (Math.floor(t * 10 + o.id) % 3)];
    return S[o.type];
  }
  if (kind === 'item') return S[o.type];
  if (kind === 'proj') return o.type !== 'fireball' ? S.rocketProj : S['fireball' + (Math.floor(t * 12) & 1)];
  const fr = Math.min(2, Math.floor(o.t / o.life * 3));
  if (o.type === 'boom') return S['boom' + fr]; if (o.type === 'fbhit') return S['fbhit' + Math.min(1, fr)];
  if (o.type === 'smoke') return S.smoke; if (o.type === 'blood') return S['blood' + fr]; return S['puff' + fr];
};
/* out: Uint32Array w*h. opts: { planeLen, bobY, markSeen } */
Renderer.prototype.render = function (W, out, opts) {
  const w = this.w, h = this.h, L = W.L, Lw = L.w, Lh = L.h, kind = L.kind, doorAt = L.doorAt, doors = W.doors, light = W.light, seen = W.seen;
  const T = this.tex.shaded, sky = this.tex.sky, NL = this.tex.NL - 1, BR = this.tex.BRIGHT;
  const p = W.player, px = p.x, py = p.y, dirX = Math.cos(p.a), dirY = Math.sin(p.a), pl = opts.planeLen || 0.66;
  const planeX = -dirY * pl, planeY = dirX * pl, focal = w / (2 * pl);
  const horizon = Math.round(h / 2 + (opts.bobY || 0));
  const flashAdd = W.flash * 0.3;
  const zbuf = this.zbuf, rowDist = this.rowDist, rowFog = this.rowFog;
  for (let y = 0; y < h; y++) { const dy = Math.abs(y - horizon) + 0.5; const rd = 0.5 * focal / dy; rowDist[y] = rd; rowFog[y] = fog(rd); }
  const floorT = T[L.floorTex], ceilT = T[L.ceilTex], skyD = sky.data, skyH = sky.h, skyW = sky.w;
  const tJamb = BO.TID.jamb, tExitOn = BO.TID.exitOn, tSealed = BO.TID.exitSealed;
  const sealed = L.bossExit && W.bossAlive;
  const skyAny = L.sky.indexOf(1) >= 0;
  for (let x = 0; x < w; x++) {
    const camX = 2 * x / w - 1, rdx = dirX + planeX * camX, rdy = dirY + planeY * camX;
    let mx = px | 0, my = py | 0;
    const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx), ddy = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
    let stepX, stepY, sdx, sdy;
    if (rdx < 0) { stepX = -1; sdx = (px - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - px) * ddx; }
    if (rdy < 0) { stepY = -1; sdy = (py - my) * ddy; } else { stepY = 1; sdy = (my + 1 - py) * ddy; }
    let perp = 30, texId = 0, u = 0, side = 0, lc = my * Lw + mx, prevDoor = kind[lc] === 2, hit = false;
    // door in own cell
    if (prevDoor) { const d = doors[doorAt[lc]]; const t = BO.doorHitT(d, px, py, rdx, rdy, mx, my); if (t >= 0 && t <= Math.min(sdx, sdy)) { perp = t; hit = true; texId = d.tex; u = (d.horiz ? px + rdx * t - mx : py + rdy * t - my) - d.open; side = d.horiz ? 1 : 0; } }
    for (let n = 0; n < 128 && !hit; n++) {
      let t;
      if (sdx < sdy) { t = sdx; sdx += ddx; mx += stepX; side = 0; } else { t = sdy; sdy += ddy; my += stepY; side = 1; }
      if (mx < 0 || my < 0 || mx >= Lw || my >= Lh) { perp = t; texId = 0; hit = true; break; }
      const i = my * Lw + mx, k = kind[i];
      seen[i] = 1;
      if (k === 0) { lc = i; prevDoor = false; continue; }
      if (k === 1 || k === 3) {
        perp = t; hit = true;
        texId = k === 3 ? (W.exitOn[i] ? tExitOn : sealed ? tSealed : L.tex[i]) : (prevDoor ? tJamb : L.tex[i]);
        u = side === 0 ? py + rdy * t : px + rdx * t; u -= Math.floor(u);
        if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) u = 1 - u;
        break;
      }
      // door
      const d = doors[doorAt[i]]; const dt = BO.doorHitT(d, px, py, rdx, rdy, mx, my);
      if (dt >= 0 && dt <= Math.min(sdx, sdy)) { perp = dt; hit = true; texId = d.tex; u = (d.horiz ? px + rdx * dt - mx : py + rdy * dt - my) - d.open; side = d.horiz ? 1 : 0; break; }
      lc = i; prevDoor = true;
    }
    if (perp < 0.01) perp = 0.01;
    zbuf[x] = perp;
    const lineH = focal / perp, top = horizon - lineH / 2;
    let y0 = Math.ceil(top), y1 = Math.ceil(horizon + lineH / 2); if (y0 < 0) y0 = 0; if (y1 > h) y1 = h;
    let lv = ((light[lc] || 0.5) * fog(perp) * (side ? 0.84 : 1) + flashAdd) * BR; lv = lv > NL ? NL : lv < 0 ? 0 : lv | 0;
    const col = T[texId][lv]; let tx = (u * 64) | 0; tx = tx < 0 ? 0 : tx > 63 ? 63 : tx; const base = tx << 6;
    const step = 64 / lineH; let tp = (y0 - top) * step;
    for (let y = y0, o = y0 * w + x; y < y1; y++, o += w) { out[o] = col[base + ((tp | 0) & 63)]; tp += step; }
    // floor
    for (let y = y1 > horizon ? y1 : horizon + 1, o = y * w + x; y < h; y++, o += w) {
      const rd = rowDist[y], fx = px + rdx * rd, fy = py + rdy * rd; const cx = fx | 0, cy = fy | 0;
      const ci = (cy < 0 || cy >= Lh || cx < 0 || cx >= Lw) ? lc : cy * Lw + cx;
      let l = (light[ci] * rowFog[y] + flashAdd) * BR; l = l > NL ? NL : l | 0;
      out[o] = floorT[l][((((fx - cx) * 64) | 0) << 6) + (((fy - cy) * 64) | 0)];
    }
    // ceiling / sky
    let skyCol = 0; if (skyAny) { let ang = Math.atan2(rdy, rdx) / (Math.PI * 2); ang -= Math.floor(ang); skyCol = ((ang * skyW * 4) | 0) % skyW; }
    const yTop = y0 < horizon ? y0 : horizon;
    for (let y = 0, o = x; y < yTop; y++, o += w) {
      const rd = rowDist[y], fx = px + rdx * rd, fy = py + rdy * rd; const cx = fx | 0, cy = fy | 0;
      const ci = (cy < 0 || cy >= Lh || cx < 0 || cx >= Lw) ? lc : cy * Lw + cx;
      if (L.sky[ci]) { let sy = ((y - horizon) / (h * 0.75) + 1) * skyH | 0; sy = sy < 0 ? 0 : sy >= skyH ? skyH - 1 : sy; out[o] = skyD[skyCol * skyH + sy]; continue; }
      let l = (light[ci] * rowFog[y] + flashAdd) * BR; l = l > NL ? NL : l | 0;
      out[o] = ceilT[l][((((fx - cx) * 64) | 0) << 6) + (((fy - cy) * 64) | 0)];
    }
  }
  // ---- sprites ----
  const list = this.list; list.length = 0;
  const invDet = 1 / (planeX * dirY - dirX * planeY);
  const add = (o, kind) => { const sx = o.x - px, sy = o.y - py; const ty = invDet * (-planeY * sx + planeX * sy); if (ty < 0.15 || ty > 40) return; list.push({ o, kind, ty, tx: invDet * (dirY * sx - dirX * sy) }); };
  for (const a of W.actors) if (!(a.cls !== 'enemy' && a.dead)) add(a, 'actor');
  for (const it of W.items) if (!it.taken) add(it, 'item');
  for (const pr of W.projs) add(pr, 'proj');
  for (const q of W.parts) add(q, 'part');
  list.sort((a, b) => b.ty - a.ty);
  for (const s of list) {
    const spr = this.spriteFor(W, s.o, s.kind); if (!spr) continue;
    const ty = s.ty, sxc = (w / 2) * (1 + s.tx / ty);
    const sh = focal * spr.worldH / ty, sw = sh * spr.w / spr.h;
    const lift = s.kind === 'part' ? (s.o.z - spr.worldH / 2) : spr.lift;
    const bottom = horizon + focal * (0.5 - lift) / ty, top = bottom - sh;
    let x0 = Math.floor(sxc - sw / 2), x1 = Math.floor(sxc + sw / 2); if (x1 < 0 || x0 >= w) continue;
    let yA = Math.ceil(top), yB = Math.ceil(bottom); if (yA < 0) yA = 0; if (yB > h) yB = h; if (yA >= yB) continue;
    const ci = BO.cellIdx(W, s.o.x, s.o.y);
    let m;
    if (spr.bright || (s.o.muzzle > 0)) m = 256; else { m = ((light[ci] || 0.5) * fog(ty) + flashAdd) * 256; if (m > 320) m = 320; }
    m = m | 0;
    const data = spr.data, SH = spr.h, sstep = SH / sh;
    for (let x = x0 < 0 ? 0 : x0, xe = x1 >= w ? w - 1 : x1; x <= xe; x++) {
      if (ty >= zbuf[x]) continue;
      let tcol = (((x - (sxc - sw / 2)) / sw) * spr.w) | 0; if (tcol < 0 || tcol >= spr.w) continue;
      const cb = tcol * SH; let tp = (yA - top) * sstep;
      for (let y = yA, o = yA * w + x; y < yB; y++, o += w) {
        const c = data[cb + (tp | 0)]; tp += sstep;
        if (c === 0) continue;
        if (m === 256) { out[o] = c; continue; }
        let r = ((c & 255) * m) >> 8, g = (((c >> 8) & 255) * m) >> 8, b = (((c >> 16) & 255) * m) >> 8;
        if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
        out[o] = (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
      }
    }
  }
};
root.BORender = { Renderer };
})(typeof window !== 'undefined' ? window : globalThis);
