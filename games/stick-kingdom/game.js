/* Stick Kingdom: two castles, one field. Spend gold to send stick-figure soldiers across; they march and
   fight by themselves. Knock down the red castle to win the kingdom. Nobody gets hurt: a soldier who is
   bonked sees stars, falls over and fades away. */
(function () {
  'use strict';
  let K = null;
  const WW = 1800, GY = 560, HOME = 110, AWAY = WW - 110;
  const TYPES = {
    bonker: { name: 'Bonker', cost: 40, hp: 60, dmg: 12, range: 36, speed: 84, cd: 0.8 },
    slinger: { name: 'Slinger', cost: 60, hp: 36, dmg: 9, range: 240, speed: 72, cd: 1.15 },
    shield: { name: 'Shield', cost: 90, hp: 180, dmg: 9, range: 36, speed: 56, cd: 1.0 }
  };
  function start(root, ctx) {
    K = ArcadeKit.mount(root, ctx, { id: 'stick-kingdom', title: 'Stick Kingdom', accent: '#ff6b5e', scoreLabel: 'Kingdoms',
      howTo: ['Tap a soldier button to send one out.', 'Miners bring gold faster.', 'Knock down the red castle before yours falls.'], overTitle: 'Your castle fell' });
    let gold, miners, units, shots, pops, hp, level, foeGold, foeThink, banner, won, sc, oy, uiT;
    K.bar.innerHTML = Object.keys(TYPES).map(k => '<button class="ak-btn small" data-buy="' + k + '">' + TYPES[k].name + ' <b>' + TYPES[k].cost + '</b></button>').join('') +
      '<button class="ak-btn small quiet" data-buy="miner">Miner <b class="mc">50</b></button><span class="ak-pill">Gold <b class="gold">0</b></span>';
    K.bar.addEventListener('click', e => { const b = e.target.closest('[data-buy]'); if (b && K.playing) buy(b.dataset.buy); });

    K.resized = () => { sc = K.w / WW; oy = K.h * 0.7 - GY * sc; };
    K.resized();
    function field(n) { level = n; gold = 70; miners = 0; units = []; shots = []; pops = []; hp = [500, 380 + n * 140]; foeGold = 30; foeThink = 2.5; won = 0; banner = { t: 2.2, text: 'Kingdom ' + n }; }
    K.reset = function () { field(1); };
    K.reset();
    const minerCost = () => 50 + miners * 30;
    function spawn(type, side) { const d = TYPES[type]; units.push({ type, side, x: side ? AWAY - 50 : HOME + 50, hp: d.hp, cd: 0, walk: Math.random() * 6, swing: 0, lane: Math.random() * 26 - 13 }); }
    function buy(what) {
      if (what === 'miner') { if (miners >= 6 || gold < minerCost()) return K.beep(200, 150, 0.1, 'square', 0.05); gold -= minerCost(); miners++; K.sfx.good(); return; }
      const d = TYPES[what]; if (gold < d.cost) return K.beep(200, 150, 0.1, 'square', 0.05);
      gold -= d.cost; spawn(what, 0); K.beep(440, 660, 0.09, 'triangle', 0.08);
    }
    function pop(x, y, text, col) { pops.push({ x, y, text, col, t: 0 }); }
    function hurt(target, dmg, side) {
      if (target.castle != null) { hp[target.castle] = Math.max(0, hp[target.castle] - dmg); pop(target.castle ? AWAY : HOME, GY - 150, 'BONK', '#fff3d6'); K.sfx.thud(); return; }
      target.hp -= dmg; if (target.hp <= 0 && !target.out) { target.out = 0.0001; pop(target.x, GY - 70, 'BONK!', side ? '#ff9a8f' : '#9fd0ff'); K.beep(300, 140, 0.12, 'square', 0.06); }
    }
    K.update = function (dt) {
      if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
      if (won) { won += dt; if (won > 2) { K.score(level); K.sfx.good(); field(level + 1); } return; }
      gold += (7 + miners * 3.5) * dt;
      // the red side saves up and sends soldiers too, a little richer each kingdom
      foeGold += (5 + level * 1.6) * dt; foeThink -= dt;
      if (foeThink <= 0) { foeThink = K.rnd(1.2, 2.6); const pick = ['bonker', 'bonker', 'slinger', 'shield'][Math.floor(Math.random() * (level > 1 ? 4 : 3))]; if (foeGold >= TYPES[pick].cost) { foeGold -= TYPES[pick].cost; spawn(pick, 1); } }
      for (const u of units) {
        if (u.out) { u.out += dt; continue; }
        const d = TYPES[u.type], dir = u.side ? -1 : 1; u.cd -= dt; u.swing = Math.max(0, u.swing - dt * 4);
        let target = null, best = 1e9, blocked = false;
        for (const o of units) {
          if (o === u || o.out) continue;
          const ahead = (o.x - u.x) * dir;
          if (o.side !== u.side) { if (ahead > -20 && ahead < best) { best = ahead; target = o; } }
          else if (ahead > 0 && ahead < 26 && Math.abs(o.lane - u.lane) < 12) blocked = true;
        }
        const castleX = u.side ? HOME + 40 : AWAY - 40, toCastle = (castleX - u.x) * dir;
        if (!target || best > d.range) { if (toCastle <= d.range) { target = { castle: u.side ? 0 : 1 }; best = toCastle; } else target = null; }
        if (target) {
          if (u.cd <= 0) { u.cd = d.cd; u.swing = 1;
            if (d.range > 100) shots.push({ x: u.x, y: GY - 46, tx: target.castle != null ? castleX : target.x, t: 0, dmg: d.dmg, target, side: u.side });
            else hurt(target, d.dmg, u.side); }
        } else if (!blocked) { u.x += d.speed * dir * dt; u.walk += dt * 9; }
      }
      for (const s of shots) { s.t += dt * 2.4; if (s.t >= 1 && !s.hit) { s.hit = true; if (s.target.castle != null || !s.target.out) hurt(s.target, s.dmg, s.side); } }
      shots = shots.filter(s => !s.hit); units = units.filter(u => !u.out || u.out < 1.3);
      for (const p of pops) p.t += dt; pops = pops.filter(p => p.t < 0.8);
      if (hp[1] <= 0) { won = 0.0001; K.sfx.win(); banner = { t: 2, text: 'Kingdom ' + level + ' is yours!' }; for (const u of units) if (u.side && !u.out) u.out = 0.0001; }
      else if (hp[0] <= 0) K.end(level > 1 ? 'You won ' + (level - 1) + (level === 2 ? ' kingdom.' : ' kingdoms.') : 'Try a Miner first, then a Shield in front of your Slingers.');
      uiT = (uiT || 0) - dt;
      if (uiT <= 0) { uiT = 0.15; K.bar.querySelector('.gold').textContent = Math.floor(gold); K.bar.querySelector('.mc').textContent = miners >= 6 ? 'max' : minerCost();
        K.bar.querySelectorAll('[data-buy]').forEach(b => { const k = b.dataset.buy; b.disabled = k === 'miner' ? miners >= 6 || gold < minerCost() : gold < TYPES[k].cost; }); }
    };

    function stick(c, u, t) {
      const d = TYPES[u.type], col = u.side ? '#ff6b5e' : '#4aa8ff', dir = u.side ? -1 : 1, y = GY + u.lane;
      c.save(); c.translate(u.x, y);
      if (u.out) { c.globalAlpha = Math.max(0, 1 - u.out / 1.3); c.rotate(Math.min(1, u.out * 4) * 1.45 * -dir); }
      c.scale(dir, 1);
      const big = u.type === 'shield' ? 1.18 : 1, sw = Math.sin(u.walk) * 9, arm = u.swing;
      c.scale(big, big); c.strokeStyle = '#141a2a'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -26); c.lineTo(-sw, 0); c.moveTo(0, -26); c.lineTo(sw, 0); c.moveTo(0, -26); c.lineTo(0, -52); c.stroke();
      c.beginPath(); c.moveTo(0, -46); c.lineTo(15 + arm * 6, -44 - arm * 14); c.stroke();
      if (u.type === 'bonker') { c.strokeStyle = '#8a5a2e'; c.lineWidth = 7; c.beginPath(); c.moveTo(15 + arm * 6, -44 - arm * 14); c.lineTo(24 + arm * 14, -70 + arm * 34); c.stroke(); }
      if (u.type === 'slinger') { c.strokeStyle = '#8a5a2e'; c.lineWidth = 2.5; c.beginPath(); c.arc(15, -52, 9, 0, 7); c.stroke(); }
      if (u.type === 'shield') { c.fillStyle = col; c.strokeStyle = '#141a2a'; c.lineWidth = 3; c.beginPath(); c.roundRect(8, -56, 16, 38, 6); c.fill(); c.stroke(); }
      c.fillStyle = '#f3d9b8'; c.strokeStyle = '#141a2a'; c.lineWidth = 4; c.beginPath(); c.arc(0, -62, 10, 0, 7); c.fill(); c.stroke();
      c.fillStyle = col; c.fillRect(-10, -68, 20, 5);
      if (u.out) { c.fillStyle = '#ffd23f'; for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; c.beginPath(); c.arc(Math.cos(a) * 16, -80 + Math.sin(a) * 5, 3.5, 0, 7); c.fill(); } }
      c.restore();
      if (!u.out && u.hp < d.hp) { c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(u.x - 16, y - 86 * big, 32, 5); c.fillStyle = col; c.fillRect(u.x - 16, y - 86 * big, 32 * u.hp / d.hp, 5); }
    }
    function castle(c, x, side) {
      const col = side ? '#ff6b5e' : '#4aa8ff', max = side ? 380 + level * 140 : 500, f = hp[side] / max;
      c.save(); c.translate(x, GY + 16); if (f <= 0) c.rotate(side ? 0.12 : -0.12);
      c.fillStyle = '#b9b2a3'; c.strokeStyle = '#7d766a'; c.lineWidth = 4; c.beginPath(); c.rect(-62, -190, 124, 190); c.fill(); c.stroke();
      for (let i = 0; i < 4; i++) { c.beginPath(); c.rect(-70 + i * 37, -216, 28, 30); c.fill(); c.stroke(); }
      c.fillStyle = '#4a4338'; c.beginPath(); c.roundRect(-20, -70, 40, 70, [20, 20, 0, 0]); c.fill();
      c.strokeStyle = '#5b4128'; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -216); c.lineTo(0, -292); c.stroke();
      c.fillStyle = col; c.beginPath(); c.moveTo(0, -292); c.lineTo(side ? -48 : 48, -276); c.lineTo(0, -260); c.fill();
      c.restore();
      if (!side) { c.save(); c.translate(x, GY - 130); c.scale(1 / sc, 1 / sc); K.drawFace(c, 0, 0, 34 * sc, '#ffd23f'); c.restore(); c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(x - 22, GY - 164); c.lineTo(x - 22, GY - 186); c.lineTo(x - 11, GY - 174); c.lineTo(x, GY - 190); c.lineTo(x + 11, GY - 174); c.lineTo(x + 22, GY - 186); c.lineTo(x + 22, GY - 164); c.fill(); }
      else { c.fillStyle = '#141a2a'; c.beginPath(); c.arc(x - 14, GY - 130, 5, 0, 7); c.arc(x + 14, GY - 130, 5, 0, 7); c.fill(); c.strokeStyle = '#141a2a'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 24, GY - 144); c.lineTo(x - 6, GY - 138); c.moveTo(x + 24, GY - 144); c.lineTo(x + 6, GY - 138); c.stroke(); }
      c.fillStyle = 'rgba(7,9,16,.6)'; c.beginPath(); c.roundRect(x - 80, GY - 330, 160, 18, 9); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x - 76, GY - 326, 152 * Math.max(0, f), 10, 5); c.fill();
    }
    K.draw = function (c, w, h) {
      const t = performance.now() / 1000;
      let g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#16203f'); g.addColorStop(0.55, '#7a4a6b'); g.addColorStop(1, '#f0a35e'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.save(); c.translate(0, oy); c.scale(sc, sc);
      c.fillStyle = '#3a2f5a'; c.beginPath(); c.moveTo(0, GY); for (let i = 0; i < 7; i++) c.quadraticCurveTo(i * 300 + 150, GY - 190 - (i % 2) * 70, i * 300 + 300, GY); c.fill();
      c.fillStyle = '#3f7a45'; c.fillRect(0, GY - 24, WW, 2000); c.fillStyle = '#5aa35c'; c.fillRect(0, GY - 24, WW, 10);
      c.fillStyle = 'rgba(255,255,255,.08)'; for (let i = 0; i < 30; i++) c.fillRect((i * 173) % WW, GY + ((i * 37) % 90), 26, 4);
      castle(c, HOME, 0); castle(c, AWAY, 1);
      for (let i = 0; i < miners; i++) { const x = HOME + 86 + i * 26, sw = Math.sin(t * 8 + i); c.strokeStyle = '#141a2a'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, GY - 40); c.lineTo(x, GY - 14); c.moveTo(x, GY - 32); c.lineTo(x + 12, GY - 30 + sw * 8); c.stroke(); c.fillStyle = '#f3d9b8'; c.beginPath(); c.arc(x, GY - 47, 7, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(x + 14, GY - 12, 5, 0, 7); c.fill(); }
      for (const u of units.slice().sort((a, b) => a.lane - b.lane)) stick(c, u, t);
      for (const s of shots) { const x = s.x + (s.tx - s.x) * s.t, y = s.y - Math.sin(s.t * Math.PI) * 70; c.fillStyle = '#d9d2c0'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
      c.textAlign = 'center'; c.font = '700 26px "Chakra Petch", sans-serif';
      for (const p of pops) { c.globalAlpha = 1 - p.t / 0.8; c.fillStyle = p.col; c.fillText(p.text, p.x, p.y - p.t * 60); } c.globalAlpha = 1;
      c.restore();
      if (banner) { c.fillStyle = '#fff3d6'; c.textAlign = 'center'; c.font = '700 ' + Math.round(Math.max(26, 60 * sc)) + 'px "Chakra Petch", sans-serif'; c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 12; c.fillText(banner.text, w / 2, Math.max(110, h * 0.22)); c.shadowBlur = 0; }
    };
    window.ArcadeGames['stick-kingdom'].debug = () => ({ K, buy, state: () => ({ gold, miners, hp, level, units: units.length }) });
  }
  window.ArcadeGames['stick-kingdom'] = { start, stop() { if (K) K.destroy(); K = null; } };
})();
