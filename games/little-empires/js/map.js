/* Map generation and pathfinding. The Plains of Thessaly: open grassland, one river with three fords.
   Terrain is rebuilt from the seed, so a saved game only stores the seed. */
(function (LE) {
  'use strict';
  const M = (LE.map = {});
  M.GRASS = 0; M.WATER = 1; M.FORD = 2; M.SAND = 3;

  M.rng = function (seed) {
    let a = seed | 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  M.riverX = function (y) { return 47.5 + 3.5 * Math.cos((y + 0.5 - 48) * 2 * Math.PI / 52); };

  M.generate = function (seed) {
    const W = 96, H = 96, rnd = M.rng(seed);
    const terrain = new Uint8Array(W * H);
    const taken = new Uint8Array(W * H);
    const fords = [[15, 18], [46, 49], [77, 80]];
    for (let y = 0; y < H; y++) {
      const xc = M.riverX(y);
      const isFord = fords.some(f => y >= f[0] && y <= f[1]);
      for (let x = 0; x < W; x++) {
        const d = Math.abs(x + 0.5 - xc);
        if (d < 2.3) terrain[y * W + x] = isFord ? M.FORD : M.WATER;
        else if (d < 3.5) terrain[y * W + x] = M.SAND;
      }
    }
    // Start positions: gov seat centre for players 0..3 (south-west, north-east, north-west, south-east).
    const cs = [[17.5, 73.5], [78.5, 22.5], [17.5, 22.5], [78.5, 73.5]];
    const starts = cs.map(c => ({ x: Math.floor(c[0] - 1.5), y: Math.floor(c[1] - 1.5), cx: c[0], cy: c[1] }));
    const nodes = [];
    function free(x, y, w, h) {
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const xx = x + i, yy = y + j;
        if (xx < 1 || yy < 1 || xx >= W - 1 || yy >= H - 1) return false;
        if (terrain[yy * W + xx] !== M.GRASS || taken[yy * W + xx]) return false;
      }
      return true;
    }
    function put(t, x, y) {
      const s = (t === 'gold' || t === 'iron' || t === 'stone') ? 2 : 1;
      if (!free(x, y, s, s)) return false;
      for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) taken[(y + j) * W + x + i] = 1;
      nodes.push({ t, x, y });
      return true;
    }
    function blob(t, cx, cy, r, density) {
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r && (d < r - 1 || rnd() < density)) put(t, x, y);
      }
    }
    // Keep the town centre clear.
    for (const s of starts) for (let j = -2; j < 5; j++) for (let i = -2; i < 5; i++) taken[(s.y + j) * W + s.x + i] = 2;

    // The same layout around every start, flipped so each one faces the middle of the map.
    const tpl = [
      ['berry', -5, -3], ['berry', -6, -3], ['berry', -5, -4], ['berry', -6, -4], ['berry', -7, -3], ['berry', -6, -5],
      ['deer', 6, -8], ['deer', 7, -8], ['deer', 6, -9], ['deer', -8, 7], ['deer', -9, 7], ['deer', -8, 8],
      ['gold', 8, 3], ['gold', -4, 13], ['iron', 3, 8], ['iron', 14, -4], ['stone', -10, 2]
    ];
    const forests = [[-10, -10, 4.6], [12, -11, 4.2], [-11, 12, 3.4]];
    starts.forEach(s => {
      const sx = s.cx < W / 2 ? 1 : -1, sy = s.cy < H / 2 ? 1 : -1;
      for (const [t, u, v] of tpl) {
        const big = t === 'gold' || t === 'iron' || t === 'stone';
        let x = Math.floor(s.cx + u * sx), y = Math.floor(s.cy + v * sy);
        if (big) { if (sx < 0) x -= 1; if (sy < 0) y -= 1; }
        put(t, x, y);
      }
      for (const [u, v, r] of forests) blob('tree', s.cx + u * sx, s.cy + v * sy, r, 0.55);
    });
    // Two contested gold mines by the middle ford.
    put('gold', 41, 47); put('gold', 56, 47);
    // Groves and wild herds, mirrored four ways so every start is fair.
    function mirror4(fn) {
      const x = 4 + rnd() * 38, y = 4 + rnd() * 42, r = 1.4 + rnd() * 1.6;
      fn(x, y, r); fn(W - x, y, r); fn(x, H - y, r); fn(W - x, H - y, r);
    }
    function farFromStarts(x, y, d) { return cs.every(c => Math.hypot(c[0] - x, c[1] - y) > d); }
    for (let i = 0; i < 14; i++) mirror4((x, y, r) => { if (farFromStarts(x, y, 11)) blob('tree', x, y, r, 0.6); });
    for (let i = 0; i < 3; i++) mirror4((x, y) => {
      if (!farFromStarts(x, y, 14)) return;
      const fx = Math.floor(x), fy = Math.floor(y);
      put('deer', fx, fy); put('deer', fx + 1, fy); put('deer', fx, fy + 1);
    });
    for (let i = 0; i < 2; i++) mirror4((x, y) => { if (farFromStarts(x, y, 16)) put(i ? 'iron' : 'stone', Math.floor(x), Math.floor(y)); });
    for (let i = 0; i < 26; i++) mirror4((x, y) => { if (farFromStarts(x, y, 8)) put('tree', Math.floor(x), Math.floor(y)); });
    return { W, H, terrain, nodes, starts, seed };
  };

  /* ---------- A* pathfinding on the tile grid ----------
     block[i]: 0 = free, 255 = blocked for everyone, n = a wall only player n-1 may pass. */
  let gS, fS, came, stamp, gen = 0, heap, hpos;
  function ensure(n) {
    if (gS && gS.length === n) return;
    gS = new Float32Array(n); fS = new Float32Array(n); came = new Int32Array(n);
    stamp = new Uint32Array(n); heap = new Int32Array(n); hpos = 0;
  }
  function hPush(i) {
    let p = hpos++; heap[p] = i;
    while (p > 0) { const q = (p - 1) >> 1; if (fS[heap[q]] <= fS[heap[p]]) break; const t = heap[q]; heap[q] = heap[p]; heap[p] = t; p = q; }
  }
  function hPop() {
    const top = heap[0]; const last = heap[--hpos];
    if (hpos > 0) {
      heap[0] = last; let p = 0;
      for (;;) {
        let l = 2 * p + 1, r = l + 1, m = p;
        if (l < hpos && fS[heap[l]] < fS[heap[m]]) m = l;
        if (r < hpos && fS[heap[r]] < fS[heap[m]]) m = r;
        if (m === p) break;
        const t = heap[m]; heap[m] = heap[p]; heap[p] = t; p = m;
      }
    }
    return top;
  }
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];

  /* goal: {x0,y0,x1,y1, adj}. adj=true means "stand next to this rectangle" (for buildings, trees, mines).
     Returns {path:[tile indices], partial:bool}; partial means the goal could not be reached and the
     path leads to the closest point instead. */
  M.findPath = function (rt, owner, sx, sy, goal, maxNodes) {
    const W = rt.W, H = rt.H, block = rt.block, pass = owner + 1;
    ensure(W * H);
    gen++; hpos = 0;
    const start = sy * W + sx;
    const gx0 = goal.x0, gy0 = goal.y0, gx1 = goal.x1, gy1 = goal.y1, slack = goal.adj ? 1 : 0;
    function hOf(x, y) {
      let dx = Math.max(gx0 - x, 0, x - gx1) - slack, dy = Math.max(gy0 - y, 0, y - gy1) - slack;
      if (dx < 0) dx = 0; if (dy < 0) dy = 0;
      return dx > dy ? dx + dy * 0.4142 : dy + dx * 0.4142;
    }
    gS[start] = 0; fS[start] = hOf(sx, sy); came[start] = -1; stamp[start] = gen;
    hPush(start);
    let best = start, bestH = fS[start], found = -1, n = 0;
    const limit = maxNodes || 7000;
    const closedGen = gen + 0.5; // unused marker, kept simple: we allow re-expansion guarded by gS
    void closedGen;
    while (hpos > 0 && n++ < limit) {
      const cur = hPop();
      const cx = cur % W, cy = (cur - cx) / W;
      const h = fS[cur] - gS[cur];
      if (h < bestH) { bestH = h; best = cur; }
      if (h <= 0.0001) {
        const inRect = cx >= gx0 && cx <= gx1 && cy >= gy0 && cy <= gy1;
        if (!goal.adj || !inRect || goal.inside) { found = cur; break; }
      }
      for (let d = 0; d < 8; d++) {
        const nx = cx + DX[d], ny = cy + DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = ny * W + nx;
        const b = block[ni];
        if (b !== 0 && b !== pass) continue;
        if (d >= 4) {
          const b1 = block[cy * W + nx], b2 = block[ny * W + cx];
          if ((b1 !== 0 && b1 !== pass) || (b2 !== 0 && b2 !== pass)) continue;
        }
        const ng = gS[cur] + (d >= 4 ? 1.4142 : 1);
        if (stamp[ni] === gen && ng >= gS[ni]) continue;
        stamp[ni] = gen; gS[ni] = ng; fS[ni] = ng + hOf(nx, ny); came[ni] = cur;
        hPush(ni);
      }
    }
    const end = found >= 0 ? found : best;
    const path = [];
    for (let c = end; c !== start && c !== -1; c = came[c]) path.push(c);
    path.reverse();
    return { path, partial: found < 0 };
  };
})(globalThis.LE = globalThis.LE || {});
