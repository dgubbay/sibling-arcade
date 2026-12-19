/* Little Empires simulation: everything that happens in a match, with no drawing code.
   The saved game is `state` (plain JSON). `rt` holds lookup tables rebuilt from it on load. */
(function (LE) {
  'use strict';
  const D = LE.data, T = D.tuning, M = LE.map;
  const S = (LE.sim = {});

  /* ---------- small helpers ---------- */
  function rand(st) {
    st.rs = (st.rs + 0x6D2B79F5) | 0;
    let t = Math.imul(st.rs ^ (st.rs >>> 15), st.rs | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  S.rand = rand;
  function defOf(e) { return e.k === 'u' ? D.units[e.t] : e.k === 'b' ? D.buildings[e.t] : D.nodes[e.t]; }
  S.defOf = defOf;
  function dist(u, e) {
    if (e.k === 'u') return Math.hypot(e.x - u.x, e.y - u.y);
    const d = defOf(e);
    const dx = Math.max(e.x - u.x, 0, u.x - (e.x + d.w)), dy = Math.max(e.y - u.y, 0, u.y - (e.y + d.h));
    return Math.hypot(dx, dy);
  }
  S.dist = dist;
  function centre(e) { if (e.k === 'u') return { x: e.x, y: e.y }; const d = defOf(e); return { x: e.x + d.w / 2, y: e.y + d.h / 2 }; }
  S.centre = centre;
  function get(g, id) { return id ? g.state.ents[id] || null : null; }
  S.get = get;
  function enemies(g, a, b) { return a !== b && g.state.players[a].team !== g.state.players[b].team; }
  S.enemies = enemies;
  function isSoldier(u) { const c = D.units[u.t].cls; return c !== 'worker' && c !== 'scout'; }
  S.isSoldier = isSoldier;
  function ev(g, e) { g.rt.events.push(e); }
  function passable(rt, owner, x, y) {
    if (x < 0 || y < 0 || x >= rt.W || y >= rt.H) return false;
    const b = rt.block[y * rt.W + x];
    return b === 0 || b === owner + 1;
  }
  S.passable = passable;
  S.canAfford = function (p, cost) { for (const k in cost) if (p.res[D.costKeys[k]] < cost[k]) return false; return true; };
  S.missing = function (p, cost) { for (const k in cost) if (p.res[D.costKeys[k]] < cost[k]) return D.costKeys[k]; return null; };
  function pay(p, cost) { for (const k in cost) p.res[D.costKeys[k]] -= cost[k]; }
  function refund(p, cost) { for (const k in cost) p.res[D.costKeys[k]] += cost[k]; }

  /* ---------- runtime tables ---------- */
  function makeRt(m) {
    const n = m.W * m.H;
    const rt = { W: m.W, H: m.H, terrain: m.terrain, block: new Uint8Array(n), occ: new Int32Array(n),
      units: [], bldgs: [], nodes: [], grid: [], gw: Math.ceil(m.W / 2), vis: new Uint8Array(n), explored: new Uint8Array(n),
      events: [], budget: 0, visT: 0, secT: 0, dirty: false, starts: m.starts };
    for (let i = 0; i < n; i++) if (m.terrain[i] === M.WATER) rt.block[i] = 255;
    for (let i = 0; i < rt.gw * rt.gw; i++) rt.grid.push([]);
    return rt;
  }
  function stamp(g, e, on) {
    const rt = g.rt, d = defOf(e);
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) {
      const idx = (e.y + j) * rt.W + e.x + i;
      rt.occ[idx] = on ? e.id : 0;
      rt.block[idx] = !on || d.walkable ? 0 : d.wall ? e.o + 1 : 255;
    }
  }
  function register(g, e) {
    const rt = g.rt;
    if (e.k === 'u') rt.units.push(e);
    else { (e.k === 'b' ? rt.bldgs : rt.nodes).push(e); stamp(g, e, true); }
  }
  function addEnt(g, e) { e.id = g.state.nextId++; g.state.ents[e.id] = e; register(g, e); return e; }
  function removeEnt(g, e) {
    if (e.dead) return;
    e.dead = true; delete g.state.ents[e.id];
    if (e.k !== 'u') stamp(g, e, false);
    g.rt.dirty = true;
  }
  function purge(rt) {
    rt.units = rt.units.filter(e => !e.dead); rt.bldgs = rt.bldgs.filter(e => !e.dead); rt.nodes = rt.nodes.filter(e => !e.dead);
    rt.dirty = false;
  }

  /* ---------- new game, save, load ---------- */
  S.newGame = function (opts) {
    const m = M.generate(opts.seed);
    const state = { v: 1, seed: opts.seed, rs: opts.seed | 0, time: 0, nextId: 1, map: 'thessaly', speed: opts.speed || 1,
      peace: opts.peace || 0, assists: Object.assign({ autoGather: true, warnings: true }, opts.assists || {}),
      players: [], ents: {}, over: null, human: 0 };
    const g = { state, rt: makeRt(m) };
    opts.players.forEach((po, i) => {
      const s = m.starts[i], diff = po.isAI ? D.difficulty[po.diff] : null;
      state.players.push({ id: i, name: po.name, nation: po.nation, isAI: !!po.isAI, diff: po.diff || null, team: i,
        res: Object.assign({}, D.startRes[opts.startRes || 'normal']), era: 1, pop: 0, popCap: 0, tech: {}, alive: true,
        gm: diff ? diff.gather : 1, sx: s.x, sy: s.y,
        stats: { gathered: 0, trained: 0, lost: 0, razed: 0, built: 0 }, ai: po.isAI ? {} : null });
    });
    for (const n of m.nodes) addEnt(g, { k: 'r', t: n.t, x: n.x, y: n.y, amt: D.nodes[n.t].amt });
    state.players.forEach(p => {
      const gov = addEnt(g, { k: 'b', t: 'gov', o: p.id, x: p.sx, y: p.sy, hp: D.buildings.gov.hp, done: true, prog: 1, q: [], cd: 0 });
      for (let i = 0; i < 5; i++) spawnUnit(g, gov, 'worker', true);
      spawnUnit(g, gov, 'scout', true);
    });
    // you start out knowing the land around your own town
    const hp = state.players[state.human], rt = g.rt;
    for (let y = 0; y < rt.H; y++) for (let x = 0; x < rt.W; x++) if (Math.hypot(x - hp.sx - 1, y - hp.sy - 1) < 16) rt.explored[y * rt.W + x] = 1;
    S.recount(g); S.updateVision(g);
    return g;
  };
  S.serialize = function (g) {
    const ex = g.rt.explored; let s = '';
    for (let i = 0; i < ex.length; i += 6) {
      let v = 0; for (let j = 0; j < 6; j++) v |= (ex[i + j] ? 1 : 0) << j;
      s += String.fromCharCode(48 + v);
    }
    return JSON.stringify({ state: g.state, explored: s });
  };
  S.load = function (json) {
    const o = typeof json === 'string' ? JSON.parse(json) : json;
    const state = o.state, m = M.generate(state.seed);
    const g = { state, rt: makeRt(m) };
    for (const id in state.ents) register(g, state.ents[id]);
    const ex = g.rt.explored, s = o.explored || '';
    for (let i = 0; i < ex.length; i++) ex[i] = ((s.charCodeAt((i / 6) | 0) - 48) >> (i % 6)) & 1;
    S.recount(g); S.updateVision(g);
    return g;
  };

  /* ---------- population, vision ---------- */
  S.recount = function (g) {
    const st = g.state, rt = g.rt;
    for (const p of st.players) { p.pop = 0; p.popCap = 0; }
    for (const u of rt.units) if (!u.dead) st.players[u.o].pop++;
    for (const b of rt.bldgs) {
      if (b.dead) continue;
      const p = st.players[b.o], d = D.buildings[b.t];
      if (b.done && d.pop) p.popCap += d.pop;
      for (const q of b.q) if (q.u) p.pop++;
    }
    for (const p of st.players) p.popCap = Math.min(T.popMax, p.popCap);
    for (const n of rt.nodes) n.us = 0;
    for (const u of rt.units) if (u.st === 'gather' && u.tg) { const n = st.ents[u.tg]; if (n) n.us = (n.us || 0) + 1; }
  };
  S.updateVision = function (g) {
    const rt = g.rt, W = rt.W, H = rt.H, vis = rt.vis, ex = rt.explored, team = g.state.players[g.state.human].team;
    vis.fill(0);
    function reveal(cx, cy, r) {
      const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r));
      const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r)), r2 = r * r;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r2) { vis[y * W + x] = 1; ex[y * W + x] = 1; }
      }
    }
    for (const u of rt.units) if (!u.dead && g.state.players[u.o].team === team) reveal(u.x, u.y, D.units[u.t].sight);
    for (const b of rt.bldgs) if (!b.dead && g.state.players[b.o].team === team) { const c = centre(b); reveal(c.x, c.y, D.buildings[b.t].sight + (b.done ? 0 : -1)); }
    rt.visVersion = (rt.visVersion || 0) + 1;
  };

  /* ---------- spawning ---------- */
  function freeSpotNear(g, owner, b, tx, ty) {
    const d = defOf(b), rt = g.rt;
    let best = null, bd = 1e9;
    for (let ring = 1; ring <= 3 && !best; ring++) {
      for (let y = b.y - ring; y < b.y + d.h + ring; y++) for (let x = b.x - ring; x < b.x + d.w + ring; x++) {
        if (x > b.x - ring && x < b.x + d.w + ring - 1 && y > b.y - ring && y < b.y + d.h + ring - 1) continue;
        if (!passable(rt, owner, x, y) || rt.occ[y * rt.W + x]) continue;
        const dd = Math.hypot(x + 0.5 - tx, y + 0.5 - ty);
        if (dd < bd) { bd = dd; best = { x, y }; }
      }
    }
    return best || { x: b.x, y: b.y + d.h };
  }
  function spawnUnit(g, b, type, quiet) {
    const st = g.state, d = D.units[type], c = centre(b);
    const tx = b.rx != null ? b.rx : c.x + (rand(st) - 0.5) * 6, ty = b.ry != null ? b.ry : c.y + 4 + rand(st) * 2;
    const spot = freeSpotNear(g, b.o, b, tx, ty);
    const u = addEnt(g, { k: 'u', t: type, o: b.o, x: spot.x + 0.3 + rand(st) * 0.4, y: spot.y + 0.3 + rand(st) * 0.4, hp: d.hp, st: 'idle',
      tg: 0, path: null, pi: 0, np: false, goal: null, carry: 0, ct: '', cd: 0, acc: 0, face: 1, am: false, sc: rand(st) });
    if (quiet) return u;
    const p = st.players[b.o];
    p.stats.trained++;
    ev(g, { type: 'trained', o: b.o, id: u.id, ut: type, x: u.x, y: u.y });
    if (b.rn && get(g, b.rn) && d.cls === 'worker') S.cmdGather(g, [u.id], b.rn);
    else if (b.rx != null) S.cmdMove(g, [u.id], b.rx, b.ry, isSoldier(u));
    else if (d.cls === 'worker' && !p.isAI && st.assists.autoGather) S.autoAssign(g, u);
    return u;
  }

  /* ---------- movement ---------- */
  function setGoalPoint(g, u, x, y) {
    const rt = g.rt;
    let tx = Math.max(0, Math.min(rt.W - 1, Math.floor(x))), ty = Math.max(0, Math.min(rt.H - 1, Math.floor(y)));
    let fx = x, fy = y;
    if (!passable(rt, u.o, tx, ty)) { // nearest free tile
      let found = false;
      for (let r = 1; r < 8 && !found; r++) for (let j = -r; j <= r && !found; j++) for (let i = -r; i <= r && !found; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        if (passable(rt, u.o, tx + i, ty + j)) { tx += i; ty += j; fx = tx + 0.5; fy = ty + 0.5; found = true; }
      }
    }
    u.goal = { x0: tx, y0: ty, x1: tx, y1: ty, adj: false, fx, fy };
    u.path = null; u.np = true;
  }
  function setGoalEnt(g, u, e) {
    if (e.k === 'u') return setGoalPoint(g, u, e.x, e.y);
    const d = defOf(e);
    u.goal = { x0: e.x, y0: e.y, x1: e.x + d.w - 1, y1: e.y + d.h - 1, adj: !d.walkable };
    u.path = null; u.np = true;
  }
  /* Walks along the path. Returns true once there is nowhere further to go. */
  function follow(g, u, dt) {
    const rt = g.rt;
    if (u.np) {
      if (rt.budget <= 0) return false;
      rt.budget--;
      const r = M.findPath(rt, u.o, Math.floor(u.x), Math.floor(u.y), u.goal);
      u.path = r.path; u.pi = 0; u.np = false; u.pp = r.partial;
    }
    if (!u.path) return true;
    let left = (T.speedBase + T.speedStep * D.units[u.t].speed) * dt;
    while (left > 0) {
      if (u.pi >= u.path.length) {
        // final small step to the exact spot
        if (u.goal && u.goal.fx != null && !u.pp) {
          const dx = u.goal.fx - u.x, dy = u.goal.fy - u.y, d = Math.hypot(dx, dy);
          if (d > 0.05 && d < 1.5) { const s = Math.min(left, d); u.x += dx / d * s; u.y += dy / d * s; if (s < d) return false; }
        }
        u.path = null; return true;
      }
      const idx = u.path[u.pi], tx = idx % rt.W, ty = (idx - tx) / rt.W;
      const b = rt.block[idx];
      if (b !== 0 && b !== u.o + 1) { u.np = true; return false; } // something was built in the way
      const dx = tx + 0.5 - u.x, dy = ty + 0.5 - u.y, d = Math.hypot(dx, dy);
      if (dx > 0.01) u.face = 1; else if (dx < -0.01) u.face = -1;
      if (d <= left) { u.x = tx + 0.5; u.y = ty + 0.5; left -= d; u.pi++; }
      else { u.x += dx / d * left; u.y += dy / d * left; left = 0; }
    }
    return false;
  }
  function idle(u) { u.st = 'idle'; u.tg = 0; u.path = null; u.np = false; u.am = false; u.job = ''; }

  /* ---------- commands ---------- */
  function mine(g, ids, owner) { return ids.map(id => get(g, id)).filter(u => u && u.k === 'u' && (owner == null || u.o === owner)); }
  S.cmdMove = function (g, ids, x, y, attackMove) {
    const us = mine(g, ids), n = us.length, cols = Math.ceil(Math.sqrt(n));
    us.forEach((u, i) => {
      const ox = n > 1 ? ((i % cols) - (cols - 1) / 2) * 0.85 : 0, oy = n > 1 ? (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * 0.85 : 0;
      u.st = 'move'; u.tg = 0; u.job = '';
      u.am = !!attackMove && isSoldier(u); u.ax = x + ox; u.ay = y + oy;
      setGoalPoint(g, u, x + ox, y + oy);
    });
  };
  S.cmdStop = function (g, ids) { mine(g, ids).forEach(idle); };
  S.cmdExplore = function (g, ids) { mine(g, ids).forEach(u => { idle(u); u.st = 'explore'; }); };
  function startGather(g, u, n) {
    const res = D.nodes[n.t].res;
    if (u.ct !== res) { u.carry = 0; u.ct = res; }
    u.st = 'gather'; u.tg = n.id; u.rk = n.t; u.gx = n.x; u.gy = n.y; u.job = 'gather'; u.am = false;
    setGoalEnt(g, u, n);
  }
  S.cmdGather = function (g, ids, nodeId) {
    const n = get(g, nodeId); if (!n || n.k !== 'r') return;
    mine(g, ids).forEach(u => { if (D.units[u.t].cls === 'worker') startGather(g, u, n); else S.cmdMove(g, [u.id], n.x, n.y, false); });
  };
  S.cmdBuild = function (g, ids, bId) {
    const b = get(g, bId); if (!b || b.k !== 'b') return;
    mine(g, ids).forEach(u => {
      if (D.units[u.t].cls !== 'worker' || u.o !== b.o) return;
      u.st = 'build'; u.tg = b.id; u.job = 'build'; u.am = false; setGoalEnt(g, u, b);
    });
  };
  S.cmdFarm = function (g, ids, bId) {
    const b = get(g, bId); if (!b || b.t !== 'farm') return;
    mine(g, ids).forEach(u => {
      if (D.units[u.t].cls !== 'worker' || u.o !== b.o) return;
      if (u.ct !== 'food') { u.carry = 0; u.ct = 'food'; }
      u.st = 'farm'; u.tg = b.id; u.job = 'farm'; u.fm = b.id; u.am = false; setGoalEnt(g, u, b);
    });
  };
  S.cmdAttack = function (g, ids, targetId) {
    const t = get(g, targetId); if (!t) return;
    const c = centre(t);
    mine(g, ids).forEach(u => {
      if (!enemies(g, u.o, t.o)) return;
      if (D.units[u.t].cls === 'worker' && t.k === 'u') return; // workers do not fight
      u.st = 'attack'; u.tg = t.id; u.job = ''; u.am = isSoldier(u); u.ax = c.x; u.ay = c.y; u.rp = 0;
      setGoalEnt(g, u, t);
    });
  };

  S.canPlace = function (g, owner, type, tx, ty) {
    const rt = g.rt, d = D.buildings[type], p = g.state.players[owner];
    if (!d || d.era > p.era) return false;
    for (let j = 0; j < d.h; j++) for (let i = 0; i < d.w; i++) {
      const x = tx + i, y = ty + j;
      if (x < 1 || y < 1 || x >= rt.W - 1 || y >= rt.H - 1) return false;
      const idx = y * rt.W + x, t = rt.terrain[idx];
      if ((t !== M.GRASS && t !== M.SAND) || rt.occ[idx] || rt.block[idx]) return false;
      if (!p.isAI && !rt.explored[idx]) return false;
    }
    return true;
  };
  S.placeBuilding = function (g, owner, type, tx, ty, builderIds) {
    const p = g.state.players[owner], d = D.buildings[type], cost = D.cost(d, p);
    if (!S.canPlace(g, owner, type, tx, ty)) return { err: 'place' };
    const miss = S.missing(p, cost); if (miss) return { err: 'res', res: miss };
    pay(p, cost);
    const b = addEnt(g, { k: 'b', t: type, o: owner, x: tx, y: ty, hp: Math.max(1, d.hp * 0.05), done: false, prog: 0, q: [], cd: 0 });
    // shove anyone standing on the spot is not needed: pathfinding lets units walk out of a blocked tile
    if (builderIds && builderIds.length) S.cmdBuild(g, builderIds, b.id);
    ev(g, { type: 'placed', o: owner, id: b.id });
    return { id: b.id };
  };
  S.eraReady = function (g, p) {
    const era = D.eras[p.era + 1]; if (!era || p.era >= D.maxEra) return { ok: false, why: 'max' };
    let have = 0;
    for (const t of era.needAny2) if (g.rt.bldgs.some(b => b.o === p.id && b.t === t && b.done && !b.dead)) have++;
    if (have < 2) return { ok: false, why: 'need' };
    if (g.rt.bldgs.some(b => b.o === p.id && b.q.some(q => q.era))) return { ok: false, why: 'busy' };
    const miss = S.missing(p, era.cost); if (miss) return { ok: false, why: 'res', res: miss };
    return { ok: true };
  };
  S.queue = function (g, bId, what) { // what: {u:type} | {tech:id} | {era:true}
    const b = get(g, bId); if (!b || !b.done) return { err: 'no' };
    const p = g.state.players[b.o], mods = D.nations[p.nation].mods;
    if (b.q.length >= 5) return { err: 'full' };
    let cost, tt;
    if (what.u) {
      const d = D.units[what.u];
      if (d.era > p.era) return { err: 'era' };
      if (p.pop >= p.popCap) return { err: 'pop' };
      cost = D.cost(d, p); tt = d.time / (d.cls === 'cav' && mods.cavTrain ? mods.cavTrain : 1);
    } else if (what.tech) {
      const d = D.tech[what.tech];
      if (p.tech[what.tech] || g.rt.bldgs.some(x => x.o === p.id && x.q.some(q => q.tech === what.tech))) return { err: 'done' };
      cost = D.cost(d, p); tt = d.time / (d.at === 'school' && mods.schoolSpeed ? mods.schoolSpeed : 1);
    } else {
      const r = S.eraReady(g, p); if (!r.ok) return { err: r.why, res: r.res };
      cost = D.eras[p.era + 1].cost; tt = T.eraTime;
    }
    const miss = S.missing(p, cost); if (miss) return { err: 'res', res: miss };
    pay(p, cost);
    b.q.push(Object.assign({ t: 0, tt, cost }, what));
    if (what.u) p.pop++;
    return { ok: true };
  };
  S.cancelQueue = function (g, bId, i) {
    const b = get(g, bId); if (!b || !b.q[i]) return;
    const q = b.q.splice(i, 1)[0], p = g.state.players[b.o];
    refund(p, q.cost); if (q.u) p.pop--;
  };
  S.setRally = function (g, bId, x, y, nodeId) { const b = get(g, bId); if (b) { b.rx = x; b.ry = y; b.rn = nodeId || 0; } };
  S.marketSwap = function (g, owner, give, getRes) {
    const p = g.state.players[owner];
    if (give === getRes || p.res[give] < T.marketGive) return false;
    p.res[give] -= T.marketGive; p.res[getRes] += T.marketGet; return true;
  };
  S.demolish = function (g, bId) {
    const b = get(g, bId); if (!b || b.t === 'gov') return;
    if (!b.done) refund(g.state.players[b.o], D.cost(D.buildings[b.t], g.state.players[b.o]));
    ev(g, { type: 'crumble', x: centre(b).x, y: centre(b).y, w: D.buildings[b.t].w });
    removeEnt(g, b); S.recount(g);
  };

  /* ---------- finding things ---------- */
  function nodeReachable(rt, owner, n) {
    const d = D.nodes[n.t];
    for (let y = n.y - 1; y <= n.y + d.h; y++) for (let x = n.x - 1; x <= n.x + d.w; x++) if (passable(rt, owner, x, y)) return true;
    return false;
  }
  S.findNode = function (g, owner, kinds, x, y, maxD, excludeId) {
    const rt = g.rt, human = !g.state.players[owner].isAI;
    let best = null, bs = maxD || 1e9;
    for (const n of rt.nodes) {
      if (n.dead || n.amt <= 0 || n.id === excludeId || kinds.indexOf(n.t) < 0) continue;
      if (human && !rt.explored[n.y * rt.W + n.x]) continue;
      const d = D.nodes[n.t];
      const s = Math.hypot(n.x + d.w / 2 - x, n.y + d.h / 2 - y) + (n.us || 0) * (d.w > 1 ? 0.5 : 1.6);
      if (s < bs && nodeReachable(rt, owner, n)) { bs = s; best = n; }
    }
    return best;
  };
  const KINDS = { food: ['berry', 'deer'], wood: ['tree'], gold: ['gold'], iron: ['iron'], stone: ['stone'] };
  S.KINDS = KINDS;
  function findDrop(g, u, res) {
    let best = null, bd = 1e9;
    for (const b of g.rt.bldgs) {
      if (b.dead || b.o !== u.o || !b.done) continue;
      const d = D.buildings[b.t]; if (!d.drop || d.drop.indexOf(res) < 0) continue;
      const dd = dist(u, b); if (dd < bd) { bd = dd; best = b; }
    }
    return best;
  }
  S.freeFarm = function (g, owner, x, y) {
    let best = null, bd = 1e9; const now = g.state.time;
    for (const b of g.rt.bldgs) {
      if (b.dead || b.o !== owner || b.t !== 'farm' || !b.done) continue;
      if (b.wk && now - (b.wt || 0) < 3 && get(g, b.wk)) continue;
      const dd = Math.hypot(b.x - x, b.y - y); if (dd < bd) { bd = dd; best = b; }
    }
    return best;
  };
  /* Send a worker to whatever the player is shortest of. */
  S.autoAssign = function (g, u, forceRes) {
    const p = g.state.players[u.o], rt = g.rt;
    const hasBarracks = rt.bldgs.some(b => b.o === u.o && b.t === 'barracks' && !b.dead);
    const w = { food: 1, wood: 1, iron: hasBarracks ? 0.45 : 0, gold: p.era >= 2 ? 0.4 : 0, stone: p.res.stone < 60 || p.era >= 2 ? 0.3 : 0 };
    const order = forceRes ? [forceRes] : D.resources.filter(r => w[r] > 0).sort((a, b) => p.res[a] / w[a] - p.res[b] / w[b]);
    for (const res of order) {
      if (res === 'food') { const f = S.freeFarm(g, u.o, u.x, u.y); const n = S.findNode(g, u.o, KINDS.food, u.x, u.y, 26); if (n) { startGather(g, u, n); return true; } if (f) { f.wk = u.id; f.wt = g.state.time; S.cmdFarm(g, [u.id], f.id); return true; } continue; }
      const n = S.findNode(g, u.o, KINDS[res], u.x, u.y, 40);
      if (n) { startGather(g, u, n); return true; }
    }
    return false;
  };

  /* ---------- combat ---------- */
  function nearUnits(rt, x, y, r, fn) {
    const gw = rt.gw, x0 = Math.max(0, (x - r) >> 1), x1 = Math.min(gw - 1, (x + r) >> 1), y0 = Math.max(0, (y - r) >> 1), y1 = Math.min(gw - 1, (y + r) >> 1);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const c = rt.grid[cy * gw + cx]; for (let i = 0; i < c.length; i++) fn(c[i]); }
  }
  S.nearUnits = nearUnits;
  function acquire(g, u, withWalls) {
    const rt = g.rt; let best = null, bd = Math.max(T.aggro, D.units[u.t].range + 1.5);
    nearUnits(rt, u.x, u.y, bd, e => { if (!e.dead && enemies(g, u.o, e.o)) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } } });
    if (best) return best;
    let bs = 1e9;
    for (const b of rt.bldgs) {
      if (b.dead || !enemies(g, u.o, b.o)) continue;
      const wall = D.buildings[b.t].wall; if (wall && !withWalls) continue;
      const d = dist(u, b); if (d > T.aggro) continue;
      const s = d + (wall ? 2 : 0) + (b.t === 'tower' ? -1 : 0);
      if (s < bs) { bs = s; best = b; }
    }
    return best;
  }
  function unitAttack(g, u) {
    const p = g.state.players[u.o], d = D.units[u.t], mods = D.nations[p.nation].mods;
    let a = d.atk;
    if (isSoldier(u) && p.tech.weapons1) a += 1;
    if (d.cls === 'cav' && mods.cavAttack) a *= mods.cavAttack;
    return a;
  }
  function unitArmor(g, u) { const p = g.state.players[u.o]; return D.units[u.t].armor + (isSoldier(u) && p.tech.armor1 ? 1 : 0); }
  function damage(g, t, dmg, byOwner, from) {
    if (t.dead) return;
    t.hp -= dmg;
    const c = centre(t);
    ev(g, { type: 'hit', x: c.x, y: c.y, dmg, o: t.o, b: t.k === 'b' });
    if (t.k === 'u') {
      if (t.hp <= 0) {
        const p = g.state.players[t.o]; p.stats.lost++; p.pop--;
        ev(g, { type: 'faint', x: t.x, y: t.y, ut: t.t, o: t.o, face: t.face });
        removeEnt(g, t);
      } else if (from && !from.dead && isSoldier(t) && (t.st === 'idle' || (t.st === 'move' && t.am))) {
        t.st = 'attack'; t.tg = from.id; t.rp = 0; if (!t.am) { t.am = true; t.ax = t.x; t.ay = t.y; } setGoalEnt(g, t, from);
      }
    } else {
      ev(g, { type: 'attacked', o: t.o, x: c.x, y: c.y });
      const pl = g.state.players[t.o]; if (pl.ai) { pl.ai.hurtX = c.x; pl.ai.hurtY = c.y; pl.ai.hurtT = g.state.time; }
      if (t.hp <= 0) {
        const def = D.buildings[t.t];
        g.state.players[byOwner].stats.razed++;
        if (t.t === 'gov' && t.done) { // captured: it changes colours and banner
          const old = t.o; t.o = byOwner; t.hp = def.hp * T.captureHp; t.q = []; t.rx = null; t.rn = 0;
          ev(g, { type: 'captured', x: c.x, y: c.y, o: byOwner, from: old });
          S.recount(g); checkDefeat(g, old);
        } else {
          ev(g, { type: 'crumble', x: c.x, y: c.y, w: def.w });
          removeEnt(g, t); S.recount(g);
          if (t.t === 'gov') checkDefeat(g, t.o);
        }
      }
    }
  }
  function hit(g, u, t) {
    const d = D.units[u.t]; let dmg;
    if (t.k === 'u') {
      const mult = (D.counters[d.cls] || {})[D.units[t.t].cls] || 1;
      dmg = Math.max(1, Math.round(unitAttack(g, u) * mult - unitArmor(g, t)));
    } else dmg = Math.max(1, Math.round(unitAttack(g, u) * T.vsBuilding));
    const c = centre(t);
    u.face = c.x - c.y >= u.x - u.y ? 1 : -1; u.sw = g.state.time;
    if (d.range > 2) ev(g, { type: 'shot', x: u.x, y: u.y, tx: c.x, ty: c.y, w: d.look.weapon });
    damage(g, t, dmg, u.o, u);
  }
  function checkDefeat(g, pid) {
    const st = g.state, p = st.players[pid];
    if (!p.alive || g.rt.bldgs.some(b => !b.dead && b.o === pid && b.t === 'gov')) return;
    p.alive = false;
    for (const u of g.rt.units) if (!u.dead && u.o === pid) { ev(g, { type: 'faint', x: u.x, y: u.y, ut: u.t, o: u.o, face: u.face }); removeEnt(g, u); }
    for (const b of g.rt.bldgs) if (!b.dead && b.o === pid) { const c = centre(b); ev(g, { type: 'crumble', x: c.x, y: c.y, w: D.buildings[b.t].w }); removeEnt(g, b); }
    ev(g, { type: 'defeated', o: pid });
    const human = st.players[st.human];
    if (!human.alive) st.over = { won: false };
    else if (!st.players.some(q => q.alive && q.team !== human.team)) st.over = { won: true };
    S.recount(g);
  }

  /* ---------- unit states ---------- */
  function resumeOrIdle(g, u) {
    u.tg = 0;
    if (u.am && Math.hypot(u.ax - u.x, u.ay - u.y) > 1.2) { u.st = 'move'; setGoalPoint(g, u, u.ax, u.ay); }
    else idle(u);
  }
  function updAttack(g, u, dt) {
    const t = get(g, u.tg), d = D.units[u.t];
    if (!t || !enemies(g, u.o, t.o)) return resumeOrIdle(g, u);
    const dd = dist(u, t), reach = d.range <= 1 ? 0.95 : d.range === 2 ? 1.7 : d.range;
    if (dd <= reach) {
      u.path = null; u.np = false;
      if (u.cd <= 0) { hit(g, u, t); u.cd = T.attackInterval; }
      return;
    }
    if (t.k === 'u') { u.rp -= dt; if (u.rp <= 0 || (!u.path && !u.np)) { u.rp = 0.7; setGoalEnt(g, u, t); } }
    else if (!u.path && !u.np) setGoalEnt(g, u, t);
    if (follow(g, u, dt) && dist(u, t) > reach + 0.3) {
      // cannot get there: look for something in the way (a wall, most likely)
      const o = acquire(g, u, true);
      if (o && o.id !== t.id && dist(u, o) < 3) { u.tg = o.id; setGoalEnt(g, u, o); }
      else if (u.pp) { u.st = 'idle'; u.tg = 0; u.path = null; u.blk = g.state.time; }
    }
  }
  function nextNode(g, u, exclude) {
    const n = S.findNode(g, u.o, u.rk === 'berry' || u.rk === 'deer' ? KINDS.food : [u.rk], u.gx != null ? u.gx : u.x, u.gy != null ? u.gy : u.y, 30, exclude);
    if (n) { startGather(g, u, n); return true; }
    if (u.rk === 'berry' || u.rk === 'deer') { const f = S.freeFarm(g, u.o, u.x, u.y); if (f) { f.wk = u.id; f.wt = g.state.time; S.cmdFarm(g, [u.id], f.id); return true; } }
    return false;
  }
  function gatherRate(g, u, res, perMin) {
    const p = g.state.players[u.o]; let r = perMin / 60 * T.gatherScale * p.gm;
    if (p.tech.pickaxes && (res === 'gold' || res === 'iron' || res === 'stone')) r *= 1.2;
    return r;
  }
  function carryCap(g, u) { return g.state.players[u.o].tech.baskets ? T.carryUpgraded : T.carry; }
  function goReturn(g, u) {
    const b = findDrop(g, u, u.ct);
    if (!b) { u.st = 'idle'; u.path = null; return; }
    u.st = 'return'; u.dp = b.id; setGoalEnt(g, u, b);
  }
  function updGather(g, u, dt) {
    const n = get(g, u.tg);
    if (!n || n.amt <= 0) { if (!nextNode(g, u)) { if (u.carry > 0) goReturn(g, u); else idle(u); } return; }
    if (dist(u, n) <= 0.9) {
      u.path = null; u.np = false; u.wk = g.state.time;
      const c = centre(n); u.face = c.x - c.y >= u.x - u.y ? 1 : -1;
      const def = D.nodes[n.t];
      u.acc += gatherRate(g, u, def.res, def.rate) * dt;
      const had = u.carry;
      while (u.acc >= 1 && n.amt > 0) { u.acc -= 1; u.carry++; n.amt--; }
      if (u.carry > had) ev(g, { type: 'gain', o: u.o, res: def.res, n: u.carry - had, x: n.x + def.w / 2, y: n.y + def.h / 2 });
      if (n.amt <= 0) { ev(g, { type: 'depleted', x: n.x, y: n.y, t: n.t }); removeEnt(g, n); }
      if (u.carry >= carryCap(g, u)) goReturn(g, u);
    } else if (follow(g, u, dt) && dist(u, n) > 0.9) {
      if (!nextNode(g, u, n.id)) idle(u);
    }
  }
  function updReturn(g, u, dt) {
    let b = get(g, u.dp);
    if (!b || b.o !== u.o) { goReturn(g, u); return; }
    if (dist(u, b) <= 0.9) {
      const p = g.state.players[u.o];
      p.res[u.ct] += u.carry; p.stats.gathered += u.carry; u.carry = 0; u.path = null; u.np = false;
      if (u.job === 'farm') { const f = get(g, u.fm); if (f) { u.st = 'farm'; u.tg = f.id; setGoalEnt(g, u, f); } else idle(u); }
      else if (u.job === 'gather') { const n = get(g, u.tg); if (n && n.amt > 0) { u.st = 'gather'; setGoalEnt(g, u, n); } else if (!nextNode(g, u)) idle(u); }
      else idle(u);
    } else if (follow(g, u, dt) && dist(u, b) > 0.9) idle(u);
  }
  function updFarm(g, u, dt) {
    const f = get(g, u.tg);
    if (!f || f.o !== u.o) return idle(u);
    if (!f.done) { u.st = 'build'; u.job = 'build'; setGoalEnt(g, u, f); return; }
    if (f.wk && f.wk !== u.id && g.state.time - (f.wt || 0) < 3 && get(g, f.wk)) {
      const o = S.freeFarm(g, u.o, u.x, u.y); if (o) { o.wk = u.id; o.wt = g.state.time; S.cmdFarm(g, [u.id], o.id); } else idle(u); return;
    }
    f.wk = u.id; f.wt = g.state.time;
    if (dist(u, f) <= 0.05) {
      u.wk = g.state.time;
      // wander slowly inside the field
      if (!u.path && !u.np && rand(g.state) < dt * 0.4) { u.goal = { x0: f.x, y0: f.y, x1: f.x + 1, y1: f.y + 1, adj: false, fx: f.x + 0.3 + rand(g.state) * 1.4, fy: f.y + 0.3 + rand(g.state) * 1.4 }; u.goal.x0 = u.goal.x1 = Math.floor(u.goal.fx); u.goal.y0 = u.goal.y1 = Math.floor(u.goal.fy); u.np = true; }
      if (u.path || u.np) follow(g, u, dt * 0.5);
      const p = g.state.players[u.o];
      u.acc += gatherRate(g, u, 'food', D.farmRate) * (p.tech.crops ? 1.2 : 1) * dt;
      const had = u.carry;
      while (u.acc >= 1) { u.acc -= 1; u.carry++; }
      if (u.carry > had) ev(g, { type: 'gain', o: u.o, res: 'food', n: u.carry - had, x: f.x + 1, y: f.y + 1 });
      if (u.carry >= carryCap(g, u)) goReturn(g, u);
    } else {
      if (!u.path && !u.np) setGoalEnt(g, u, f);
      if (follow(g, u, dt) && dist(u, f) > 0.05) idle(u);
    }
  }
  function complete(g, b) {
    b.done = true; b.prog = 1; b.hp = D.buildings[b.t].hp;
    g.state.players[b.o].stats.built++;
    ev(g, { type: 'built', o: b.o, id: b.id, bt: b.t });
    S.recount(g);
  }
  function afterBuild(g, u, b) {
    // carry on with the next unfinished building nearby, then go and do something useful
    let best = null, bd = 16;
    for (const o of g.rt.bldgs) if (!o.dead && o.o === u.o && !o.done) { const d = dist(u, o); if (d < bd) { bd = d; best = o; } }
    if (best) return S.cmdBuild(g, [u.id], best.id);
    const p = g.state.players[u.o];
    if (b && b.t === 'farm' && !(b.wk && get(g, b.wk) && b.wk !== u.id)) { b.wk = u.id; b.wt = g.state.time; return S.cmdFarm(g, [u.id], b.id); }
    if (b && D.buildings[b.t].drop && b.t !== 'gov') {
      const res = D.buildings[b.t].drop, kinds = [].concat.apply([], res.map(r => KINDS[r]));
      const n = S.findNode(g, u.o, kinds, u.x, u.y, 12); if (n) return startGather(g, u, n);
    }
    idle(u);
    if (!p.isAI && g.state.assists.autoGather) S.autoAssign(g, u);
  }
  function updBuild(g, u, dt) {
    const b = get(g, u.tg);
    if (!b || b.o !== u.o) return afterBuild(g, u, null);
    const def = D.buildings[b.t];
    if (b.done && b.hp >= def.hp) return afterBuild(g, u, b);
    if (dist(u, b) <= 0.9) {
      u.path = null; u.np = false; u.wk = g.state.time;
      const p = g.state.players[u.o], mods = D.nations[p.nation].mods;
      const rate = (mods.buildSpeed || 1) * (p.tech.builders ? 1.25 : 1) * (p.isAI ? 1 : 1);
      if (!b.done) {
        const dp = dt * rate / def.time; b.prog += dp; b.hp = Math.min(def.hp, b.hp + dp * def.hp);
        if (b.prog >= 1) complete(g, b);
      } else b.hp = Math.min(def.hp, b.hp + 25 * dt * rate);
    } else if (follow(g, u, dt) && dist(u, b) > 0.9) idle(u);
  }
  function updExplore(g, u, dt) {
    const rt = g.rt, st = g.state;
    if (!u.path && !u.np) {
      let best = null, bd = 1e9;
      for (let i = 0; i < 24; i++) {
        const x = 2 + Math.floor(rand(st) * (rt.W - 4)), y = 2 + Math.floor(rand(st) * (rt.H - 4));
        if (rt.explored[y * rt.W + x] || !passable(rt, u.o, x, y)) continue;
        const d = Math.hypot(x - u.x, y - u.y); if (d < bd) { bd = d; best = { x, y }; }
      }
      if (!best) return idle(u);
      setGoalPoint(g, u, best.x + 0.5, best.y + 0.5);
    }
    if (follow(g, u, dt)) { u.path = null; }
  }
  function updUnit(g, u, dt) {
    if (u.cd > 0) u.cd -= dt;
    switch (u.st) {
      case 'idle':
        if (isSoldier(u)) { u.sc -= dt; if (u.sc <= 0) { u.sc = 0.5; const t = acquire(g, u, g.state.time - (u.blk || -99) < 5); if (t) { u.st = 'attack'; u.tg = t.id; u.rp = 0; u.am = true; u.ax = u.x; u.ay = u.y; setGoalEnt(g, u, t); } } }
        break;
      case 'move':
        if (u.am) { u.sc -= dt; if (u.sc <= 0) { u.sc = 0.5; const t = acquire(g, u, false); if (t) { u.st = 'attack'; u.tg = t.id; u.rp = 0; setGoalEnt(g, u, t); break; } } }
        if (follow(g, u, dt)) { if (u.am && u.pp) u.blk = g.state.time; idle(u); }
        break;
      case 'attack': updAttack(g, u, dt); break;
      case 'gather': updGather(g, u, dt); break;
      case 'return': updReturn(g, u, dt); break;
      case 'build': updBuild(g, u, dt); break;
      case 'farm': updFarm(g, u, dt); break;
      case 'explore': updExplore(g, u, dt); break;
    }
  }

  /* ---------- buildings ---------- */
  function updBuilding(g, b, dt) {
    const def = D.buildings[b.t], st = g.state, p = st.players[b.o];
    if (!b.done) return;
    if (b.q.length) {
      const q = b.q[0]; q.t += dt;
      if (q.t >= q.tt) {
        b.q.shift();
        if (q.u) { p.pop--; spawnUnit(g, b, q.u); p.pop++; }
        else if (q.tech) { p.tech[q.tech] = 1; ev(g, { type: 'researched', o: b.o, tech: q.tech }); }
        else if (q.era) { p.era++; ev(g, { type: 'era', o: b.o, era: p.era }); }
      }
    }
    if (def.attack) {
      b.cd -= dt;
      if (b.cd <= 0) {
        const c = centre(b); let best = null, bd = def.attack.range;
        S.nearUnits(g.rt, c.x, c.y, bd + 1, e => { if (!e.dead && enemies(g, b.o, e.o)) { const d = Math.hypot(e.x - c.x, e.y - c.y); if (d < bd) { bd = d; best = e; } } });
        if (best) { ev(g, { type: 'shot', x: c.x, y: c.y, tx: best.x, ty: best.y, w: 'bow', high: true }); damage(g, best, Math.max(1, def.attack.dmg - unitArmor(g, best)), b.o, null); b.cd = def.attack.cd; }
        else b.cd = 0.4;
      }
    }
    if (def.heal) {
      const c = centre(b);
      S.nearUnits(g.rt, c.x, c.y, T.healRange, e => { if (!e.dead && e.o === b.o && Math.hypot(e.x - c.x, e.y - c.y) <= T.healRange) { const m = D.units[e.t].hp; if (e.hp < m) e.hp = Math.min(m, e.hp + T.healRate * dt); } });
    }
  }

  /* ---------- one tick ---------- */
  S.step = function (g, dt) {
    const st = g.state, rt = g.rt;
    if (st.over) return;
    st.time += dt;
    rt.budget = 10;
    // spatial grid for "who is near me"
    for (let i = 0; i < rt.grid.length; i++) rt.grid[i].length = 0;
    for (const u of rt.units) if (!u.dead) rt.grid[(u.y >> 1) * rt.gw + (u.x >> 1)].push(u);
    for (let i = 0; i < rt.units.length; i++) { const u = rt.units[i]; if (!u.dead) updUnit(g, u, dt); }
    for (let i = 0; i < rt.bldgs.length; i++) { const b = rt.bldgs[i]; if (!b.dead) updBuilding(g, b, dt); }
    // soldiers shuffle apart so they do not stand on one spot
    for (const u of rt.units) {
      if (u.dead || !isSoldier(u) || u.st === 'move') continue;
      const c = rt.grid[(u.y >> 1) * rt.gw + (u.x >> 1)];
      for (let i = 0; i < c.length; i++) {
        const o = c[i]; if (o === u || o.dead || o.o !== u.o) continue;
        let dx = u.x - o.x, dy = u.y - o.y; const d = Math.hypot(dx, dy);
        if (d < 0.55) {
          if (d < 0.01) { dx = Math.cos(u.id); dy = Math.sin(u.id); } else { dx /= d; dy /= d; }
          const nx = u.x + dx * dt * 0.9, ny = u.y + dy * dt * 0.9;
          if (passable(rt, u.o, Math.floor(nx), Math.floor(ny))) { u.x = nx; u.y = ny; }
        }
      }
    }
    if (rt.dirty) purge(rt);
    rt.visT -= dt; if (rt.visT <= 0) { rt.visT = 0.3; S.updateVision(g); }
    rt.secT -= dt;
    if (rt.secT <= 0) {
      rt.secT = 1; S.recount(g);
      if (LE.ai) for (const p of st.players) if (p.isAI && p.alive) LE.ai.think(g, p);
    }
  };
  S.idleWorkers = function (g, owner) { return g.rt.units.filter(u => !u.dead && u.o === owner && u.st === 'idle' && D.units[u.t].cls === 'worker'); };
  S.soldiers = function (g, owner) { return g.rt.units.filter(u => !u.dead && u.o === owner && isSoldier(u)); };
  S.score = function (g, p) {
    const b = g.rt.bldgs.filter(x => x.o === p.id && x.done).length, a = S.soldiers(g, p.id).length;
    return b * 20 + a * 10 + Math.round(p.stats.gathered / 10) + p.stats.razed * 30;
  };
})(globalThis.LE = globalThis.LE || {});
