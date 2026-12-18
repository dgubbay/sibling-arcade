/* Flap Flap!: a paper bird flies through the night. Each tap is one flap of its wings.
   Slip through the gaps between the crystal towers; every gap is a point. */
(function () {
  'use strict';
  let K = null;
  function start(root, ctx) {
    K = ArcadeKit.mount(root, ctx, { id: 'flap-flap', title: 'Flap Flap!', accent: '#3ddba3', scoreLabel: 'Gaps',
      howTo: ['Tap anywhere to flap your wings.', 'Fly through the gaps between the towers.', 'Do not touch a tower or the ground.'], overTitle: 'Bonk!' });
    let y, vy, towers, speed, passed, wing, tilt, started, u;
    const stars = []; for (let i = 0; i < 60; i++) stars.push([Math.random(), Math.random() * 0.8, Math.random()]);
    const R = () => u * 30, BX = () => K.w * 0.28;

    K.resized = () => { u = K.h / 820; };
    K.resized();
    K.reset = function () { y = K.h * 0.45; vy = 0; towers = []; speed = 250 * u; passed = 0; wing = 0; tilt = 0; started = false; };
    K.reset();
    function flap() { started = true; vy = -520 * u; wing = 1; K.beep(500, 760, 0.09, 'triangle', 0.08); }
    K.down = flap;
    K.key = code => { if (code === 'Space' || code === 'ArrowUp') flap(); };
    function addTower(x) {
      const gap = Math.max(250, 330 - passed * 2.5) * u, margin = 90 * u;
      towers.push({ x, w: 96 * u, top: K.rnd(margin, K.h - margin - gap - 70 * u), gap, done: false });
    }
    K.update = function (dt) {
      wing = Math.max(0, wing - dt * 4);
      if (!started) { y = K.h * 0.45 + Math.sin(K.t * 4) * 8 * u; return; }   // hover until the first tap
      vy += 1500 * u * dt; y += vy * dt; tilt += (Math.max(-0.5, Math.min(1.1, vy / (700 * u))) - tilt) * Math.min(1, dt * 8);
      speed = Math.min(430 * u, speed + dt * 3 * u);
      const lastX = towers.length ? towers[towers.length - 1].x : K.w * 0.7;
      if (lastX < K.w + 40) addTower(lastX + 400 * u);
      const bx = BX(), r = R() * 0.82;
      for (const t of towers) {
        t.x -= speed * dt;
        if (!t.done && t.x + t.w < bx - r) { t.done = true; passed++; K.score(passed); K.sfx.good(); }
        if (bx + r > t.x && bx - r < t.x + t.w && (y - r < t.top || y + r > t.top + t.gap)) return K.end(passed ? 'You flew through ' + passed + (passed === 1 ? ' gap.' : ' gaps.') : 'Tap a little sooner next time.');
      }
      towers = towers.filter(t => t.x + t.w > -20);
      if (y + r > K.h - 56 * u || y - r < 0) return K.end(passed ? 'You flew through ' + passed + (passed === 1 ? ' gap.' : ' gaps.') : 'Keep tapping to stay in the air.');
    };
    // a crystal spire: faceted, and pointed at its open end (the point is a little kinder than the hit box)
    function tower(c, x, y0, w, h, up) {
      if (h <= 0) return;
      const tip = Math.min(h, 70 * u), base = up ? y0 + h : y0, end = up ? y0 : y0 + h, d = up ? 1 : -1, sh = end + d * tip, mid = x + w * 0.42;
      const g = c.createLinearGradient(x, 0, x + w, 0); g.addColorStop(0, '#b7c4ff'); g.addColorStop(0.42, '#7a6ff0'); g.addColorStop(0.43, '#4f43c4'); g.addColorStop(1, '#2a1f7a');
      c.fillStyle = g; c.beginPath(); c.moveTo(x, base); c.lineTo(x, sh); c.lineTo(mid, end); c.lineTo(x + w, sh); c.lineTo(x + w, base); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(mid, end); c.lineTo(mid, base); c.stroke();
      c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.moveTo(x, sh); c.lineTo(mid, end); c.lineTo(mid, sh + d * 26 * u); c.fill();
      for (let yy = sh + d * 90 * u; up ? yy < base : yy > base; yy += d * 120 * u) { c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(x, yy); c.lineTo(mid, yy - d * 22 * u); c.lineTo(mid, yy + d * 30 * u); c.lineTo(x, yy + d * 46 * u); c.fill(); }
    }
    K.draw = function (c, w, h) {
      const t = performance.now() / 1000, gy = h - 56 * u;
      let g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#080b1c'); g.addColorStop(0.7, '#14305a'); g.addColorStop(1, '#1f5d6b'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      for (const s of stars) { c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.5 + s[2]) + s[0] * 9)); c.fillStyle = '#fff'; c.fillRect(s[0] * w, s[1] * h, 1.5 + s[2], 1.5 + s[2]); } c.globalAlpha = 1;
      c.fillStyle = '#fff3d6'; c.beginPath(); c.arc(w * 0.82, h * 0.2, 44 * u, 0, 7); c.fill(); c.fillStyle = '#0c1630'; c.beginPath(); c.arc(w * 0.82 + 16 * u, h * 0.2 - 8 * u, 38 * u, 0, 7); c.fill();
      const off = started ? (K.t * speed * 0.25) % (260 * u) : 0;
      c.fillStyle = '#0f2748'; c.beginPath(); c.moveTo(0, gy); for (let x = -off; x < w + 260 * u; x += 260 * u) { c.lineTo(x + 130 * u, gy - 150 * u); c.lineTo(x + 260 * u, gy); } c.lineTo(w, gy); c.fill();
      for (const tw of towers) { tower(c, tw.x, 0, tw.w, tw.top, false); tower(c, tw.x, tw.top + tw.gap, tw.w, gy - tw.top - tw.gap, true); }
      c.fillStyle = '#141a3d'; c.fillRect(0, gy, w, h - gy); c.fillStyle = '#7a6ff0'; c.fillRect(0, gy, w, 5 * u);
      const off2 = started ? (K.t * speed) % (48 * u) : 0; c.fillStyle = 'rgba(183,196,255,.22)'; for (let x = -off2; x < w; x += 48 * u) c.fillRect(x, gy + 14 * u, 24 * u, 6 * u);
      // the paper bird, with its rider
      const r = R(), bx = BX();
      c.save(); c.translate(bx, y); c.rotate(tilt * 0.6); c.scale(r / 30, r / 30);
      const wy = -4 - wing * 30 + Math.sin(t * 10) * (started ? 0 : 6);
      c.fillStyle = '#1e9d77'; c.beginPath(); c.moveTo(-34, 4); c.lineTo(-60, -8); c.lineTo(-52, 14); c.fill();                    // tail
      c.fillStyle = '#3ddba3'; c.beginPath(); c.moveTo(-36, 8); c.lineTo(8, -16); c.lineTo(40, 2); c.lineTo(4, 22); c.fill();          // body
      c.fillStyle = '#27b98c'; c.beginPath(); c.moveTo(-36, 8); c.lineTo(4, 22); c.lineTo(40, 2); c.lineTo(0, 8); c.fill();
      c.fillStyle = '#7fe9d0'; c.beginPath(); c.moveTo(-20, 0); c.lineTo(6, wy - 34); c.lineTo(14, -2); c.fill();                       // wing
      c.fillStyle = '#ffd27a'; c.beginPath(); c.moveTo(38, -2); c.lineTo(58, 6); c.lineTo(38, 10); c.fill();                          // beak
      c.restore();
      K.drawFace(c, bx + 2 * u, y - r * 0.95, r * 0.78, '#fff');
      if (K.playing && !started) { c.fillStyle = '#fff'; c.font = '700 ' + Math.round(26 * u + 6) + 'px "Chakra Petch", sans-serif'; c.textAlign = 'center'; c.fillText('TAP TO FLAP', w / 2, h * 0.72); }
    };
    window.ArcadeGames['flap-flap'].debug = () => ({ K, state: () => ({ y, vy, towers, started, bx: BX(), u }), flap });
  }
  window.ArcadeGames['flap-flap'] = { start, stop() { if (K) K.destroy(); K = null; } };
})();
