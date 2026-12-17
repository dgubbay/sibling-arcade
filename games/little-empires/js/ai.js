/* Computer opponents. Each one thinks once a second: grow the economy, build a town,
   train an army, and march on the nearest rival once its first-attack time has passed. */
(function (LE) {
  'use strict';
  const D = LE.data, S = LE.sim;
  const A = (LE.ai = {});

  function own(g, p, type) { return g.rt.bldgs.filter(b => !b.dead && b.o === p.id && (!type || b.t === type)); }
  function findSpot(g, p, type, nearX, nearY, minR, maxR) {
    const d = D.buildings[type];
    for (let r = minR; r <= maxR; r++) {
      const tries = [];
      for (let i = -r; i <= r; i++) { tries.push([i, -r], [i, r], [-r, i], [r, i]); }
      // look at the ring in a shuffled order so towns do not all look the same
      for (let n = tries.length - 1; n > 0; n--) { const j = Math.floor(S.rand(g.state) * (n + 1)); const t = tries[n]; tries[n] = tries[j]; tries[j] = t; }
      for (const [i, j] of tries) {
        const x = Math.floor(nearX + i), y = Math.floor(nearY + j);
        // keep a one-tile lane around every building so nobody gets boxed in
        let ok = true;
        for (let yy = y - 1; yy <= y + d.h && ok; yy++) for (let xx = x - 1; xx <= x + d.w && ok; xx++) {
          if (xx < 1 || yy < 1 || xx >= g.rt.W - 1 || yy >= g.rt.H - 1) { ok = false; break; }
          const idx = yy * g.rt.W + xx; if (g.rt.occ[idx] || g.rt.block[idx]) ok = false;
        }
        if (ok && S.canPlace(g, p.id, type, x, y)) return { x, y };
      }
    }
    return null;
  }
  function build(g, p, type, nearX, nearY, minR, maxR, workers) {
    const def = D.buildings[type];
    if (def.era > p.era || !S.canAfford(p, D.cost(def, p))) return false;
    const spot = findSpot(g, p, type, nearX, nearY, minR, maxR);
    if (!spot) return false;
    // nearest worker who is not already building
    let w = null, bd = 1e9;
    for (const u of workers) { if (u.st === 'build') continue; const dd = Math.hypot(u.x - spot.x, u.y - spot.y); if (dd < bd) { bd = dd; w = u; } }
    if (!w) return false;
    return !!S.placeBuilding(g, p.id, type, spot.x, spot.y, [w.id]).id;
  }

  A.think = function (g, p) {
    const st = g.state, ai = p.ai, diff = D.difficulty[p.diff], nat = D.nations[p.nation];
    const govs = own(g, p, 'gov'); if (!govs.length) return;
    const gov = govs[0], gc = S.centre(gov);
    const units = g.rt.units.filter(u => !u.dead && u.o === p.id);
    const workers = units.filter(u => D.units[u.t].cls === 'worker');
    const army = units.filter(S.isSoldier);
    const blds = own(g, p), has = t => blds.some(b => b.t === t), done = t => blds.some(b => b.t === t && b.done);
    const pending = blds.filter(b => !b.done);
    if (ai.waveAt == null) { ai.waveAt = Math.max(diff.firstAttack, st.peace); ai.waveN = 0; }

    // 1. unfinished buildings always get a builder
    for (const b of pending) if (!workers.some(u => u.st === 'build' && u.tg === b.id)) {
      let w = null, bd = 1e9; for (const u of workers) { if (u.st === 'build') continue; const dd = S.dist(u, b); if (dd < bd) { bd = dd; w = u; } }
      if (w) S.cmdBuild(g, [w.id], b.id);
    }

    // 2. workers
    if (workers.length < diff.workers[p.era] && !gov.q.length && gov.done) S.queue(g, gov.id, { u: 'worker' });

    // 3. buildings, one new one at a time
    if (pending.length < 2) {
      const farms = own(g, p, 'farm').length;
      const foodLeft = S.findNode(g, p.id, S.KINDS.food, gc.x, gc.y, 22);
      const wantFarms = Math.min(8, Math.max(foodLeft ? 0 : 3, Math.floor(workers.length * 0.4) - (foodLeft ? 3 : 0)));
      const tree = S.findNode(g, p.id, ['tree'], gc.x, gc.y, 60);
      const ore = S.findNode(g, p.id, ['iron'], gc.x, gc.y, 60);
      const woodDrops = blds.filter(b => b.t === 'lumber' || b.t === 'gov'), oreDrops = blds.filter(b => b.t === 'mine' || b.t === 'gov');
      const far = (n, drops, lim) => n && drops.every(b => S.dist({ x: n.x, y: n.y }, b) > lim);
      if (p.popCap < D.tuning.popMax && p.popCap - p.pop <= 3 && !pending.some(b => b.t === 'house')) build(g, p, 'house', gc.x, gc.y, 4, 14, workers);
      else if (!has('barracks') && st.time > 40) build(g, p, 'barracks', gc.x, gc.y, 5, 14, workers);
      else if (far(tree, woodDrops, 6)) build(g, p, 'lumber', tree.x, tree.y, 1, 5, workers);
      else if (has('barracks') && far(ore, oreDrops, 5)) build(g, p, 'mine', ore.x, ore.y, 2, 5, workers);
      else if (!has('granary') && st.time > 120) build(g, p, 'granary', gc.x - 4, gc.y - 3, 1, 8, workers);
      else if (farms < wantFarms) { const gr = own(g, p, 'granary')[0] || gov; const c = S.centre(gr); build(g, p, 'farm', c.x, c.y, 2, 9, workers); }
      else if (p.era >= 2 && !has('stable')) build(g, p, 'stable', gc.x, gc.y, 5, 16, workers);
      else if (p.era >= 2 && !has('blacksmith')) build(g, p, 'blacksmith', gc.x, gc.y, 5, 16, workers);
      else if (p.era >= 2 && !has('range') && nat.units.range.length) build(g, p, 'range', gc.x, gc.y, 5, 16, workers);
      else if (p.diff !== 'recruit' && !has('tower') && st.time > 300) build(g, p, 'tower', gc.x, gc.y, 3, 6, workers);
    }

    // 4. next era and upgrades
    if (p.era < D.maxEra && workers.length >= diff.workers[1] - 1 && S.eraReady(g, p).ok) S.queue(g, gov.id, { era: true });
    const smith = blds.find(b => b.t === 'blacksmith' && b.done);
    if (smith && !smith.q.length && p.diff !== 'recruit') { if (!p.tech.weapons1) S.queue(g, smith.id, { tech: 'weapons1' }); else if (!p.tech.armor1) S.queue(g, smith.id, { tech: 'armor1' }); }

    // 5. army: keep a little food back for workers and the next era
    const savingEra = p.era < D.maxEra && has('granary') && has('barracks') && st.time > 360 && army.length >= 4;
    if (army.length < diff.maxArmy && !savingEra) {
      for (const b of blds) {
        if (!b.done || b.q.length || !D.buildings[b.t].trains || b.t === 'gov') continue;
        const list = D.trainList(D.buildings[b.t], p).filter(id => D.units[id].era <= p.era && S.canAfford(p, D.cost(D.units[id], p)));
        if (list.length && p.res.food > 90) S.queue(g, b.id, { u: list[Math.floor(S.rand(st) * list.length)] });
      }
    }

    // 6. put idle workers to work, shared out across what the town needs
    const idle = workers.filter(u => u.st === 'idle');
    if (idle.length || st.time - (ai.rebal || 0) > 25) {
      const cnt = { food: 0, wood: 0, gold: 0, iron: 0, stone: 0 };
      for (const u of workers) if ((u.st === 'gather' || u.st === 'return' || u.st === 'farm') && u.ct) cnt[u.ct]++;
      const want = p.era >= 2 ? { food: 0.4, wood: 0.25, iron: 0.17, gold: 0.13, stone: 0.05 }
        : has('barracks') ? { food: 0.45, wood: 0.33, iron: 0.22, gold: 0, stone: 0 } : { food: 0.55, wood: 0.45, gold: 0, iron: 0, stone: 0 };
      const need = () => D.resources.filter(r => want[r] > 0).sort((a, b) => cnt[a] / want[a] - cnt[b] / want[b]);
      for (const u of idle) { for (const r of need()) if (S.autoAssign(g, u, r)) { cnt[r]++; break; } }
      if (!idle.length) {
        ai.rebal = st.time;
        const order = need(), low = order[0], high = order[order.length - 1];
        if (cnt[high] / want[high] - cnt[low] / want[low] > 4) {
          const u = workers.find(x => x.ct === high && (x.st === 'gather' || x.st === 'farm'));
          if (u) S.autoAssign(g, u, low);
        }
      }
    }

    // 7. defend the town
    if (ai.hurtT != null && st.time - ai.hurtT < 3 && (!ai.wave || ai.wave.s !== 'go')) {
      const ids = army.filter(u => u.st === 'idle').map(u => u.id);
      if (ids.length) S.cmdMove(g, ids, ai.hurtX, ai.hurtY, true);
    }

    // 8. attack waves
    const w = ai.wave;
    if (!w) {
      const size = Math.min(diff.maxArmy, diff.size[0] + Math.floor(S.rand(st) * (diff.size[1] - diff.size[0] + 1)) + ai.waveN * 2);
      if (st.time >= ai.waveAt && army.length >= Math.min(size, diff.size[0] + ai.waveN * 2)) {
        // nearest rival government seat
        let tgt = null, bd = 1e9;
        for (const b of g.rt.bldgs) if (!b.dead && b.t === 'gov' && S.enemies(g, p.id, b.o)) { const dd = Math.hypot(b.x - gc.x, b.y - gc.y); if (dd < bd) { bd = dd; tgt = b; } }
        if (tgt) {
          ai.wave = { s: 'warn', t: st.time + (st.assists.warnings ? 30 : 0), tg: tgt.id, n0: army.length };
          if (st.assists.warnings) g.rt.events.push({ type: 'warning', from: p.id, to: tgt.o, x: gc.x, y: gc.y, eta: 30 });
        }
      }
    } else if (w.s === 'warn') {
      if (st.time >= w.t) {
        const tgt = S.get(g, w.tg);
        if (!tgt) ai.wave = null;
        else { const c = S.centre(tgt); S.cmdMove(g, army.map(u => u.id), c.x, c.y + 2.5, true); w.s = 'go'; w.n0 = army.length; w.t = st.time; }
      }
    } else if (w.s === 'go') {
      const tgt = S.get(g, w.tg);
      const over = !tgt || !S.enemies(g, p.id, tgt.o) || !army.length || army.length <= w.n0 * diff.retreatAt || st.time - w.t > 240;
      if (over) {
        if (army.length) S.cmdMove(g, army.map(u => u.id), gc.x, gc.y + 4, false);
        ai.wave = null; ai.waveN++; ai.waveAt = st.time + diff.interval;
      } else if (Math.floor(st.time) % 8 === 0) {
        // keep stragglers and fresh idle soldiers moving toward the target
        const c = S.centre(tgt), ids = army.filter(u => u.st === 'idle' && S.dist(u, tgt) > 4).map(u => u.id);
        if (ids.length) S.cmdMove(g, ids, c.x, c.y + 2.5, true);
      }
    }
  };
})(globalThis.LE = globalThis.LE || {});
