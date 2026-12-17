/* Little Empires drawing: isometric map, illustrated soldiers and buildings, fog of war, minimap.
   Soldiers, buildings, trees and rocks come from the design's artwork (../art/*.svg, loaded by art.js).
   The few buildings the artwork does not cover yet (Blacksmith, walls) are drawn in code. */
(function (LE) {
  'use strict';
  const D = LE.data, S = LE.sim, M = LE.map, A = LE.art;
  const R = (LE.render = {});
  const HW = 32, HH = HW * Math.tan(Math.PI / 6), TP = 16, SS = 2, ASS = 3; // half tile on screen (true 30-degree isometric, like the artwork), terrain pixels per tile, oversampling for drawn and illustrated sprites
  const UNIT_SCALE = { grk: 0.25, rom: 0.24, mac: 0.26, worker: 0.142 }, CAV = { grk: 'grk_cavalry', rom: 'rom_eques', mac: 'mac_cavalry' };
  let players = [];
  R.HW = HW; R.HH = HH;
  const cache = {};
  let terrainCv = null, fogCv = null, fogCtx = null, fogImg = null, fogVersion = -1, miniBase = null;
  R.effects = [];

  R.reset = function (g) { terrainCv = null; fogCv = null; fogVersion = -1; miniBase = null; R.effects = []; players = g ? g.state.players : []; };
  function team(o) { return D.teamOf(players[o] || { nation: 'grk' }); }
  function nation(o) { return (players[o] || { nation: 'grk' }).nation; }
  R.team = team;

  function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }
  function shade(hex, k) { // k<0 darker, k>0 lighter
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    const f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  function ell(c, x, y, rx, ry, fill) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); }
  function poly(c, pts, fill, stroke) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.stroke(); }
  }
  function line(c, x0, y0, x1, y1, col, w) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke(); }
  function rrect(c, x, y, w, h, r, fill) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = fill; c.fill(); }

  /* ---------- terrain ---------- */
  function buildTerrain(g) {
    const rt = g.rt, W = rt.W, H = rt.H, rnd = M.rng(g.state.seed + 99);
    terrainCv = mk(W * TP, H * TP);
    const c = terrainCv.getContext('2d');
    c.fillStyle = '#6F8C3C'; c.fillRect(0, 0, W * TP, H * TP);
    // soft patches of lighter and darker grass
    for (let i = 0; i < 900; i++) {
      const x = rnd() * W * TP, y = rnd() * H * TP, r = 10 + rnd() * 46;
      c.globalAlpha = 0.10 + rnd() * 0.12; ell(c, x, y, r, r * (0.6 + rnd() * 0.5), rnd() < 0.5 ? '#8AA651' : '#4E6A2B');
    }
    c.globalAlpha = 1;
    for (let pass = 0; pass < 3; pass++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = rt.terrain[y * W + x]; if (t === M.GRASS) continue;
      const px = x * TP, py = y * TP;
      if (pass === 0) { ell(c, px + 8, py + 8, 13, 13, '#C4A970'); }
      else if (pass === 1 && t !== M.SAND) { ell(c, px + 8, py + 8, 11.5, 11.5, t === M.FORD ? '#7DBBE0' : '#2F7FC1'); }
      else if (pass === 2) {
        if (t === M.WATER && rnd() < 0.5) { c.globalAlpha = 0.5; rrect(c, px + rnd() * 8, py + rnd() * 12, 5 + rnd() * 5, 1.6, 1, '#9CCBEF'); c.globalAlpha = 1; }
        if (t === M.FORD && rnd() < 0.8) ell(c, px + 3 + rnd() * 10, py + 3 + rnd() * 10, 2.4, 2, '#c9c3b2');
        if (t === M.SAND && rnd() < 0.3) ell(c, px + rnd() * 14, py + rnd() * 14, 1.2, 1.2, '#9A7C50');
      }
    }
    // little grass tufts and flowers
    for (let i = 0; i < 2600; i++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H); if (rt.terrain[y * W + x] !== M.GRASS) continue;
      const px = x * TP + rnd() * TP, py = y * TP + rnd() * TP, f = rnd();
      if (f < 0.12) ell(c, px, py, 1.3, 1.3, f < 0.06 ? '#F3E7B0' : '#D9C7E8'); else { c.globalAlpha = 0.5; ell(c, px, py, 2.2, 1.2, '#3E5520'); c.globalAlpha = 1; }
    }
  }
  function updateFog(g) {
    const rt = g.rt, W = rt.W, H = rt.H;
    if (!fogCv) { fogCv = mk(W, H); fogCtx = fogCv.getContext('2d'); fogImg = fogCtx.createImageData(W, H); }
    if (fogVersion === rt.visVersion) return;
    fogVersion = rt.visVersion;
    const d = fogImg.data;
    for (let i = 0; i < W * H; i++) {
      const a = rt.vis[i] ? 0 : rt.explored[i] ? 120 : 255;
      d[i * 4] = 11; d[i * 4 + 1] = 13; d[i * 4 + 2] = 18; d[i * 4 + 3] = a;
    }
    fogCtx.putImageData(fogImg, 0, 0);
  }

  /* ---------- sprites ---------- */
  function sprite(key, w, h, ox, oy, fn) {
    let s = cache[key];
    if (!s) {
      const cv = mk(w * SS, h * SS), c = cv.getContext('2d');
      c.scale(SS, SS); c.translate(ox, oy); c.lineJoin = 'round'; fn(c);
      s = cache[key] = { cv, w, h, ox, oy };
    }
    return s;
  }
  function blit(ctx, s, x, y, z, flip) {
    if (flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(s.cv, -s.ox * z, -s.oy * z, s.w * z, s.h * z); ctx.restore(); }
    else ctx.drawImage(s.cv, x - s.ox * z, y - s.oy * z, s.w * z, s.h * z);
  }
  function flagShape(c, shape, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    if (shape === 'circle') c.arc(x, y, r, 0, 7);
    else if (shape === 'square') c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
    else if (shape === 'triangle') { c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); }
    else if (shape === 'diamond') { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); }
    else if (shape === 'cross') { const t = r * 0.38; c.rect(x - t, y - r, t * 2, r * 2); c.rect(x - r, y - t, r * 2, t * 2); }
    else for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r * 1.1; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  }
  R.flagShape = flagShape;

  function drawUnit(c, d, team) {
    const L = d.look, skin = '#f3c9a3', bronze = '#d9a441', wood = '#7a5230', steel = '#cfd6dc';
    ell(c, 0, 0, L.mount ? 16 : 9, L.mount ? 5 : 3.6, 'rgba(0,0,0,.22)');
    let by = 0;
    if (L.mount) {
      const hc = d.cls === 'scout' ? '#c08a56' : '#8a5a3a', hd = shade(d.cls === 'scout' ? '#c08a56' : '#8a5a3a', -0.25);
      for (const x of [-10, -6, 6, 10]) rrect(c, x - 1.5, -11, 3, 11, 1.2, hd);
      c.beginPath(); c.moveTo(-13, -17); c.quadraticCurveTo(-21, -15, -18, -6); c.strokeStyle = '#3d2a1c'; c.lineWidth = 2.6; c.lineCap = 'round'; c.stroke();
      ell(c, 0, -15, 14, 7.5, hc);
      poly(c, [[7, -19], [13, -31], [19, -29], [14, -13]], hc);
      c.save(); c.translate(18, -30); c.rotate(0.5); ell(c, 0, 0, 6, 3.6, hc); c.restore();
      poly(c, [[12, -33], [14, -38], [16, -33]], hd);
      ell(c, 19.5, -30.5, 0.9, 0.9, '#222');
      line(c, 9, -22, 11, -30, '#3d2a1c', 2.2);
      by = -14;
    } else {
      rrect(c, -4.5, -8, 3.6, 8, 1.4, skin); rrect(c, 0.9, -8, 3.6, 8, 1.4, skin);
      rrect(c, -5, -2, 4.6, 2.2, 1, wood); rrect(c, 0.4, -2, 4.6, 2.2, 1, wood);
    }
    const worker = d.cls === 'worker', tunic = worker ? '#f1e6c8' : team.color;
    // weapon held behind the body
    if (L.weapon === 'pike') line(c, -7, by - 4, 3, by - 62, wood, 1.8), poly(c, [[3, by - 62], [1.6, by - 57], [4.6, by - 57.6]], steel);
    if (L.weapon === 'spear') line(c, -7, by - 4, -3, by - 42, wood, 1.8), poly(c, [[-2.6, by - 46], [-4.6, by - 40], [-1.2, by - 40.4]], steel);
    if (L.weapon === 'lance') line(c, -10, by - 8, 16, by - 34, wood, 1.9), poly(c, [[19, by - 37], [14, by - 34.6], [16.4, by - 31.6]], steel);
    if (L.weapon === 'javelin') line(c, -11, by - 22, 9, by - 34, wood, 1.4), poly(c, [[12, by - 36], [8, by - 35.4], [9.4, by - 32.4]], steel);
    rrect(c, -6.5, by - 21, 13, 15, 4.5, tunic);
    if (worker) { rrect(c, -6.5, by - 13, 13, 3, 1, team.color); }
    else { rrect(c, -6.5, by - 12, 13, 2.4, 1, shade(team.color, -0.35)); if (L.helmet !== 'none') rrect(c, -5, by - 20, 10, 6, 2, bronze); }
    if (L.veteran) rrect(c, -6.5, by - 21, 13, 3, 1.4, steel);
    ell(c, 0, by - 26, 6.6, 6.4, skin);
    ell(c, 2.4, by - 26.4, 0.95, 1.1, '#3a2a20'); ell(c, 5, by - 26.4, 0.85, 1.1, '#3a2a20');
    if (L.helmet === 'hat') { ell(c, 0, by - 30.4, 9.4, 2.8, '#e3c36a'); c.beginPath(); c.arc(0, by - 30.6, 5.2, Math.PI, 0); c.fillStyle = '#edd17f'; c.fill(); }
    else if (L.helmet === 'none') { c.beginPath(); c.arc(-0.6, by - 27.4, 6.8, Math.PI * 0.95, Math.PI * 1.95); c.fillStyle = '#5a3d28'; c.fill(); }
    else {
      c.beginPath(); c.arc(0, by - 27, 7, Math.PI, 0); c.lineTo(7, by - 25); c.lineTo(-7, by - 23); c.closePath(); c.fillStyle = bronze; c.fill();
      rrect(c, -7.4, by - 27, 3.4, 5.4, 1, bronze);
      if (L.helmet === 'crest') { c.beginPath(); c.ellipse(-0.6, by - 34, 6.4, 3.4, -0.15, Math.PI, 0); c.fillStyle = shade(team.color, -0.25); c.fill(); rrect(c, -6, by - 34.6, 11, 1.6, 0.8, '#f4ecd6'); }
    }
    // front arm and shield
    const sx = 5.5, sy = by - 13;
    if (L.shield === 'round') { ell(c, sx, sy, 8, 8.4, bronze); ell(c, sx, sy, 6.3, 6.7, team.color); flagShape(c, team.shape, sx, sy, 2.7, '#fff'); }
    else if (L.shield === 'oval') { ell(c, sx, sy + 1, 6.4, 10.4, shade(team.color, -0.3)); ell(c, sx, sy + 1, 5.2, 9.2, team.color); rrect(c, sx - 0.8, sy - 7, 1.6, 16, 0.8, bronze); ell(c, sx, sy + 1, 2, 2.4, bronze); }
    else if (L.shield === 'small' || L.shield === 'smallround') { ell(c, sx, sy, 5.4, 5.6, bronze); ell(c, sx, sy, 4, 4.2, team.color); }
    else if (L.shield === 'crescent') { ell(c, sx, sy, 6.6, 6.2, '#b98a52'); ell(c, sx, sy, 5.2, 4.8, team.color); ell(c, sx, sy - 6, 3.6, 2.6, tunic); }
    else rrect(c, 3.5, by - 18, 3.4, 9, 1.6, skin);
    if (L.weapon === 'sword') { line(c, 8, by - 14, 13, by - 27, steel, 2.4); line(c, 6.4, by - 15, 10.4, by - 13.4, bronze, 2); }
    if (L.weapon === 'bow') { c.beginPath(); c.arc(4, by - 16, 11, -1.1, 1.1); c.strokeStyle = wood; c.lineWidth = 1.9; c.stroke(); line(c, 9, by - 25.8, 9, by - 6.2, '#eee', 0.7); }
    if (L.weapon === 'sling') { line(c, 6, by - 15, 12, by - 28, '#6b4a2c', 1.1); ell(c, 12.4, by - 29, 2, 2, '#888'); }
  }
  /* an illustrated sprite: one .svg drawn once into a canvas, with (ax, ay) as its anchor in the file's own units */
  function artSprite(key, name, scale, ax, ay, extra) {
    let s = cache[key];
    if (!s) {
      const m = LE.artManifest[name], w = m.w * scale, h = m.h * scale, cv = mk(w * ASS, h * ASS), c = cv.getContext('2d');
      c.scale(ASS, ASS); c.drawImage(A.img[name], 0, 0, w, h);
      s = cache[key] = { cv, w, h, ox: (ax - m.x) * scale, oy: (ay - m.y) * scale };
      if (extra) extra(c, s);
    }
    return s;
  }
  function unitArt(type, owner) {
    if (type === 'worker') return 'u_worker';
    if (type === 'scout') return 'u_' + CAV[nation(owner)];
    return 'u_' + type;
  }
  R.unitSprite = function (type, owner) {
    const name = unitArt(type, owner);
    if (!A.has(name)) return sprite('u|' + type + '|' + owner, 72, 88, 32, 78, c => drawUnit(c, D.units[type], team(owner)));
    const m = LE.artManifest[name], sc = (type === 'worker' ? UNIT_SCALE.worker : UNIT_SCALE[name.slice(2, 5)]) * (type === 'scout' ? 0.9 : 1);
    return artSprite('ua|' + name + '|' + sc, name, sc, m.feet[0], m.feet[1]);
  };

  /* buildings are little isometric boxes with a roof, a team banner and a picture sign */
  const BLOOK = {
    gov: { h: 30, roof: 'gable', rh: 16, cols: true, inset: 0.3, flag: 2 },
    house: { h: 15, roof: 'gable', rh: 11, inset: 0.28 },
    granary: { h: 20, roof: 'hip', rh: 14, inset: 0.3 },
    lumber: { h: 12, roof: 'gable', rh: 9, inset: 0.4, open: true },
    mine: { h: 12, roof: 'gable', rh: 9, inset: 0.4, open: true },
    barracks: { h: 19, roof: 'flat', rh: 4, inset: 0.3, flag: 1 },
    tower: { h: 44, roof: 'flat', rh: 5, inset: 0.18, flag: 1 },
    market: { h: 13, roof: 'hip', rh: 15, inset: 0.4, stripes: true },
    range: { h: 16, roof: 'gable', rh: 10, inset: 0.35 },
    stable: { h: 16, roof: 'gable', rh: 12, inset: 0.3 },
    blacksmith: { h: 17, roof: 'gable', rh: 10, inset: 0.3, chimney: true },
    school: { h: 18, roof: 'gable', rh: 10, inset: 0.3, cols: true },
    healer: { h: 16, roof: 'hip', rh: 11, inset: 0.3, white: true },
    palisade: { h: 15, roof: 'none', inset: 0.12, logs: true },
    stonewall: { h: 19, roof: 'flat', rh: 3, inset: 0.06, stone: true }
  };
  function drawBuilding(c, type, team, era) {
    const d = D.buildings[type], L = BLOOK[type], w = d.w, h = d.h;
    const P = (x, y, z) => [(x - y) * HW, (x + y) * HH - (z || 0)];
    if (type === 'farm') {
      poly(c, [P(0.08, 0.08), P(1.92, 0.08), P(1.92, 1.92), P(0.08, 1.92)], '#b98d52', '#8a6534');
      for (let i = 0; i < 7; i++) { const t = 0.25 + i * 0.25; const a = P(t, 0.2), b = P(t, 1.8); line(c, a[0], a[1], b[0], b[1], i % 2 ? '#e9cf5d' : '#d4b648', 3); }
      const f = P(0.1, 1.9); line(c, f[0], f[1], f[0], f[1] - 10, '#7a5230', 1.5); flagShape(c, team.shape, f[0] + 4, f[1] - 9, 3.2, team.color);
      return;
    }
    const wall = L.stone ? '#b9bdc2' : L.logs ? '#a87b4a' : L.white ? '#f6f1e4' : era >= 2 ? '#ecdcb8' : '#d7b684';
    const roof = L.stone ? '#a3a8ae' : L.stripes ? team.color : era >= 2 ? '#cc5f43' : '#d8bb62';
    const a = L.inset, x0 = a, y0 = a, x1 = w - a, y1 = h - a, z = L.h;
    // shadow on the ground
    c.globalAlpha = 0.18; poly(c, [P(x0 + 0.2, y1), P(x1 + 0.25, y1 + 0.25), P(x1 + 0.25, y0 + 0.4), P(x1, y0)], '#000'); c.globalAlpha = 1;
    if (type === 'gov') poly(c, [P(0.08, 0.08), P(w - 0.08, 0.08), P(w - 0.08, h - 0.08), P(0.08, h - 0.08)], '#d9d2c0', '#b9b09a');
    poly(c, [P(x0, y1), P(x1, y1), P(x1, y1, z), P(x0, y1, z)], shade(wall, -0.12));
    poly(c, [P(x1, y0), P(x1, y1), P(x1, y1, z), P(x1, y0, z)], shade(wall, -0.28));
    if (L.logs) for (let i = 0; i < 4; i++) { const t = x0 + (x1 - x0) * (i + 0.5) / 4, p = P(t, y1, z), q = P(x1, y0 + (y1 - y0) * (i + 0.5) / 4, z); poly(c, [[p[0] - 4, p[1]], [p[0], p[1] - 6], [p[0] + 4, p[1]]], '#8c6238'); poly(c, [[q[0] - 4, q[1]], [q[0], q[1] - 6], [q[0] + 4, q[1]]], '#7a5230'); }
    if (L.open) { const p = P((x0 + x1) / 2, y1, 0); rrect(c, p[0] - 9, p[1] - 10 - 4, 14, 10, 2, '#5b4128'); }
    if (L.cols) for (let i = 0; i <= 4; i++) { const t = x0 + (x1 - x0) * i / 4, p = P(t, y1, 0); rrect(c, p[0] - 1.6, p[1] - z + 2, 3.2, z - 3, 1.2, '#fbf6e9'); const q = P(x1, y0 + (y1 - y0) * i / 4, 0); rrect(c, q[0] - 1.6, q[1] - z + 2, 3.2, z - 3, 1.2, '#e3dcc8'); }
    else if (!L.logs && !L.stone && !L.open) { // a door and a window
      const p = P(x0 + (x1 - x0) * 0.5, y1, 0); poly(c, [[p[0] - 4, p[1] - 2], [p[0] + 3, p[1] + 1.6], [p[0] + 3, p[1] - 9], [p[0] - 4, p[1] - 12.6]], '#6b4a2c');
      const q = P(x1, y0 + (y1 - y0) * 0.5, z * 0.55); poly(c, [[q[0] - 3, q[1] + 1.5], [q[0] + 3, q[1] - 1.5], [q[0] + 3, q[1] - 7], [q[0] - 3, q[1] - 4]], '#4d5d75');
    }
    const ym = (y0 + y1) / 2, xm = (x0 + x1) / 2, rh = L.rh || 0, e = 0.14;
    if (L.roof === 'gable') {
      poly(c, [P(x0 - e, y0 - e, z), P(x1 + e, y0 - e, z), P(x1 + e, ym, z + rh), P(x0 - e, ym, z + rh)], shade(roof, -0.3));
      poly(c, [P(x1 + e, y0 - e, z), P(x1 + e, y1 + e, z), P(x1 + e, ym, z + rh)], shade(wall, -0.2));
      poly(c, [P(x0 - e, y1 + e, z), P(x1 + e, y1 + e, z), P(x1 + e, ym, z + rh), P(x0 - e, ym, z + rh)], roof);
      for (let i = 1; i < 4; i++) { const t = i / 4, p0 = P(x0 - e, y1 + e - (y1 + e - ym) * t, z + rh * t), p1 = P(x1 + e, y1 + e - (y1 + e - ym) * t, z + rh * t); line(c, p0[0], p0[1], p1[0], p1[1], shade(roof, -0.14), 0.8); }
    } else if (L.roof === 'hip') {
      const ap = P(xm, ym, z + rh);
      poly(c, [P(x0 - e, y0 - e, z), P(x1 + e, y0 - e, z), ap], shade(roof, -0.35)); poly(c, [P(x0 - e, y0 - e, z), P(x0 - e, y1 + e, z), ap], shade(roof, -0.1));
      poly(c, [P(x1 + e, y0 - e, z), P(x1 + e, y1 + e, z), ap], shade(roof, -0.28)); poly(c, [P(x0 - e, y1 + e, z), P(x1 + e, y1 + e, z), ap], roof);
      if (L.stripes) { poly(c, [P(x0 + (x1 - x0) * 0.3, y1 + e, z), P(x0 + (x1 - x0) * 0.6, y1 + e, z), ap], '#fff6e0'); }
    } else if (L.roof === 'flat') {
      poly(c, [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], shade(wall, 0.12));
      const n = Math.max(2, Math.round(w * 2.2));
      for (let i = 0; i < n; i++) { const t0 = x0 + (x1 - x0) * i / n, t1 = t0 + (x1 - x0) / n * 0.55; poly(c, [P(t0, y1, z), P(t1, y1, z), P(t1, y1, z + rh), P(t0, y1, z + rh)], shade(wall, -0.05)); const s0 = y0 + (y1 - y0) * i / n, s1 = s0 + (y1 - y0) / n * 0.55; poly(c, [P(x1, s0, z), P(x1, s1, z), P(x1, s1, z + rh), P(x1, s0, z + rh)], shade(wall, -0.22)); }
    }
    if (L.chimney) { const p = P(x0 + 0.35, ym, z + rh * 0.5); rrect(c, p[0] - 3, p[1] - 12, 6, 13, 1, '#8d8478'); c.globalAlpha = 0.5; ell(c, p[0] + 2, p[1] - 17, 4, 3, '#eee'); ell(c, p[0] + 6, p[1] - 23, 5, 3.6, '#eee'); c.globalAlpha = 1; }
    if (L.flag || type === 'house' || d.sign) {
      const p = L.flag === 2 ? P(xm, ym, z + rh) : P(x0 + 0.1, y0 + 0.1, z + rh * 0.3), fh = L.flag === 2 ? 20 : 13;
      line(c, p[0], p[1], p[0], p[1] - fh, '#5b4128', 1.6);
      poly(c, [[p[0], p[1] - fh], [p[0] + (L.flag === 2 ? 15 : 10), p[1] - fh + 3], [p[0], p[1] - fh + (L.flag === 2 ? 11 : 8)]], team.color);
      flagShape(c, team.shape, p[0] + (L.flag === 2 ? 5 : 3.4), p[1] - fh + (L.flag === 2 ? 5.2 : 3.8), L.flag === 2 ? 2.6 : 1.8, '#fff');
    }
    if (d.sign) {
      const p = P(xm, y1, z * 0.5 + 8), q = [p[0] - (x1 - x0) * HW * 0.5 * 0.2, p[1] - 6];
      ell(c, q[0], q[1] + 1, 10.5, 10.5, 'rgba(0,0,0,.25)'); ell(c, q[0], q[1], 10, 10, '#fffaf0'); c.lineWidth = 1.6; c.strokeStyle = team.color; c.beginPath(); c.arc(q[0], q[1], 10, 0, 7); c.stroke();
      c.font = '13px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#333'; c.fillText(d.sign, q[0], q[1] + 1);
    }
  }
  function bldgArt(type, owner) { return type === 'gov' ? 'b_gov_' + nation(owner) : 'b_' + type; }
  R.bldgSprite = function (type, owner, era) {
    const d = D.buildings[type], name = bldgArt(type, owner), tm = team(owner);
    if (!A.has(name)) {
      const L = BLOOK[type] || { h: 0, rh: 0 };
      const w = (d.w + d.h) * HW + 24, top = (L.h || 0) + (L.rh || 0) + 34, h = (d.w + d.h) * HH + top + 10;
      return sprite('b|' + type + '|' + tm.color + '|' + era, w, h, d.h * HW + 12, top, c => drawBuilding(c, type, tm, 2));
    }
    // scale the artwork so its ground slab covers the footprint, and line the two centres up
    const m = LE.artManifest[name], sc = (d.w + d.h) * HW / m.slab.w * (type === 'gov' ? 1.18 : type === 'tower' ? 1.7 : 1);
    const s = artSprite('ba|' + name + '|' + tm.color, name, sc, m.slab.cx, m.slab.cy, type === 'gov' ? null : (c, sp) => {
      // a small pennant in the owner's colour at the left corner of the plot
      const x = sp.ox - (d.w + d.h) / 2 * HW + 9, y = sp.oy + (d.h - d.w) / 2 * HH - 2;
      if (x < 3 || y < 20) return;
      line(c, x, y, x, y - 19, '#3E2A0A', 1.6); poly(c, [[x, y - 19], [x + 11, y - 16], [x, y - 11]], tm.color, tm.dark); flagShape(c, tm.shape, x + 3.6, y - 15.2, 1.9, '#fff');
    });
    if (!s.fixed) { s.ox -= (d.w - d.h) / 2 * HW; s.oy -= (d.w + d.h) / 2 * HH; s.fixed = true; } // anchor at the plot's top corner
    return s;
  };
  function drawNode(c, t, v) {
    if (t === 'tree') {
      ell(c, 0, 0, 12, 4.5, 'rgba(0,0,0,.2)');
      if (v === 2) { rrect(c, -2, -12, 4, 12, 1, '#6b4a2c'); poly(c, [[-13, -10], [0, -32], [13, -10]], '#2f7d4b'); poly(c, [[-10, -22], [0, -42], [10, -22]], '#37915a'); poly(c, [[-7, -34], [0, -50], [7, -34]], '#43a469'); }
      else { rrect(c, -2.5, -14, 5, 14, 1.5, '#7a5230'); const g1 = v ? '#6f9d55' : '#3f9a4a', g2 = v ? '#84b168' : '#56b25a'; ell(c, -6, -22, 10, 9, g1); ell(c, 7, -24, 10, 9, g1); ell(c, 0, -32, 11, 10, g2); ell(c, -3, -35, 4, 3, shade(g2 === '#56b25a' ? '#56b25a' : '#84b168', 0.2)); }
    } else if (t === 'berry') {
      ell(c, 0, 0, 12, 4.5, 'rgba(0,0,0,.2)'); ell(c, -4, -7, 9, 7.5, '#3f8f45'); ell(c, 5, -8, 9, 8, '#4aa24f'); ell(c, 0, -13, 8, 6, '#58b35b');
      for (const [x, y] of [[-6, -7], [-1, -11], [4, -6], [8, -10], [1, -16], [-3, -3]]) ell(c, x, y, 2.1, 2.1, '#c2255c');
    } else if (t === 'deer') {
      ell(c, 0, 0, 11, 3.6, 'rgba(0,0,0,.2)');
      for (const x of [-7, -4, 4, 7]) rrect(c, x - 1, -9, 2, 9, 1, '#8b5e3c');
      ell(c, 0, -12, 10, 5.5, '#b9824f'); ell(c, -8, -13, 2.4, 2.2, '#f5e9d7'); poly(c, [[6, -14], [10, -22], [13, -21], [10, -11]], '#b9824f'); ell(c, 12.5, -22.5, 4, 2.8, '#b9824f'); ell(c, 14.4, -23, 0.8, 0.8, '#222');
      line(c, 11, -25, 9, -31, '#6b4a2c', 1.2); line(c, 9.6, -28, 12.4, -31, '#6b4a2c', 1); line(c, 13, -25, 14.6, -30, '#6b4a2c', 1.2);
    } else {
      const col = t === 'gold' ? '#9b958a' : t === 'iron' ? '#5f6368' : '#d2d2cc', bit = t === 'gold' ? '#f7c531' : t === 'iron' ? '#2f3438' : '#f4f4ee';
      ell(c, 0, 16, 30, 11, 'rgba(0,0,0,.2)');
      poly(c, [[-28, 16], [-22, -4], [-8, -14], [4, -6], [12, -18], [26, -2], [30, 16], [0, 28]], col);
      poly(c, [[-22, -4], [-8, -14], [-4, 6], [-16, 10]], shade(col, 0.16)); poly(c, [[12, -18], [26, -2], [16, 8], [6, 0]], shade(col, 0.1)); poly(c, [[-16, 10], [-4, 6], [6, 0], [16, 8], [0, 28]], shade(col, -0.12));
      if (t === 'stone') { line(c, -10, -2, -2, 14, '#aaa', 1); line(c, 8, -4, 12, 12, '#aaa', 1); line(c, -18, 6, 20, 10, '#aaa', 1); }
      else for (const [x, y, r] of [[-14, 2, 3.4], [-4, -6, 2.6], [8, 4, 3.8], [18, 0, 2.6], [0, 14, 3], [-8, 16, 2.2], [16, 14, 2.6]]) { ell(c, x, y, r, r * 0.8, bit); if (t === 'gold') ell(c, x - r * 0.3, y - r * 0.3, r * 0.3, r * 0.25, '#fff7c2'); }
    }
  }
  const TREES = ['n_oak', 'n_oak', 'n_olive', 'n_oak', 'n_pine'];
  R.nodeSprite = function (t, v) {
    const name = t === 'tree' ? TREES[v % 5] : 'n_' + t;
    if (!A.has(name)) return t === 'gold' || t === 'iron' || t === 'stone' ? sprite('n|' + t, 72, 60, 36, 26, c => drawNode(c, t, 0)) : sprite('n|' + t + v, 40, 62, 20, 54, c => drawNode(c, t, v % 3));
    const m = LE.artManifest[name];
    if (t === 'tree') return artSprite('na|' + name, name, name === 'n_pine' ? 1.75 : 1.55, m.feet[0], m.feet[1]);
    if (t === 'berry') return artSprite('na|' + name, name, 1.2, m.feet[0], m.feet[1]);
    if (t === 'deer') return artSprite('na|' + name, name, 0.5, m.x + m.w * 0.42, m.y + m.h * 0.93);
    return artSprite('na|' + name, name, 0.86, m.x + m.w * 0.47, m.y + m.h * 0.52);
  };
  /* A small picture for buttons and panels, as HTML. Illustrated art is shown straight from its file
     (cropped with CSS), because a canvas that has had a picture drawn on it cannot always be read back. */
  R.icon = function (kind, type, owner, size) {
    size = size || 56;
    const name = kind === 'u' ? unitArt(type, owner) : bldgArt(type, owner);
    if (A.has(name)) {
      const m = LE.artManifest[name];
      if (kind === 'u') {
        const mounted = D.units[type].look.mount, span = type === 'worker' ? 400 : mounted ? 232 : 214, k = size / span;
        const sx = m.feet[0] - span / 2 - m.x, sy = m.feet[1] - span * 0.97 - m.y;
        return '<span class="ic" style="width:' + size + 'px;height:' + size + 'px;background-image:url(' + A.url(name) + ');background-size:' + (m.w * k).toFixed(1) + 'px ' + (m.h * k).toFixed(1) + 'px;background-position:' + (-sx * k).toFixed(1) + 'px ' + (-sy * k).toFixed(1) + 'px"></span>';
      }
      return '<span class="ic" style="width:' + size + 'px;height:' + size + 'px;background-image:url(' + A.url(name) + ');background-size:contain;background-position:center"></span>';
    }
    const key = 'i|' + kind + type + owner; let url = cache[key];
    if (!url) { const s = kind === 'u' ? R.unitSprite(type, owner) : R.bldgSprite(type, owner, 2); try { url = cache[key] = s.cv.toDataURL(); } catch (e) { url = cache[key] = ''; } }
    return '<span class="ic" style="width:' + size + 'px;height:' + size + 'px;background-image:url(' + url + ');background-size:contain;background-position:center"></span>';
  };
  R.prewarm = function (g) {
    for (const p of g.state.players) { for (const t in D.buildings) R.bldgSprite(t, p.id, 2); for (const t in D.units) if (t === 'worker' || t === 'scout' || t.slice(0, 3) === p.nation) R.unitSprite(t, p.id); }
    for (let v = 0; v < 5; v++) R.nodeSprite('tree', v); for (const t of ['berry', 'deer', 'gold', 'iron', 'stone']) R.nodeSprite(t, 0);
  };

  /* ---------- the frame ---------- */
  R.toScreen = function (v, x, y) { return [(x - y - (v.cx - v.cy)) * HW * v.z + v.w / 2, (x + y - (v.cx + v.cy)) * HH * v.z + v.h / 2]; };
  R.toWorld = function (v, sx, sy) {
    const a = (sx - v.w / 2) / (HW * v.z) + (v.cx - v.cy), b = (sy - v.h / 2) / (HH * v.z) + (v.cx + v.cy);
    return [(a + b) / 2, (b - a) / 2];
  };
  R.addEvent = function (g, e, now) {
    const rt = g.rt, vis = (x, y) => rt.vis[Math.floor(y) * rt.W + Math.floor(x)];
    if (e.x != null && !vis(Math.max(0, Math.min(rt.W - 1, e.x)), Math.max(0, Math.min(rt.H - 1, e.y)))) return;
    if (e.type === 'hit') R.effects.push({ k: 'num', x: e.x, y: e.y, txt: '' + e.dmg, t0: now, dur: 0.7, b: e.b });
    else if (e.type === 'shot') R.effects.push({ k: 'shot', x: e.x, y: e.y, tx: e.tx, ty: e.ty, t0: now, dur: 0.22, high: e.high });
    else if (e.type === 'faint') R.effects.push({ k: 'faint', x: e.x, y: e.y, ut: e.ut, o: e.o, face: e.face, t0: now, dur: 1.8 });
    else if (e.type === 'crumble') R.effects.push({ k: 'dust', x: e.x, y: e.y, s: e.w, t0: now, dur: 1 });
    else if (e.type === 'depleted') R.effects.push({ k: 'dust', x: e.x + 0.5, y: e.y + 0.5, s: 0.6, t0: now, dur: 0.5 });
    else if (e.type === 'built') { const b = S.get(g, e.id); if (b) { const c = S.centre(b); R.effects.push({ k: 'spark', x: c.x, y: c.y, t0: now, dur: 0.9 }); } }
  };

  R.draw = function (ctx, g, v, ui, now) {
    const st = g.state, rt = g.rt, z = v.z, W = rt.W, H = rt.H, me = st.human, myTeam = st.players[me].team;
    if (!terrainCv) buildTerrain(g);
    updateFog(g);
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.fillStyle = '#0B0D12'; ctx.fillRect(0, 0, v.w, v.h);
    const o = R.toScreen(v, 0, 0);
    ctx.save();
    ctx.transform(HW * z / TP, HH * z / TP, -HW * z / TP, HH * z / TP, o[0], o[1]);
    ctx.imageSmoothingEnabled = true; ctx.drawImage(terrainCv, 0, 0);
    ctx.restore();

    // what is on screen?
    const c0 = R.toWorld(v, 0, 0), c1 = R.toWorld(v, v.w, 0), c2 = R.toWorld(v, 0, v.h), c3 = R.toWorld(v, v.w, v.h);
    const minX = Math.min(c0[0], c1[0], c2[0], c3[0]) - 3, maxX = Math.max(c0[0], c1[0], c2[0], c3[0]) + 3;
    const minY = Math.min(c0[1], c1[1], c2[1], c3[1]) - 3, maxY = Math.max(c0[1], c1[1], c2[1], c3[1]) + 3;
    const on = (x, y) => { if (x < minX || x > maxX || y < minY || y > maxY) return null; const p = R.toScreen(v, x, y); return p[0] > -90 && p[0] < v.w + 90 && p[1] > -60 && p[1] < v.h + 110 ? p : null; };
    const list = [];
    const sel = ui.selSet;
    for (const n of rt.nodes) {
      if (n.dead || !rt.explored[n.y * W + n.x]) continue;
      const d = D.nodes[n.t], p = on(n.x + d.w / 2, n.y + d.h / 2); if (p) list.push({ d: n.x + n.y + d.w, e: n, p });
    }
    for (const b of rt.bldgs) {
      if (b.dead) continue; const d = D.buildings[b.t];
      if (st.players[b.o].team !== myTeam && !rt.explored[(b.y + (d.h >> 1)) * W + b.x + (d.w >> 1)]) continue;
      const p = on(b.x + d.w / 2, b.y + d.h / 2); if (p) list.push({ d: b.t === 'farm' ? -1e6 + b.x + b.y : b.x + b.y + (d.w + d.h) / 2 + 0.01, e: b, p });
    }
    for (const u of rt.units) {
      if (u.dead) continue;
      if (st.players[u.o].team !== myTeam && !rt.vis[(u.y | 0) * W + (u.x | 0)]) continue;
      const p = on(u.x, u.y); if (p) list.push({ d: u.x + u.y, e: u, p });
    }
    list.sort((a, b) => a.d - b.d);

    // rings under selected things
    ctx.lineWidth = 2;
    for (const it of list) {
      const e = it.e; if (!sel.has(e.id)) continue;
      ctx.strokeStyle = e.o === me ? '#F3D48A' : e.k === 'r' ? '#EDE6D6' : '#E0685B';
      if (e.k === 'u') { ctx.beginPath(); ctx.ellipse(it.p[0], it.p[1], 13 * z, 6.5 * z, 0, 0, 7); ctx.stroke(); }
      else { const d = S.defOf(e); const a = R.toScreen(v, e.x, e.y), b = R.toScreen(v, e.x + d.w, e.y), c = R.toScreen(v, e.x + d.w, e.y + d.h), dd = R.toScreen(v, e.x, e.y + d.h); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(dd[0], dd[1]); ctx.closePath(); ctx.stroke(); }
    }
    const bars = [];
    for (const it of list) {
      const e = it.e, p = it.p;
      if (e.k === 'r') {
        if (e.t === 'gold' || e.t === 'iron' || e.t === 'stone') blit(ctx, R.nodeSprite(e.t, 0), p[0], p[1], z);
        else blit(ctx, R.nodeSprite(e.t, e.id), p[0], p[1], z * (0.9 + (e.id % 4) * 0.05), e.id % 2 === 0);
      } else if (e.k === 'b') {
        const d = D.buildings[e.t], s = R.bldgSprite(e.t, e.o, st.players[e.o].era), a = R.toScreen(v, e.x, e.y);
        if (e.done) blit(ctx, s, a[0], a[1], z);
        else {
          ctx.globalAlpha = 0.3; blit(ctx, s, a[0], a[1], z); ctx.globalAlpha = 1;
          const hpx = s.h * z, cut = hpx * (1 - Math.max(0.08, e.prog));
          ctx.save(); ctx.beginPath(); ctx.rect(a[0] - s.ox * z, a[1] - s.oy * z + cut, s.w * z, hpx - cut); ctx.clip(); blit(ctx, s, a[0], a[1], z); ctx.restore();
          bars.push([p[0], p[1] - 20 * z, e.prog, '#ffd23f', 44]);
        }
        const hp = e.hp / d.hp;
        if (e.done && (hp < 0.999 || sel.has(e.id))) bars.push([p[0], a[1] - (s.oy - 26) * z, hp, hp > 0.5 ? '#5ad15a' : hp > 0.25 ? '#ffd23f' : '#ff6b5e', 16 + d.w * 12]);
        if (e.q && e.q.length && e.o === me) bars.push([p[0], a[1] - (s.oy - 32) * z, e.q[0].t / e.q[0].tt, '#7cc7ff', 16 + d.w * 12]);
      } else {
        const d = D.units[e.t], s = R.unitSprite(e.t, e.o), tm = team(e.o);
        const moving = !!e.path, working = now - (e.wk || -9) < 0.3 && !moving, swing = Math.max(0, 1 - (st.time - (e.sw || -9)) / 0.25);
        const bob = moving ? Math.abs(Math.sin(now * 9 + e.id)) * 2.2 * z : working ? Math.abs(Math.sin(now * 7 + e.id)) * 1.6 * z : 0;
        const x = p[0] + swing * 4 * z * e.face, y = p[1] - bob;
        // a disc in the team colour under every figure
        ctx.globalAlpha = 0.62; ctx.fillStyle = tm.color; ctx.beginPath(); ctx.ellipse(p[0], p[1], (d.look.mount ? 15 : 10) * z, (d.look.mount ? 8.5 : 5.8) * z, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.strokeStyle = tm.dark; ctx.lineWidth = Math.max(1, 1.2 * z); ctx.stroke();
        if (working || swing > 0) { ctx.save(); ctx.translate(x, y); ctx.rotate((working ? Math.sin(now * 7 + e.id) * 0.12 : swing * 0.22) * e.face); blit(ctx, s, 0, 0, z, e.face < 0); ctx.restore(); }
        else blit(ctx, s, x, y, z, e.face < 0);
        if (e.carry > 0) { const col = { food: '#E3B866', wood: '#8A5A2E', gold: '#E9B63A', iron: '#7C89A8', stone: '#D9D9D2' }[e.ct]; ctx.fillStyle = col; ctx.strokeStyle = '#12151C'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x - 9 * z * e.face, y - 22 * z, 3.8 * z, 0, 7); ctx.fill(); ctx.stroke(); }
        const hp = e.hp / d.hp;
        if (hp < 0.999 || sel.has(e.id)) bars.push([p[0], y - (d.look.mount ? 62 : 50) * z, hp, hp > 0.5 ? '#5ad15a' : hp > 0.25 ? '#ffd23f' : '#ff6b5e', 22]);
      }
    }
    // effects
    R.effects = R.effects.filter(f => now - f.t0 < f.dur);
    for (const f of R.effects) {
      const t = (now - f.t0) / f.dur, p = R.toScreen(v, f.x, f.y);
      if (f.k === 'num') {
        ctx.globalAlpha = 1 - t; ell(ctx, p[0], p[1] - 12 * z, (5 + t * 7) * z, (3 + t * 4) * z, '#e9dcc0'); ctx.globalAlpha = 1 - t * t;
        ctx.font = '800 ' + Math.round(13 * z) + 'px ui-rounded,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.strokeText(f.txt, p[0], p[1] - (26 + t * 18) * z); ctx.fillStyle = '#fff'; ctx.fillText(f.txt, p[0], p[1] - (26 + t * 18) * z); ctx.globalAlpha = 1;
      } else if (f.k === 'shot') {
        const q = R.toScreen(v, f.tx, f.ty), y0 = p[1] - (f.high ? 50 : 22) * z, y1 = q[1] - 16 * z, arc = Math.sin(t * Math.PI) * 14 * z;
        const x = p[0] + (q[0] - p[0]) * t, y = y0 + (y1 - y0) * t - arc, t2 = Math.max(0, t - 0.25), x2 = p[0] + (q[0] - p[0]) * t2, y2 = y0 + (y1 - y0) * t2 - Math.sin(t2 * Math.PI) * 14 * z;
        line(ctx, x2, y2, x, y, '#5b4128', 2 * z);
      } else if (f.k === 'faint') {
        const s = R.unitSprite(f.ut, f.o); ctx.save(); ctx.globalAlpha = Math.min(1, (1 - t) * 2.5); ctx.translate(p[0], p[1] - 4 * z); ctx.rotate(Math.min(1, t * 5) * 1.35 * f.face); blit(ctx, s, 0, 0, z, f.face < 0); ctx.restore();
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        for (let i = 0; i < 3; i++) { const a = now * 5 + i * 2.1; flagShape(ctx, 'star', p[0] + Math.cos(a) * 11 * z, p[1] - 24 * z + Math.sin(a) * 4 * z, 3.4 * z, '#ffd23f'); }
        ctx.globalAlpha = 1;
      } else if (f.k === 'dust') {
        ctx.globalAlpha = (1 - t) * 0.8;
        for (let i = 0; i < 7; i++) { const a = i * 0.9; ell(ctx, p[0] + Math.cos(a) * (10 + t * 26) * f.s * z, p[1] - 8 * z + Math.sin(a) * (5 + t * 12) * f.s * z - t * 16 * z, (9 + t * 10) * f.s * z * 0.7, (7 + t * 7) * f.s * z * 0.7, '#e3d6b8'); }
        ctx.globalAlpha = 1;
      } else if (f.k === 'spark') {
        ctx.globalAlpha = 1 - t;
        for (let i = 0; i < 8; i++) { const a = i * 0.785; flagShape(ctx, 'star', p[0] + Math.cos(a) * (14 + t * 40) * z, p[1] - 26 * z + Math.sin(a) * (8 + t * 22) * z, 4 * z, '#fff3a8'); }
        ctx.globalAlpha = 1;
      }
    }
    // fog of war
    ctx.save(); ctx.transform(HW * z, HH * z, -HW * z, HH * z, o[0], o[1]); ctx.imageSmoothingEnabled = true; ctx.drawImage(fogCv, 0, 0);
    ctx.strokeStyle = '#0B0D12'; ctx.lineWidth = 0.5; ctx.strokeRect(0, 0, W, H); ctx.restore();
    // bars
    for (const b of bars) {
      const w = b[4] * z, h = Math.max(3, 4 * z);
      ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(b[0] - w / 2 - 1, b[1] - 1, w + 2, h + 2); ctx.fillStyle = b[3]; ctx.fillRect(b[0] - w / 2, b[1], w * Math.max(0, Math.min(1, b[2])), h);
    }
    // rally flag
    if (ui.rally) { const p = R.toScreen(v, ui.rally.x, ui.rally.y); line(ctx, p[0], p[1], p[0], p[1] - 26 * z, '#fff', 2 * z); poly(ctx, [[p[0], p[1] - 26 * z], [p[0] + 14 * z, p[1] - 21 * z], [p[0], p[1] - 16 * z]], team(me).color); }
    // where a tap sent the army
    if (ui.ping && now - ui.ping.t < 0.5) { const t = (now - ui.ping.t) / 0.5, p = R.toScreen(v, ui.ping.x, ui.ping.y); ctx.globalAlpha = 1 - t; ctx.strokeStyle = ui.ping.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p[0], p[1], (6 + t * 22) * z, (3 + t * 11) * z, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    // building placement ghost
    if (ui.place) {
      const d = D.buildings[ui.place.type], s = R.bldgSprite(ui.place.type, me, st.players[me].era), a = R.toScreen(v, ui.place.x, ui.place.y);
      const ok = ui.place.ok, pts = [R.toScreen(v, ui.place.x, ui.place.y), R.toScreen(v, ui.place.x + d.w, ui.place.y), R.toScreen(v, ui.place.x + d.w, ui.place.y + d.h), R.toScreen(v, ui.place.x, ui.place.y + d.h)];
      poly(ctx, pts, ok ? 'rgba(90,209,90,.45)' : 'rgba(255,90,80,.5)', ok ? '#eaffea' : '#fff');
      ctx.globalAlpha = 0.75; blit(ctx, s, a[0], a[1], z); ctx.globalAlpha = 1;
    }
    if (ui.box) { ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.fillRect(ui.box.x0, ui.box.y0, ui.box.x1 - ui.box.x0, ui.box.y1 - ui.box.y0); ctx.strokeRect(ui.box.x0, ui.box.y0, ui.box.x1 - ui.box.x0, ui.box.y1 - ui.box.y0); }
    // pings where something needs attention
    for (const a of ui.alerts) { const t = ((now - a.t) % 1.2) / 1.2, p = R.toScreen(v, a.x, a.y); ctx.globalAlpha = 1 - t; ctx.strokeStyle = '#ff5a4f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p[0], p[1], (10 + t * 40) * z, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
  };

  /* ---------- minimap ---------- */
  R.drawMini = function (ctx, g, v, mw, mh, ui, now) {
    const rt = g.rt, st = g.state, W = rt.W, H = rt.H, kx = mw / (W * 2), ky = mh / (H * 2), myTeam = st.players[st.human].team;
    if (!miniBase) {
      miniBase = mk(W, H); const c = miniBase.getContext('2d'), img = c.createImageData(W, H);
      const cols = { 0: [111, 140, 60], 1: [47, 127, 193], 2: [125, 187, 224], 3: [196, 169, 112] };
      for (let i = 0; i < W * H; i++) { const k = cols[rt.terrain[i]]; img.data[i * 4] = k[0]; img.data[i * 4 + 1] = k[1]; img.data[i * 4 + 2] = k[2]; img.data[i * 4 + 3] = 255; }
      c.putImageData(img, 0, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, mw, mh);
    ctx.save(); ctx.transform(kx, ky, -kx, ky, mw / 2, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(miniBase, 0, 0);
    const nc = { tree: '#35561F', berry: '#B5352A', deer: '#A06A3A', gold: '#E9B63A', iron: '#2A2D33', stone: '#E6E6E0' };
    for (const n of rt.nodes) { if (n.dead || !rt.explored[n.y * W + n.x]) continue; const s = D.nodes[n.t].w; ctx.fillStyle = nc[n.t]; ctx.fillRect(n.x, n.y, s === 2 ? 2.6 : 1, s === 2 ? 2.6 : 1); }
    for (const b of rt.bldgs) { if (b.dead) continue; const d = D.buildings[b.t]; if (st.players[b.o].team !== myTeam && !rt.explored[b.y * W + b.x]) continue; ctx.fillStyle = team(b.o).color; ctx.fillRect(b.x - 0.3, b.y - 0.3, d.w + 0.6, d.h + 0.6); }
    for (const u of rt.units) { if (u.dead) continue; if (st.players[u.o].team !== myTeam && !rt.vis[(u.y | 0) * W + (u.x | 0)]) continue; ctx.fillStyle = team(u.o).color; ctx.fillRect(u.x - 0.9, u.y - 0.9, 1.8, 1.8); }
    if (fogCv) { ctx.imageSmoothingEnabled = true; ctx.drawImage(fogCv, 0, 0); }
    for (const a of ui.alerts) { if (Math.floor(now * 4) % 2) { ctx.fillStyle = '#ff3b30'; ctx.fillRect(a.x - 3, a.y - 3, 6, 6); } }
    // the part of the map on screen
    const c = [R.toWorld(v, 0, 0), R.toWorld(v, v.w, 0), R.toWorld(v, v.w, v.h), R.toWorld(v, 0, v.h)];
    ctx.strokeStyle = '#EDE6D6'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(c[i][0], c[i][1]); ctx.closePath(); ctx.stroke();
    ctx.restore();
  };
  R.miniToWorld = function (mx, my, mw, mh, W, H) { const a = (mx - mw / 2) / (mw / (W * 2)), b = my / (mh / (H * 2)); return [(a + b) / 2, (b - a) / 2]; };
})(globalThis.LE = globalThis.LE || {});
