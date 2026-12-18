/* Slingshot Castle: pull back the sling, let go, and knock the castle's flag down below the gold line.
   Each castle is taller than the last. Physics by Matter.js (MIT licence, bundled as matter.min.js). */
(function () {
  'use strict';
  let K = null;
  const WW = 1600, WH = 900, GROUND = 800, SX = 270, SY = 590, BALL = 26, MAXPULL = 180, POWER = 0.105;
  function start(root, ctx) {
    const M = window.Matter, { Engine, Bodies, Body, Composite, Sleeping } = M;
    K = ArcadeKit.mount(root, ctx, { id: 'slingshot-castle', title: 'Slingshot Castle', accent: '#f2b84b', scoreLabel: 'Score',
      howTo: ['Drag back from the sling, then let go.', 'Knock the red flag down below the gold line.', 'You get four shots at each castle.'], overTitle: 'Out of shots' });
    let engine, blocks, ball, shots, level, h0, aim, flying, flyT, acc, wonT, lostT, banner, sc, ox, oy, puffs;

    K.resized = () => { sc = Math.min(K.w / WW, K.h / WH); ox = (K.w - WW * sc) / 2; oy = K.h - WH * sc; };
    K.resized();
    const toWorld = (x, y) => [(x - ox) / sc, (y - oy) / sc];

    function build(n) {
      engine = Engine.create({ enableSleeping: true, positionIterations: 12, velocityIterations: 10 }); engine.gravity.y = 1;
      const world = engine.world; blocks = [];
      Composite.add(world, Bodies.rectangle(WW / 2, GROUND + 60, WW * 3, 120, { isStatic: true, friction: 0.9 }));
      const bays = Math.min(1 + Math.floor(n / 2), 4), floors = Math.min(2 + Math.floor((n - 1) / 3), 4), bw = 130, ph = 92, pw = 40, th = 24, x0 = 1170 - bays * bw / 2;
      const add = (x, y, w, h, kind) => { const b = Bodies.rectangle(x, y, w, h, { density: kind === 'plank' ? 0.0014 : 0.0022, friction: 0.85, restitution: 0.02 }); b.kind = kind; b.bw = w; b.bh = h; blocks.push(b); Composite.add(world, b); };
      for (let f = 0; f < floors; f++) {
        const base = GROUND - f * (ph + th);
        for (let i = 0; i <= bays; i++) add(x0 + i * bw, base - ph / 2, pw, ph, 'pillar');
        add(x0 + bays * bw / 2, base - ph - th / 2, bays * bw + pw, th, 'plank');   // one long plank per floor: separate planks would overlap on the pillars
      }
      const top = GROUND - floors * (ph + th);
      for (let i = 0; i <= bays; i++) add(x0 + i * bw, top - 17, 34, 34, 'cap');
      add(x0 + (Math.floor((bays - 1) / 2) + 0.5) * bw, top - 19, 46, 38, 'flag');   // on a flat plank, between two battlements
      h0 = height(); shots = 4; ball = null; flying = false; aim = null; acc = 0; wonT = 0; lostT = 0; puffs = [];
      for (let i = 0; i < 150; i++) Engine.update(engine, 1000 / 60);   // let the castle settle before the first shot
      h0 = height(); loadBall();
    }
    function height() { const f = blocks[blocks.length - 1]; return Math.max(0, GROUND - f.bounds.min.y); }   // how high the flag still flies
    function loadBall() { if (ball) Composite.remove(engine.world, ball); ball = null; flying = false; }
    K.reset = function () { level = 1; banner = { t: 2, text: 'Castle 1' }; build(1); };
    K.reset();

    K.down = (x, y) => { const p = toWorld(x, y); if (!flying && shots > 0 && !wonT && Math.hypot(p[0] - SX, p[1] - SY) < 150) aim = { x: SX, y: SY }; if (aim) K.move(x, y); };
    K.move = (x, y) => { if (!aim) return; const p = toWorld(x, y); let dx = p[0] - SX, dy = p[1] - SY; const d = Math.hypot(dx, dy); if (d > MAXPULL) { dx *= MAXPULL / d; dy *= MAXPULL / d; } aim.x = SX + dx; aim.y = Math.min(GROUND - BALL, SY + dy); };
    K.up = () => { if (!aim) return; const dx = SX - aim.x, dy = SY - aim.y; const a = aim; aim = null; if (Math.hypot(dx, dy) > 24) launch(dx, dy, a); };
    function launch(dx, dy, from) {
      ball = Bodies.circle(from ? from.x : SX, from ? from.y : SY, BALL, { density: 0.0045, restitution: 0.25, friction: 0.5, frictionAir: 0.002 });
      Composite.add(engine.world, ball); Body.setVelocity(ball, { x: dx * POWER, y: dy * POWER });
      flying = true; flyT = 0; shots--; K.beep(300, 900, 0.18, 'triangle', 0.12);
    }
    K.update = function (dt) {
      acc += dt; let n = 0;
      while (acc >= 1 / 60 && n++ < 3) {
        acc -= 1 / 60; Engine.update(engine, 1000 / 60);
        for (const pr of engine.pairs.list) if (pr.isActive && pr.collision.depth > 2.5 && (pr.bodyA === ball || pr.bodyB === ball) && puffs.length < 20 && ball.speed > 4) { puffs.push({ x: ball.position.x, y: ball.position.y, t: 0 }); K.sfx.thud(); }
      }
      for (const p of puffs) p.t += dt; puffs = puffs.filter(p => p.t < 0.5);
      if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
      const ratio = height() / h0;
      if (flying) {
        flyT += dt; const p = ball.position;
        if (flyT > 6 || p.x > WW + 300 || p.x < -300 || (flyT > 1.2 && ball.speed < 0.35)) { loadBall(); }
      }
      if (!wonT && ratio <= 0.45) { wonT = 0.0001; }
      if (wonT) {
        wonT += dt;
        if (wonT > 1.4) { K.score(K.points + 100 + shots * 50); K.sfx.good(); level++; banner = { t: 2, text: 'Castle ' + level }; build(level); }
      } else if (shots === 0 && !flying) {
        lostT += dt; const still = blocks.every(b => b.isSleeping || b.speed < 0.15);
        if (lostT > 4 || (lostT > 1 && still)) K.end(level > 1 ? 'You knocked down ' + (level - 1) + (level === 2 ? ' castle.' : ' castles.') : 'Aim a little higher and pull all the way back.');
      }
    };

    K.draw = function (c, w, h) {
      let g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#101a3a'); g.addColorStop(0.6, '#4a3f72'); g.addColorStop(1, '#e79a5b'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.save(); c.translate(ox, oy); c.scale(sc, sc);
      c.fillStyle = '#ffe9b8'; c.beginPath(); c.arc(1320, 250, 70, 0, 7); c.fill();
      c.fillStyle = '#2b2a55'; c.beginPath(); c.moveTo(-2000, GROUND); for (let i = -4; i <= 12; i++) c.quadraticCurveTo(i * 300 + 150, GROUND - 240 - (i % 3) * 60, i * 300 + 300, GROUND); c.lineTo(4000, GROUND); c.fill();
      c.fillStyle = '#2f6b3f'; c.fillRect(-3000, GROUND, 8000, 400); c.fillStyle = '#4f9a55'; c.fillRect(-3000, GROUND, 8000, 12);
      // the castle
      for (const b of blocks) {
        c.save(); c.translate(b.position.x, b.position.y); c.rotate(b.angle);
        const bw = b.bw, bh = b.bh;
        if (b.kind === 'flag') { c.fillStyle = '#e3d1a8'; c.strokeStyle = '#a8946a'; c.lineWidth = 2.5; c.beginPath(); c.roundRect(-bw / 2, -bh / 2, bw, bh, 4); c.fill(); c.stroke(); c.fillStyle = '#6b4a2c'; c.fillRect(-3, -bh / 2 - 46, 6, 46); c.fillStyle = '#ef5350'; c.beginPath(); c.moveTo(3, -bh / 2 - 46); c.lineTo(38, -bh / 2 - 34); c.lineTo(3, -bh / 2 - 22); c.fill(); }
        else {
          c.fillStyle = b.kind === 'plank' ? '#b98a55' : '#e3d1a8'; c.strokeStyle = b.kind === 'plank' ? '#7a5530' : '#a8946a'; c.lineWidth = 2.5;
          c.beginPath(); c.roundRect(-bw / 2, -bh / 2, bw, bh, 4); c.fill(); c.stroke();
          c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, 4);
          if (b.kind === 'pillar') { c.strokeStyle = 'rgba(120,100,60,.5)'; c.lineWidth = 1.5; for (let yy = -bh / 2 + 27; yy < bh / 2 - 6; yy += 27) { c.beginPath(); c.moveTo(-bw / 2, yy); c.lineTo(bw / 2, yy); c.stroke(); } }
        }
        c.restore();
      }
      // the sling
      c.strokeStyle = '#6b4a2c'; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(SX, GROUND); c.lineTo(SX, SY + 60); c.moveTo(SX, SY + 60); c.lineTo(SX - 34, SY - 18); c.moveTo(SX, SY + 60); c.lineTo(SX + 34, SY - 18); c.stroke();
      const bx = aim ? aim.x : flying ? null : SX, by = aim ? aim.y : SY;
      if (bx != null && shots > 0) {
        c.strokeStyle = '#3b2a1a'; c.lineWidth = 7; c.beginPath(); c.moveTo(SX - 34, SY - 18); c.lineTo(bx, by); c.lineTo(SX + 34, SY - 18); c.stroke();
        if (aim) { // dotted path of the shot
          let x = aim.x, y = aim.y, vx = (SX - aim.x) * POWER, vy = (SY - aim.y) * POWER; c.fillStyle = 'rgba(255,255,255,.85)';
          for (let i = 0; i < 70 && y < GROUND; i++) { vy += 0.2778; vx *= 0.998; vy *= 0.998; x += vx; y += vy; if (i % 5 === 4) { c.beginPath(); c.arc(x, y, 5 - i * 0.04, 0, 7); c.fill(); } }
        }
        c.save(); c.translate(bx, by); c.scale(1 / sc, 1 / sc); K.drawFace(c, 0, 0, BALL * sc, '#fff'); c.restore();
      }
      if (flying && ball) { c.save(); c.translate(ball.position.x, ball.position.y); c.rotate(ball.angle); c.scale(1 / sc, 1 / sc); K.drawFace(c, 0, 0, BALL * sc, '#fff'); c.restore(); }
      for (const p of puffs) { c.globalAlpha = 1 - p.t * 2; c.fillStyle = '#efe3c2'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(p.x + Math.cos(i) * (16 + p.t * 90), p.y + Math.sin(i) * (10 + p.t * 60), 13, 0, 7); c.fill(); } c.globalAlpha = 1; }
      // how high the flag still flies, and the line to bring it under
      const hNow = height(), x = 1500, top = GROUND - h0;
      c.fillStyle = 'rgba(7,9,16,.55)'; c.beginPath(); c.roundRect(x - 13, top - 8, 26, h0 + 16, 13); c.fill();
      c.fillStyle = hNow / h0 <= 0.45 ? '#3ddba3' : '#ef5350'; c.beginPath(); c.roundRect(x - 7, GROUND - hNow, 14, hNow, 7); c.fill();
      c.strokeStyle = '#f2b84b'; c.lineWidth = 5; c.setLineDash([14, 10]); c.beginPath(); c.moveTo(880, GROUND - h0 * 0.45); c.lineTo(x + 26, GROUND - h0 * 0.45); c.stroke(); c.setLineDash([]);
      for (let i = 0; i < 4; i++) { c.globalAlpha = i < shots ? 1 : 0.2; c.fillStyle = '#fff3d6'; c.beginPath(); c.arc(70 + i * 46, GROUND + 50, 16, 0, 7); c.fill(); } c.globalAlpha = 1;
      c.restore();
      if (banner || wonT) { c.fillStyle = '#fff3d6'; c.textAlign = 'center'; c.font = '700 ' + Math.round(Math.max(28, 64 * sc)) + 'px "Chakra Petch", sans-serif'; c.shadowColor = 'rgba(0,0,0,.7)'; c.shadowBlur = 12; c.fillText(wonT ? 'Castle down!' : banner.text, w / 2, h * 0.24); c.shadowBlur = 0; }
    };
    window.ArcadeGames['slingshot-castle'].debug = () => ({ K, launch, flag: () => blocks[blocks.length - 1], ball: () => ball, build: n => { level = n; build(n); }, state: () => ({ flying, shots, level, ratio: height() / h0, wonT }) });
  }
  window.ArcadeGames['slingshot-castle'] = { start, stop() { if (K) K.destroy(); K = null; } };
})();
