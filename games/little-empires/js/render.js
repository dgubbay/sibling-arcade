/* Little Empires drawing: isometric map, modelled soldiers and buildings, fog of war, minimap.
   The soldiers, buildings, trees and rocks are vector drawings kept in art-units.js, art-buildings.js and
   art-world.js. Each one is painted once into a small picture, then stamped onto the map every frame. */
(function (LE) {
  'use strict';
  const D = LE.data, S = LE.sim, M = LE.map, ART = LE.art;
  const R = (LE.render = {});
  const HW = 32, HH = HW * Math.tan(Math.PI / 6), TP = 16, SS = 2; // half tile size on screen, terrain pixels per tile, sprite oversampling
  R.HW = HW; R.HH = HH;
  const cache = {}, urls = {};
  let terrainCv = null, fogCv = null, fogCtx = null, fogImg = null, fogVersion = -1, miniBase = null;
  R.effects = [];
  const INK = '#12151C', BONE = '#EDE6D6', BRONZE = '#C8963E', BRONZE_HI = '#F3D48A';

  R.reset = function () { terrainCv = null; fogCv = null; fogVersion = -1; miniBase = null; R.effects = []; };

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

  /* ---------- team colours ---------- */
  function hsl(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hex(h, s, l) {
    const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12, v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return ('0' + Math.round(v * 255).toString(16)).slice(-2); };
    return '#' + f(0) + f(8) + f(4);
  }
  // Soldiers are drawn in their own nation's colour. When a player wears another colour, swap just those paints.
  function recolour(svg, e, team) {
    if (!e.tc || !e.tc.length || !team || !D.nationColour[e.nat] || team.key === D.nationColour[e.nat]) return svg;
    const b = hsl(D.palette[D.nationColour[e.nat]].color), t = hsl(team.color);
    for (const c of e.tc) {
      const x = hsl(c), s = Math.min(1, x[1] * t[1] / b[1]), l = x[2] <= b[2] ? x[2] * t[2] / b[2] : 1 - (1 - x[2]) * (1 - t[2]) / (1 - b[2]);
      svg = svg.replace(new RegExp(c, 'gi'), hex(t[0], s, l));
    }
    return svg;
  }
  function svgDoc(e, team, w, h, box) {
    const vb = box || e.vb;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb.join(' ') + '" width="' + w + '" height="' + h + '">' + recolour(e.svg, e, team) + '</svg>';
  }

  /* ---------- terrain ---------- */
  function buildTerrain(g) {
    const rt = g.rt, W = rt.W, H = rt.H, rnd = M.rng(g.state.seed + 99);
    terrainCv = mk(W * TP, H * TP);
    const c = terrainCv.getContext('2d');
    c.fillStyle = '#6B8A3C'; c.fillRect(0, 0, W * TP, H * TP);
    // soft patches of lighter and darker grass
    for (let i = 0; i < 1100; i++) {
      const x = rnd() * W * TP, y = rnd() * H * TP, r = 10 + rnd() * 50;
      c.globalAlpha = 0.10 + rnd() * 0.14; ell(c, x, y, r, r * (0.6 + rnd() * 0.5), rnd() < 0.5 ? '#86A64E' : '#4F6A2C');
    }
    c.globalAlpha = 1;
    for (let pass = 0; pass < 5; pass++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const t = rt.terrain[y * W + x]; if (t === M.GRASS) continue;
      const px = x * TP + 8, py = y * TP + 8, wet = t !== M.SAND;
      if (pass === 0) ell(c, px, py, 14.5, 14.5, '#4A6128');                       // dark grass edge
      else if (pass === 1) ell(c, px, py, 12.8, 12.8, '#B89C6A');                  // earth bank
      else if (pass === 2 && wet) ell(c, px, py, 11.2, 11.2, t === M.FORD ? '#5C8FB4' : '#1F4E7C'); // deep edge
      else if (pass === 3 && wet) ell(c, px, py, 9.4, 9.4, t === M.FORD ? '#79B4DC' : '#2A6CA8');
      else if (pass === 4) {
        if (t === M.WATER && rnd() < 0.55) { c.globalAlpha = 0.45; rrect(c, px - 8 + rnd() * 8, py - 8 + rnd() * 12, 5 + rnd() * 6, 1.4, 1, '#8CC2EC'); c.globalAlpha = 1; }
        if (t === M.FORD) { if (rnd() < 0.8) ell(c, px - 5 + rnd() * 10, py - 5 + rnd() * 10, 2.4, 2, '#C9CED8'); if (rnd() < 0.6) { c.globalAlpha = 0.7; rrect(c, px - 7 + rnd() * 8, py - 6 + rnd() * 10, 5, 1.2, 1, '#F0F3F8'); c.globalAlpha = 1; } }
        if (t === M.SAND && rnd() < 0.35) ell(c, px - 7 + rnd() * 14, py - 7 + rnd() * 14, 1.2, 1.2, '#8E7448');
      }
    }
    // grass tufts, as in the design: little dark and light dabs, and a rare flower
    for (let i = 0; i < 4200; i++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H); if (rt.terrain[y * W + x] !== M.GRASS) continue;
      const px = x * TP + rnd() * TP, py = y * TP + rnd() * TP, f = rnd();
      if (f < 0.04) ell(c, px, py, 1.1, 1.1, '#FFF3D0'); else { c.globalAlpha = 0.5; ell(c, px, py, 2, 1.1, f < 0.55 ? '#3E5520' : '#A6C066'); c.globalAlpha = 1; }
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
  // A picture drawn in code right away.
  function sprite(key, w, h, ox, oy, fn) {
    let s = cache[key];
    if (!s) {
      const cv = mk(w * SS, h * SS), c = cv.getContext('2d');
      c.scale(SS, SS); c.translate(ox, oy); c.lineJoin = 'round'; fn(c);
      s = cache[key] = { cv, w, h, ox, oy };
    }
    return s;
  }
  // A picture from the art files. It appears a moment after it is first asked for.
  function artSprite(key, e, k, team) {
    let s = cache[key]; if (s) return s;
    const vb = e.vb, sc = e.s * k, w = vb[2] * sc, h = vb[3] * sc, cw = Math.ceil(w * SS), ch = Math.ceil(h * SS);
    s = cache[key] = { cv: null, w, h, ox: (e.a[0] - vb[0]) * sc, oy: (e.a[1] - vb[1]) * sc };
    const img = new Image(), url = URL.createObjectURL(new Blob([svgDoc(e, team, cw, ch)], { type: 'image/svg+xml' }));
    img.onload = () => { const cv = mk(cw, ch); cv.getContext('2d').drawImage(img, 0, 0, cw, ch); s.cv = cv; URL.revokeObjectURL(url); };
    img.onerror = () => { URL.revokeObjectURL(url); };
    img.src = url;
    return s;
  }
  function blit(ctx, s, x, y, z, flip) {
    if (!s.cv) return;
    if (flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(s.cv, -s.ox * z, -s.oy * z, s.w * z, s.h * z); ctx.restore(); }
    else ctx.drawImage(s.cv, x - s.ox * z, y - s.oy * z, s.w * z, s.h * z);
  }
  function flagShape(c, shape, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    if (shape === 'circle') c.arc(x, y, r, 0, 7);
    else if (shape === 'square') c.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
    else if (shape === 'triangle') { c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); }
    else for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * Math.PI / 8, rr = i % 2 ? r * 0.55 : r * 1.15; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  }
  R.flagShape = flagShape;
  // A hanging banner on a bronze pole: the team's colour and shape.
  function banner(c, x, y, k, team) {
    line(c, x, y, x, y - 25 * k, '#6E4A14', 2.2 * k); line(c, x - 0.4 * k, y, x - 0.4 * k, y - 25 * k, BRONZE_HI, 0.9 * k);
    c.beginPath(); c.moveTo(x + 1.2 * k, y - 24 * k); c.lineTo(x + 13 * k, y - 24 * k); c.lineTo(x + 13 * k, y - 8 * k); c.lineTo(x + 7.1 * k, y - 11.5 * k); c.lineTo(x + 1.2 * k, y - 8 * k); c.closePath();
    c.fillStyle = team.color; c.fill(); c.strokeStyle = team.dark; c.lineWidth = 0.8 * k; c.stroke();
    flagShape(c, team.shape, x + 7.1 * k, y - 17.6 * k, 3.3 * k, team.ink);
    line(c, x - 1.5 * k, y - 24.6 * k, x + 14.5 * k, y - 24.6 * k, BRONZE, 1.8 * k);
    ell(c, x, y - 26.4 * k, 1.7 * k, 1.7 * k, BRONZE_HI);
  }
  R.banner = banner;

  function teamOf(owner) { return owner >= 0 ? D.teams[owner] : null; }
  function unitArt(type, team) {
    if (type === 'scout') return ART.units[team && team.nation === 'mac' ? 'grk_cavalry' : 'mac_cavalry']; // a light rider stands in for the scout
    return ART.units[type];
  }
  /* The worker drawing in three layers, so the tool arm can swing on its own while the worker works:
     body (everything but the front arm), the front arm with its pickaxe, and the same arm with an empty hand. */
  const WORKER = (function () {
    const e = ART.units.worker, svg = e.svg, k = svg.indexOf('</defs>') + 7, defs = svg.slice(0, k), body = svg.slice(k);
    const a0 = body.indexOf('<path d="M88 186'), t0 = body.indexOf('<path d="M39.7 112.2'), t1 = body.indexOf('<path d="M118 222'), a1 = body.lastIndexOf('</g>');
    if (a0 < 0 || t0 < 0 || t1 < 0 || a1 < t1) return null;   // the artwork changed: fall back to the whole figure
    const g = '<g transform="rotate(-3 150 296)">', part = s => Object.assign({}, e, { svg: defs + s });
    return { body: part(body.slice(0, a0) + body.slice(a1)), tool: part(g + body.slice(a0, a1) + '</g>'), hand: part(g + body.slice(a0, t0) + body.slice(t1, a1) + '</g>'),
      pivot: [90, 190] };   // the shoulder, in the drawing's own units
  })();
  function workerPart(part) { return artSprite('w|' + part, WORKER[part], 0.88, null); }

  R.unitSprite = function (type, owner) {
    const team = teamOf(owner), e = unitArt(type, team);
    return artSprite('u|' + type + '|' + (team ? team.key + team.nation : ''), e, type === 'scout' ? 0.8 : 0.88, team);
  };

  /* Walls are drawn in code so each piece joins up with its neighbours. */
  function drawWall(c, type, team) {
    const P = (x, y, z) => [(x - y) * HW, (x + y) * HH - (z || 0)];
    const stone = type === 'stonewall', a = stone ? 0.06 : 0.14, x0 = a, y0 = a, x1 = 1 - a, y1 = 1 - a, z = stone ? 17 : 17;
    c.globalAlpha = 0.25; poly(c, [P(x0 + 0.2, y1), P(x1 + 0.3, y1 + 0.3), P(x1 + 0.3, y0 + 0.4), P(x1, y0)], '#000'); c.globalAlpha = 1;
    if (stone) {
      poly(c, [P(x0, y1), P(x1, y1), P(x1, y1, z), P(x0, y1, z)], '#9BA1AD'); poly(c, [P(x1, y0), P(x1, y1), P(x1, y1, z), P(x1, y0, z)], '#666C78');
      poly(c, [P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z)], '#B9BEC8');
      for (let i = 1; i < 3; i++) { const p = P(x0, y1, z * i / 3), q = P(x1, y1, z * i / 3), r = P(x1, y0, z * i / 3); line(c, p[0], p[1], q[0], q[1], '#747A86', 0.6); line(c, q[0], q[1], r[0], r[1], '#4A4F5A', 0.6); }
      for (let i = 0; i < 3; i++) { // battlements
        const t0 = x0 + (x1 - x0) * i / 3, t1 = t0 + (x1 - x0) / 3 * 0.55; poly(c, [P(t0, y1, z), P(t1, y1, z), P(t1, y1, z + 4), P(t0, y1, z + 4)], '#A9AFBA');
        const s0 = y0 + (y1 - y0) * i / 3, s1 = s0 + (y1 - y0) / 3 * 0.55; poly(c, [P(x1, s0, z), P(x1, s1, z), P(x1, s1, z + 4), P(x1, s0, z + 4)], '#737986');
      }
    } else {
      for (let i = 0; i < 4; i++) { // a row of sharpened logs on each visible side
        const t = y0 + (y1 - y0) * (i + 0.5) / 4, q = P(x1, t, 0); rrect(c, q[0] - 3.4, q[1] - z, 6.8, z, 1.5, '#5A3718'); poly(c, [[q[0] - 3.4, q[1] - z], [q[0], q[1] - z - 6], [q[0] + 3.4, q[1] - z]], '#6E4522');
      }
      for (let i = 0; i < 4; i++) {
        const t = x0 + (x1 - x0) * (i + 0.5) / 4, p = P(t, y1, 0); rrect(c, p[0] - 3.4, p[1] - z, 6.8, z, 1.5, '#8A5A2E'); poly(c, [[p[0] - 3.4, p[1] - z], [p[0], p[1] - z - 6], [p[0] + 3.4, p[1] - z]], '#A9733A');
        line(c, p[0] - 1.6, p[1] - z + 2, p[0] - 1.6, p[1] - 2, '#C89152', 0.7);
      }
      const p = P(x0, y1, z * 0.55), q = P(x1, y1, z * 0.55); line(c, p[0], p[1], q[0], q[1], '#4A2C12', 1.4);
    }
    const f = P(0.5, 0.5, z); flagShape(c, team.shape, f[0], f[1], 3, team.color);
  }
  R.bldgSprite = function (type, owner) {
    const team = teamOf(owner) || D.teams[0];
    if (type === 'palisade' || type === 'stonewall') return sprite('b|' + type + '|' + team.key, 2 * HW + 16, 2 * HH + 44, HW + 8, 36 + HH, c => { c.translate(0, -HH); drawWall(c, type, team); });
    if (type === 'gov') { const e = ART.bldg['gov_' + team.nation]; return artSprite('b|gov|' + team.nation + team.key, e, 1, team); }
    return artSprite('b|' + type, ART.bldg[type], 1, null);
  };
  const TREES = ['oak0', 'olive0', 'pine0', 'oak1', 'olive1', 'pine1', 'oak2', 'olive2', 'pine2'];
  R.nodeSprite = function (t, v) {
    const key = t === 'tree' ? TREES[v % 9] : t === 'berry' ? 'berry' + (v % 3) : t;
    return artSprite('n|' + key, ART.nodes[key], 1, null);
  };
  // Small pictures for buttons and cards. owner -1 means "in the nation's own colours".
  R.iconURL = function (kind, type, owner) {
    const team = teamOf(owner), key = 'i|' + kind + type + (team ? team.key + team.nation : '');
    if (urls[key]) return urls[key];
    if (kind === 'b' && (type === 'palisade' || type === 'stonewall')) return (urls[key] = R.bldgSprite(type, owner).cv.toDataURL());
    let e, box;
    if (kind === 'u') {
      e = unitArt(type, team); const sz = (D.units[type].look.mount ? 228 : 206) * 0.27 / e.s; // a square around the figure
      box = [e.a[0] - sz / 2, e.a[1] - sz * 0.96, sz, sz];
    } else { e = type === 'gov' ? ART.bldg['gov_' + (team ? team.nation : 'grk')] : ART.bldg[type]; box = e.vb; }
    return (urls[key] = URL.createObjectURL(new Blob([svgDoc(e, kind === 'u' || type === 'gov' ? team : null, 192, Math.round(192 * box[3] / box[2]), box)], { type: 'image/svg+xml' })));
  };
  // Start painting everything this match will need, so nothing pops in late.
  R.preload = function (g) {
    for (const p of g.state.players) {
      R.unitSprite('worker', p.id); R.unitSprite('scout', p.id); R.bldgSprite('gov', p.id);
      const u = D.nations[p.nation].units; for (const k in u) for (const id of u[k]) R.unitSprite(id, p.id);
    }
    for (const t of D.buildMenu) if (t !== 'gov') R.bldgSprite(t, 0);
    for (let i = 0; i < 9; i++) R.nodeSprite('tree', i);
    for (const t of ['berry', 'deer', 'gold', 'iron', 'stone']) for (let i = 0; i < 3; i++) R.nodeSprite(t, i);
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
    else if (e.type === 'gain') { if (e.o === g.state.human) R.effects.push({ k: 'gain', x: e.x, y: e.y, res: e.res, n: e.n, t0: now, dur: 1.1, dx: (Math.random() - 0.5) * 16 }); }
    else if (e.type === 'depleted') R.effects.push({ k: 'dust', x: e.x + 0.5, y: e.y + 0.5, s: 0.6, t0: now, dur: 0.5 });
    else if (e.type === 'built') { const b = S.get(g, e.id); if (b) { const c = S.centre(b); R.effects.push({ k: 'spark', x: c.x, y: c.y, t0: now, dur: 0.9 }); } }
  };
  const HP_COL = hp => hp > 0.5 ? '#7FB24A' : hp > 0.25 ? '#E3B866' : '#D2493C';

  /* A worker at work stands right beside what it is working on, faces it, and moves its arm:
     a pickaxe swing that strikes trees, rocks and buildings, or an empty hand reaching in to pick
     berries, gather from the herd and tend the farm. Little chips fly where the tool lands. */
  const RES_COL = { food: '#E9B63A', wood: '#B07A3E', gold: '#F6D675', iron: '#8E9AB8', stone: '#E6E6E0' };
  // the arm's place in its cycle: 0..1, the same for the drawing and for the shake it puts into the work
  function workPhase(e, strike, now) { return (now * (strike ? 1.5 : 1.9) + e.id * 0.37) % 1; }
  const CHIPS = { tree: '#C99A5B', gold: '#F6D675', iron: '#8E949F', stone: '#E6E6E0', berry: '#C2255C', deer: '#B9824F', farm: '#E3C56A', build: '#D9C9A3' };
  function atWork(e, job, p, z, v) {
    const isNode = job.k === 'r', d = S.defOf(job), kind = isNode ? job.t : job.t === 'farm' ? 'farm' : 'build';
    const strike = kind === 'tree' || kind === 'gold' || kind === 'iron' || kind === 'stone' || kind === 'build';
    const tp = R.toScreen(v, job.x + d.w / 2, job.y + d.h / 2);
    let side = tp[0] >= p[0] ? 1 : -1, x = p[0], y = p[1];
    if (isNode) { // step up to it: beside it on the screen, a touch in front
      const reach = (d.w > 1 ? 26 : kind === 'tree' ? 17 : 16) * z;
      const slot = e.id % 4;   // a second worker works from the other side, a third and fourth a little behind
      if (slot & 1) side = -side;
      x = tp[0] - side * (reach + (slot >> 1) * 6 * z); y = tp[1] + ((d.w > 1 ? 6 : 3) - (slot >> 1) * 5) * z;
    } else if (kind === 'farm') side = (e.id % 2) ? 1 : -1;
    return { x, y, side, kind, strike, node: isNode ? job : null, job };
  }
  function drawWorkerAtWork(ctx, e, w, z, now) {
    const x = w.x, y = w.y, side = w.side, kind = w.kind, strike = w.strike;
    const ph = workPhase(e, strike, now);
    // arm angle, turning about the shoulder in the drawing's own frame (its front arm is on its left):
    // the pickaxe winds up over the head (+) and comes down hard in front (-); an empty hand swings out and down (+)
    let ang;
    if (strike) ang = ph < 0.55 ? 0.5 * Math.sin(ph / 0.55 * Math.PI / 2) : ph < 0.68 ? 0.5 - (ph - 0.55) / 0.13 * 1.95 : -1.45 + (ph - 0.68) / 0.32 * 1.45;   // wind up slowly, strike fast, lift back
    else ang = (kind === 'farm' ? 1.3 : 0.85) + 0.4 * (0.5 + 0.5 * Math.sin(ph * Math.PI * 2));                    // reach in and pull back
    const lunge = strike ? (ph < 0.55 ? -0.06 * Math.sin(ph / 0.55 * Math.PI / 2) : ph < 0.72 ? 0.16 : 0.16 * (1 - (ph - 0.72) / 0.28)) : 0.08 + 0.06 * Math.sin(ph * Math.PI * 2);
    const lean = lunge, bob = strike ? 0 : Math.max(0, Math.sin(ph * Math.PI * 2)) * 2 * z;
    const body = workerPart('body'), arm = workerPart(strike ? 'tool' : 'hand'), sc = ART.units.worker.s * 0.88 * z;
    const px = (WORKER.pivot[0] - ART.units.worker.a[0]) * sc, py = (WORKER.pivot[1] - ART.units.worker.a[1]) * sc;
    ctx.save(); ctx.translate(x + side * lunge * 14 * z, y + bob); if (side > 0) ctx.scale(-1, 1);   // the drawing's front arm is on its left, so mirror it to face right
    ctx.rotate(-lean);
    blit(ctx, body, 0, 0, z, false);
    ctx.save(); ctx.translate(px, py); ctx.rotate(ang); ctx.translate(-px, -py); blit(ctx, arm, 0, 0, z, false); ctx.restore();
    ctx.restore();
    // where the tool or hand meets the work
    const hit = strike ? ph > 0.66 && ph < 0.86 : Math.sin(ph * Math.PI * 2) > 0.6;
    if (hit) {
      const k = strike ? (ph - 0.66) / 0.2 : 0.5, cx = x + side * (strike ? 15 : 24) * z, cy = y - (strike ? 22 : kind === 'farm' ? 8 : 12) * z;
      ctx.fillStyle = CHIPS[kind] || '#fff'; ctx.globalAlpha = strike ? 1 - k : 0.9;
      for (let i = 0; i < (strike ? 6 : 3); i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.5, r = (4 + k * 20) * z; ctx.beginPath(); ctx.arc(cx - side * Math.abs(Math.cos(a)) * r * 0.7, cy + Math.sin(a) * r * 0.7 + k * k * 14 * z, Math.max(1.4, 2.4 * z), 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
    if (w.mine) { // the basket filling up: when it is full the worker carries it home
      const bw = Math.max(20, 26 * z), bh = Math.max(5, 6 * z), bx = x - bw / 2, by = y - 58 * z, f = Math.min(1, (e.carry || 0) / w.cap);
      ctx.fillStyle = 'rgba(10,12,17,.8)'; ctx.beginPath(); ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 4); ctx.fill(); ctx.fillStyle = 'rgba(237,230,214,.22)'; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 2); ctx.fill();
      ctx.fillStyle = RES_COL[e.ct] || '#fff'; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(0.01, bw * f), bh, 2); ctx.fill();
    }
  }
  R.workSpot = function (g, v, u, z) { const p = R.toScreen(v, u.x, u.y), t = g.state.ents[u.tg]; return t ? atWork(u, t, p, z, v) : null; };
  // where a unit is drawn on screen: a worker at work stands beside its job, everyone else where they are
  R.unitScreen = function (g, v, u) {
    if (WORKER && u.t === 'worker' && !u.path && g.state.time - (u.wk || -9) < 0.3 && g.state.ents[u.tg]) { const w = R.workSpot(g, v, u, v.z); return [w.x, w.y]; }
    return R.toScreen(v, u.x, u.y);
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
    const on = (x, y) => { if (x < minX || x > maxX || y < minY || y > maxY) return null; const p = R.toScreen(v, x, y); return p[0] > -120 && p[0] < v.w + 120 && p[1] > -80 && p[1] < v.h + 150 ? p : null; };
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
    const shake = {};   // resources being struck or picked at this moment, and how hard
    for (const u of rt.units) {
      if (u.dead) continue;
      if (st.players[u.o].team !== myTeam && !rt.vis[(u.y | 0) * W + (u.x | 0)]) continue;
      let p = on(u.x, u.y); if (!p) continue;
      let dep = u.x + u.y, work = null;
      if (WORKER && u.t === 'worker' && !u.path && st.time - (u.wk || -9) < 0.3 && st.ents[u.tg]) {
        work = atWork(u, st.ents[u.tg], p, z, v); work.mine = u.o === me; work.cap = st.players[u.o].tech.baskets ? 15 : 10;
        const ph = workPhase(u, work.strike, now), hit = work.strike ? (ph > 0.66 && ph < 0.82 ? 1 - (ph - 0.66) / 0.16 : 0) : Math.max(0, Math.sin(ph * Math.PI * 2) - 0.6) * 1.6;
        if (hit) shake[work.job.id] = Math.max(shake[work.job.id] || 0, hit);
        p = [work.x, work.y]; if (work.node) dep = Math.max(dep, work.node.x + work.node.y + D.nodes[work.node.t].w + 0.02);   // drawn in front of what it works on
      }
      list.push({ d: dep, e: u, p, work });
    }
    list.sort((a, b) => a.d - b.d);

    const jobs = ui.jobs || new Set(), marks = [];
    // rings on the ground: every soldier stands on a thin ring of their team colour; selected things get a bright one
    for (const it of list) {
      const e = it.e, picked = sel.has(e.id);
      if (e.k === 'u') {
        const m = D.units[e.t].look.mount, rx = (m ? 17 : 11) * z, ry = rx * 0.5;
        ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(it.p[0] + 2 * z, it.p[1] + 1 * z, rx, ry, 0, 0, 7); ctx.fill();
        ctx.lineWidth = Math.max(1.2, 1.6 * z); ctx.strokeStyle = D.teams[e.o].color; ctx.beginPath(); ctx.ellipse(it.p[0], it.p[1], rx, ry, 0, 0, 7); ctx.stroke();
        if (picked) { ctx.lineWidth = 2; ctx.strokeStyle = e.o === me ? '#FFF3D0' : '#F08070'; ctx.beginPath(); ctx.ellipse(it.p[0], it.p[1], rx + 3 * z, ry + 1.5 * z, 0, 0, 7); ctx.stroke(); }
      } else if (jobs.has(e.id) && !picked) {
        // what the selected worker is working on: a pulsing gold glow on the ground, and an arrow above (drawn later)
        const d = S.defOf(e), pulse = 0.5 + 0.5 * Math.sin(now * 5), rx = (e.k === 'r' && d.w === 1 ? 30 : d.w * 36) * z, ry = rx * 0.58, cy = it.p[1] + (e.k === 'r' && d.w === 1 ? 0 : 2 * z);
        ctx.fillStyle = 'rgba(243,212,138,' + (0.22 + pulse * 0.2) + ')'; ctx.beginPath(); ctx.ellipse(it.p[0], cy, rx, ry, 0, 0, 7); ctx.fill();
        ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,12,17,.55)'; ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#FFE08A'; ctx.stroke();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,224,138,' + (0.7 - pulse * 0.7) + ')'; ctx.beginPath(); ctx.ellipse(it.p[0], cy, rx + (4 + pulse * 10) * z, ry + (2 + pulse * 6) * z, 0, 0, 7); ctx.stroke();
        marks.push([it.p[0], it.p[1] - (e.k === 'b' ? 84 : e.t === 'tree' ? 92 : d.w > 1 ? 70 : 58) * z]);
      } else if (picked) {
        const d = S.defOf(e); const a = R.toScreen(v, e.x, e.y), b = R.toScreen(v, e.x + d.w, e.y), c = R.toScreen(v, e.x + d.w, e.y + d.h), dd = R.toScreen(v, e.x, e.y + d.h);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(dd[0], dd[1]); ctx.closePath();
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,12,17,.6)'; ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = e.o === me ? BRONZE_HI : e.k === 'r' ? BONE : '#F08070'; ctx.stroke();
      }
    }
    const bars = [];
    for (const it of list) {
      const e = it.e, p = it.p;
      if (e.k === 'r') {
        const nd = D.nodes[e.t], left = Math.max(0, Math.min(1, e.amt / nd.amt)), rock = e.t === 'gold' || e.t === 'iron' || e.t === 'stone';
        const grow = (rock ? 0.45 : 0.5) + (rock ? 0.55 : 0.5) * left, hk = shake[e.id] || 0, jx = hk ? Math.sin(now * 70 + e.id) * 2.2 * z * hk : 0;
        const sy = 1 - hk * 0.05;   // a little squash as the blow lands
        ctx.save(); ctx.translate(p[0] + jx, p[1]); ctx.scale(1, sy);
        if (rock) blit(ctx, R.nodeSprite(e.t, 0), 0, 0, z * grow);
        else blit(ctx, R.nodeSprite(e.t, e.id), 0, 0, z * grow * (0.92 + (e.id % 5) * 0.04), e.t !== 'deer' ? false : e.id % 2 === 0);
        ctx.restore();
        if (left < 0.999) bars.push([p[0], p[1] + (rock ? 14 : 7) * z, left, RES_COL[nd.res], rock ? 34 : 20]);
      } else if (e.k === 'b') {
        const d = D.buildings[e.t], s = R.bldgSprite(e.t, e.o), top = p[1] - s.oy * z;
        if (e.done) blit(ctx, s, p[0], p[1], z);
        else {
          ctx.globalAlpha = 0.3; blit(ctx, s, p[0], p[1], z); ctx.globalAlpha = 1;
          const hpx = s.h * z, cut = hpx * (1 - Math.max(0.08, e.prog));
          ctx.save(); ctx.beginPath(); ctx.rect(p[0] - s.ox * z, top + cut, s.w * z, hpx - cut); ctx.clip(); blit(ctx, s, p[0], p[1], z); ctx.restore();
          bars.push([p[0], p[1] - 20 * z, e.prog, '#E3B866', 44]);
        }
        if (e.done && !d.wall) { const f = R.toScreen(v, e.x + 0.12, e.y + d.h - 0.12); banner(ctx, f[0], f[1], (e.t === 'gov' ? 1.25 : d.w >= 3 ? 1.05 : 0.85) * z, D.teams[e.o]); }
        const hp = e.hp / d.hp;
        if (e.done && (hp < 0.999 || sel.has(e.id))) bars.push([p[0], Math.max(top + 6 * z, p[1] - 76 * z), hp, HP_COL(hp), 16 + d.w * 12]);
        if (e.q && e.q.length && e.o === me) bars.push([p[0], Math.max(top + 6 * z, p[1] - 76 * z) + 7 * z, e.q[0].t / e.q[0].tt, '#5AA4DE', 16 + d.w * 12]);
      } else {
        const d = D.units[e.t], s = R.unitSprite(e.t, e.o);
        const moving = !!e.path, working = st.time - (e.wk || -9) < 0.3 && !moving, swing = Math.max(0, 1 - (st.time - (e.sw || -9)) / 0.25);
        const bob = moving ? Math.abs(Math.sin(now * 9 + e.id)) * 2.2 * z : working ? Math.abs(Math.sin(now * 7 + e.id)) * 1.6 * z : 0;
        const job = it.work;
        let x = p[0] + (job ? 0 : swing * 4 * z * e.face), y = p[1] - (job ? 0 : bob);
        if (job) drawWorkerAtWork(ctx, e, job, z, now);
        else if (working || swing > 0) { ctx.save(); ctx.translate(x, y); ctx.rotate((working ? Math.sin(now * 7 + e.id) * 0.1 : swing * 0.18) * e.face); blit(ctx, s, 0, 0, z, e.face < 0); ctx.restore(); }
        else blit(ctx, s, x, y, z, e.face < 0);
        if (e.carry > 0 && !job) { const col = { food: '#E9B63A', wood: '#8A5A2E', gold: '#F6D675', iron: '#56658A', stone: '#C9CED8' }[e.ct]; ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x - 8 * z * e.face, y - 20 * z, 3.6 * z, 0, 7); ctx.fill(); ctx.stroke(); }
        const hp = e.hp / d.hp;
        if (hp < 0.999 || sel.has(e.id)) bars.push([x, y - (d.look.mount ? 54 : 44) * z, hp, HP_COL(hp), 22]);
      }
    }
    // effects
    R.effects = R.effects.filter(f => now - f.t0 < f.dur);
    for (const f of R.effects) {
      const t = (now - f.t0) / f.dur, p = R.toScreen(v, f.x, f.y);
      if (f.k === 'gain') {
        const y = p[1] - (34 + t * 34) * z, x = p[0] + f.dx * z, r = Math.max(5, 7 * z);
        ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
        ctx.fillStyle = RES_COL[f.res] || '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, 2 * z);
        ctx.beginPath(); ctx.arc(x - r * 1.1, y, r, 0, 7); ctx.fill(); ctx.stroke();
        ctx.font = '700 ' + Math.round(Math.max(13, 17 * z)) + 'px "Barlow Condensed", "Arial Narrow", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5; ctx.strokeText('+' + f.n, x + r * 0.2, y + 1); ctx.fillStyle = '#FFF3D0'; ctx.fillText('+' + f.n, x + r * 0.2, y + 1);
        ctx.globalAlpha = 1; ctx.textBaseline = 'alphabetic'; continue;
      }
      if (f.k === 'num') {
        ctx.globalAlpha = 1 - t; ell(ctx, p[0], p[1] - 12 * z, (5 + t * 7) * z, (3 + t * 4) * z, '#D8C9A3'); ctx.globalAlpha = 1 - t * t;
        ctx.font = '700 ' + Math.round(14 * z) + 'px "Barlow Condensed",ui-rounded,system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,12,17,.7)';
        ctx.strokeText(f.txt, p[0], p[1] - (30 + t * 18) * z); ctx.fillStyle = '#FFF3D0'; ctx.fillText(f.txt, p[0], p[1] - (30 + t * 18) * z); ctx.globalAlpha = 1;
      } else if (f.k === 'shot') {
        const q = R.toScreen(v, f.tx, f.ty), y0 = p[1] - (f.high ? 60 : 26) * z, y1 = q[1] - 18 * z;
        const x = p[0] + (q[0] - p[0]) * t, y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 14 * z, t2 = Math.max(0, t - 0.25), x2 = p[0] + (q[0] - p[0]) * t2, y2 = y0 + (y1 - y0) * t2 - Math.sin(t2 * Math.PI) * 14 * z;
        line(ctx, x2, y2, x, y, '#3A2410', 2 * z); line(ctx, x + (x - x2) * 0.1, y + (y - y2) * 0.1, x, y, '#E4E8EF', 2 * z);
      } else if (f.k === 'faint') { // clean combat: the soldier drops, a puff of dust, a few stars
        const s = R.unitSprite(f.ut, f.o); ctx.save(); ctx.globalAlpha = Math.min(1, (1 - t) * 2.5); ctx.translate(p[0], p[1] - 4 * z); ctx.rotate(Math.min(1, t * 5) * 1.35 * f.face); blit(ctx, s, 0, 0, z, f.face < 0); ctx.restore();
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        for (let i = 0; i < 3; i++) { const a = now * 5 + i * 2.1; flagShape(ctx, 'star', p[0] + Math.cos(a) * 11 * z, p[1] - 28 * z + Math.sin(a) * 4 * z, 3.2 * z, BRONZE_HI); }
        ctx.globalAlpha = 1;
      } else if (f.k === 'dust') {
        ctx.globalAlpha = (1 - t) * 0.8;
        for (let i = 0; i < 7; i++) { const a = i * 0.9; ell(ctx, p[0] + Math.cos(a) * (10 + t * 26) * f.s * z, p[1] - 8 * z + Math.sin(a) * (5 + t * 12) * f.s * z - t * 16 * z, (9 + t * 10) * f.s * z * 0.7, (7 + t * 7) * f.s * z * 0.7, '#CDBB98'); }
        ctx.globalAlpha = 1;
      } else if (f.k === 'spark') {
        ctx.globalAlpha = 1 - t;
        for (let i = 0; i < 8; i++) { const a = i * 0.785; flagShape(ctx, 'star', p[0] + Math.cos(a) * (14 + t * 40) * z, p[1] - 26 * z + Math.sin(a) * (8 + t * 22) * z, 4 * z, '#FFF3D0'); }
        ctx.globalAlpha = 1;
      }
    }
    // fog of war
    ctx.save(); ctx.transform(HW * z, HH * z, -HW * z, HH * z, o[0], o[1]); ctx.imageSmoothingEnabled = true; ctx.drawImage(fogCv, 0, 0);
    ctx.strokeStyle = '#0B0D12'; ctx.lineWidth = 0.5; ctx.strokeRect(0, 0, W, H); ctx.restore();
    // a soft shadow round the edge of the screen, like the design
    const vg = ctx.createRadialGradient(v.w / 2, v.h / 2, Math.min(v.w, v.h) * 0.45, v.w / 2, v.h / 2, Math.max(v.w, v.h) * 0.78);
    vg.addColorStop(0, 'rgba(8,10,14,0)'); vg.addColorStop(1, 'rgba(8,10,14,.5)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, v.w, v.h);
    // a bouncing gold arrow over each thing a selected worker is working on
    for (const m of marks) {
      const y = m[1] + Math.sin(now * 6) * 5 * z, s = Math.max(9, 12 * z);
      ctx.beginPath(); ctx.moveTo(m[0] - s, y - s * 1.1); ctx.lineTo(m[0] + s, y - s * 1.1); ctx.lineTo(m[0], y + s * 0.5); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = '#3E2A0A'; ctx.stroke(); ctx.fillStyle = '#FFE08A'; ctx.fill();
    }
    // bars
    for (const b of bars) {
      const w = b[4] * z, h = Math.max(3, 4 * z);
      ctx.fillStyle = 'rgba(10,12,17,.8)'; ctx.fillRect(b[0] - w / 2 - 1, b[1] - 1, w + 2, h + 2); ctx.fillStyle = b[3]; ctx.fillRect(b[0] - w / 2, b[1], w * Math.max(0, Math.min(1, b[2])), h);
    }
    // rally flag
    if (ui.rally) { const p = R.toScreen(v, ui.rally.x, ui.rally.y); banner(ctx, p[0], p[1], 1.1 * z, D.teams[me]); }
    // where a tap sent the army
    if (ui.ping && now - ui.ping.t < 0.5) { const t = (now - ui.ping.t) / 0.5, p = R.toScreen(v, ui.ping.x, ui.ping.y); ctx.globalAlpha = 1 - t; ctx.strokeStyle = ui.ping.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(p[0], p[1], (6 + t * 22) * z, (3 + t * 11) * z, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
    // building placement ghost
    if (ui.place) {
      const d = D.buildings[ui.place.type], s = R.bldgSprite(ui.place.type, me), a = R.toScreen(v, ui.place.x + d.w / 2, ui.place.y + d.h / 2);
      const ok = ui.place.ok, pts = [R.toScreen(v, ui.place.x, ui.place.y), R.toScreen(v, ui.place.x + d.w, ui.place.y), R.toScreen(v, ui.place.x + d.w, ui.place.y + d.h), R.toScreen(v, ui.place.x, ui.place.y + d.h)];
      poly(ctx, pts, ok ? 'rgba(127,178,74,.5)' : 'rgba(210,73,60,.55)', ok ? '#EDE6D6' : '#F08070');
      ctx.globalAlpha = 0.8; blit(ctx, s, a[0], a[1], z); ctx.globalAlpha = 1;
    }
    if (ui.box) { ctx.fillStyle = 'rgba(243,212,138,.14)'; ctx.strokeStyle = BRONZE_HI; ctx.lineWidth = 2; ctx.fillRect(ui.box.x0, ui.box.y0, ui.box.x1 - ui.box.x0, ui.box.y1 - ui.box.y0); ctx.strokeRect(ui.box.x0, ui.box.y0, ui.box.x1 - ui.box.x0, ui.box.y1 - ui.box.y0); }
    // pings where something needs attention
    for (const a of ui.alerts) { const t = ((now - a.t) % 1.2) / 1.2, p = R.toScreen(v, a.x, a.y); ctx.globalAlpha = 1 - t; ctx.strokeStyle = '#E0685B'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(p[0], p[1], (10 + t * 40) * z, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
  };

  /* ---------- minimap ---------- */
  R.drawMini = function (ctx, g, v, mw, mh, ui, now) {
    const rt = g.rt, st = g.state, W = rt.W, H = rt.H, kx = mw / (W * 2), ky = mh / (H * 2), myTeam = st.players[st.human].team;
    if (!miniBase) {
      miniBase = mk(W, H); const c = miniBase.getContext('2d'), img = c.createImageData(W, H);
      const cols = { 0: [110, 139, 61], 1: [42, 108, 168], 2: [121, 180, 220], 3: [184, 156, 106] };
      for (let i = 0; i < W * H; i++) { const k = cols[rt.terrain[i]]; img.data[i * 4] = k[0]; img.data[i * 4 + 1] = k[1]; img.data[i * 4 + 2] = k[2]; img.data[i * 4 + 3] = 255; }
      c.putImageData(img, 0, 0);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, mw, mh);
    ctx.save(); ctx.transform(kx, ky, -kx, ky, mw / 2, 0);
    ctx.imageSmoothingEnabled = false; ctx.drawImage(miniBase, 0, 0);
    const nc = { tree: '#3E5520', berry: '#B5352A', deer: '#8A5A2E', gold: '#F6D675', iron: '#2C3650', stone: '#E4E8EF' };
    for (const n of rt.nodes) { if (n.dead || !rt.explored[n.y * W + n.x]) continue; const s = D.nodes[n.t].w; ctx.fillStyle = nc[n.t]; ctx.fillRect(n.x, n.y, s === 2 ? 2.6 : 1, s === 2 ? 2.6 : 1); }
    for (const b of rt.bldgs) { if (b.dead) continue; const d = D.buildings[b.t]; if (st.players[b.o].team !== myTeam && !rt.explored[b.y * W + b.x]) continue; ctx.fillStyle = D.teams[b.o].color; ctx.fillRect(b.x - 0.3, b.y - 0.3, d.w + 0.6, d.h + 0.6); }
    for (const u of rt.units) { if (u.dead) continue; if (st.players[u.o].team !== myTeam && !rt.vis[(u.y | 0) * W + (u.x | 0)]) continue; ctx.fillStyle = D.teams[u.o].color; ctx.fillRect(u.x - 0.9, u.y - 0.9, 1.8, 1.8); }
    if (fogCv) { ctx.imageSmoothingEnabled = true; ctx.drawImage(fogCv, 0, 0); }
    for (const a of ui.alerts) { if (Math.floor(now * 4) % 2) { ctx.fillStyle = '#E0685B'; ctx.fillRect(a.x - 3, a.y - 3, 6, 6); } }
    // the part of the map on screen
    const c = [R.toWorld(v, 0, 0), R.toWorld(v, v.w, 0), R.toWorld(v, v.w, v.h), R.toWorld(v, 0, v.h)];
    ctx.strokeStyle = '#EDE6D6'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); for (let i = 1; i < 4; i++) ctx.lineTo(c[i][0], c[i][1]); ctx.closePath(); ctx.stroke();
    ctx.restore();
  };
  R.miniToWorld = function (mx, my, mw, mh, W, H) { const a = (mx - mw / 2) / (mw / (W * 2)), b = my / (mh / (H * 2)); return [(a + b) / 2, (b - a) / 2]; };
})(globalThis.LE = globalThis.LE || {});
