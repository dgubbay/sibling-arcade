/* Snow Sliders: sled down a three-lane mountain run. Steer around snowmen and pine trees, hop over logs,
   grab snowflakes. The run gets faster the further you go. */
(function () {
  'use strict';
  let K = null;
  function start(root, ctx) {
    K = ArcadeKit.mount(root, ctx, { id: 'snow-sliders', title: 'Snow Sliders', accent: '#5cc8f0', scoreLabel: 'Metres',
      howTo: ['Tap the left or right side to change lanes.', 'Swipe up, or tap the middle, to hop over logs.', 'Dodge snowmen and trees. Catch the snowflakes.'], overTitle: 'Wipe-out!' });
    let lane, laneX, hop, speed, dist, things, spawnIn, flakes, crashed, sx, sy, swiped, bonus;
    const snow = []; for (let i = 0; i < 70; i++) snow.push([Math.random(), Math.random(), 0.5 + Math.random()]);
    const side = []; for (let i = 0; i < 14; i++) side.push({ z: i / 14, s: i % 2 ? 1 : -1, o: 1.9 + Math.random() * 1.2 });

    K.reset = function () { lane = 0; laneX = 0; hop = 0; speed = 0.42; dist = 0; things = []; spawnIn = 0.8; flakes = 0; crashed = 0; bonus = 0; };
    K.reset();
    function steer(d) { const n = Math.max(-1, Math.min(1, lane + d)); if (n !== lane) { lane = n; K.beep(420, 520, 0.06, 'triangle', 0.07); } }
    function jump() { if (hop <= 0) { hop = 0.62; K.beep(380, 760, 0.16, 'triangle', 0.1); } }
    K.down = (x, y) => { sx = x; sy = y; swiped = false; };
    K.move = (x, y) => { if (!K.held || swiped) return; const dx = x - sx, dy = y - sy;
      if (dy < -34 && Math.abs(dy) > Math.abs(dx)) { swiped = true; jump(); } else if (Math.abs(dx) > 34) { swiped = true; steer(dx > 0 ? 1 : -1); } };
    K.up = x => { if (swiped) return; if (x < K.w * 0.36) steer(-1); else if (x > K.w * 0.64) steer(1); else jump(); };
    K.key = code => { if (code === 'ArrowLeft') steer(-1); else if (code === 'ArrowRight') steer(1); else if (code === 'ArrowUp' || code === 'Space') jump(); };

    K.update = function (dt) {
      speed = Math.min(1.25, speed + dt * 0.012); dist += speed * dt * 60; hop = Math.max(0, hop - dt);
      laneX += (lane - laneX) * Math.min(1, dt * 12);
      K.score(Math.floor(dist) + bonus);
      spawnIn -= dt * speed;
      if (spawnIn <= 0) {
        spawnIn = K.rnd(0.34, 0.6);
        const free = Math.floor(Math.random() * 3) - 1, r = Math.random();
        if (r < 0.2) things.push({ z: 1, l: free, k: 'flake' });
        else if (r < 0.42) { for (let l = -1; l <= 1; l++) things.push({ z: 1, l, k: 'log' }); }       // a log right across: hop it
        else { for (let l = -1; l <= 1; l++) if (l !== free && Math.random() < 0.75) things.push({ z: 1, l, k: Math.random() < 0.5 ? 'snowman' : 'pine' }); if (Math.random() < 0.5) things.push({ z: 1, l: free, k: 'flake' }); }
      }
      for (const s of side) { s.z -= speed * dt; if (s.z < 0) s.z += 1; }
      for (const o of things) {
        o.z -= speed * dt;
        if (!o.hit && o.z < 0.11 && o.z > 0.02 && o.l === lane) {
          if (o.k === 'flake') { o.hit = true; flakes++; bonus += 25; K.sfx.good(); }
          else if (o.k === 'log' && hop > 0.12) { /* cleared it */ }
          else { o.hit = true; crashed = 1; K.end('You slid ' + Math.floor(dist) + ' metres and caught ' + flakes + (flakes === 1 ? ' snowflake.' : ' snowflakes.')); return; }
        }
      }
      things = things.filter(o => o.z > -0.05 && !(o.hit && o.k === 'flake'));
    };

    // pseudo-3D: z = 1 is far up the slope, z = 0 is at the sled
    function proj(l, z, w, h) {
      const hy = h * 0.3, by = h * 0.84, k = 1 - Math.pow(z, 0.62), s = 0.14 + 0.86 * k;
      return [w / 2 + l * Math.min(w * 0.27, 230) * s, hy + (by - hy) * k, s];
    }
    K.draw = function (c, w, h) {
      const hy = h * 0.3, t = performance.now() / 1000;
      let g = c.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, '#0b1024'); g.addColorStop(1, '#27406e'); c.fillStyle = g; c.fillRect(0, 0, w, hy + 2);
      c.fillStyle = '#fff'; for (let i = 0; i < 30; i++) c.fillRect((i * 137.5) % w, (i * 53) % (hy * 0.8), 1.5, 1.5);
      c.fillStyle = '#1b2b52'; c.beginPath(); c.moveTo(0, hy); for (let i = 0; i <= 8; i++) c.lineTo(w * i / 8, hy - (i % 2 ? 0.5 : 0.24) * hy * (0.6 + 0.4 * Math.sin(i * 2.1))); c.lineTo(w, hy); c.fill();
      c.fillStyle = '#eaf6ff'; c.beginPath(); for (let i = 1; i <= 7; i += 2) { const x = w * i / 8, y = hy - 0.5 * hy * (0.6 + 0.4 * Math.sin(i * 2.1)); c.moveTo(x, y); c.lineTo(x - 18, y + 22); c.lineTo(x + 18, y + 22); } c.fill();
      g = c.createLinearGradient(0, hy, 0, h); g.addColorStop(0, '#9fc9ea'); g.addColorStop(0.35, '#e9f5ff'); g.addColorStop(1, '#ffffff'); c.fillStyle = g; c.fillRect(0, hy, w, h - hy);
      // the groomed run and its lane grooves
      const a = proj(-1.6, 1, w, h), b = proj(1.6, 1, w, h), d = proj(1.6, 0, w, h), e = proj(-1.6, 0, w, h);
      c.fillStyle = 'rgba(120,170,215,.22)'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(d[0], h); c.lineTo(e[0], h); c.fill();
      c.strokeStyle = 'rgba(90,140,190,.35)'; c.lineWidth = 2; for (const l of [-0.5, 0.5]) { const p = proj(l, 1, w, h), q = proj(l, 0, w, h); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0] + (q[0] - p[0]) * 0.2, h); c.stroke(); }
      const list = things.map(o => ({ z: o.z, o })).concat(side.map(s => ({ z: s.z, s }))).sort((p, q) => q.z - p.z);
      for (const it of list) {
        if (it.s) { const p = proj(it.s.s * it.s.o, it.z, w, h); pine(c, p[0], p[1], p[2] * 1.2); continue; }
        const o = it.o, p = proj(o.l, o.z, w, h), s = p[2];
        if (o.k === 'pine') pine(c, p[0], p[1], s);
        else if (o.k === 'snowman') snowman(c, p[0], p[1], s);
        else if (o.k === 'log') { c.fillStyle = 'rgba(40,60,90,.25)'; c.beginPath(); c.ellipse(p[0], p[1] + 3 * s, 62 * s, 9 * s, 0, 0, 7); c.fill(); c.fillStyle = '#7a4c25'; rr(c, p[0] - 60 * s, p[1] - 20 * s, 120 * s, 22 * s, 10 * s); c.fillStyle = '#c99a62'; c.beginPath(); c.ellipse(p[0] + 54 * s, p[1] - 9 * s, 7 * s, 11 * s, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; rr(c, p[0] - 50 * s, p[1] - 24 * s, 86 * s, 7 * s, 4 * s); }
        else { const y = p[1] - (30 + Math.sin(t * 4 + o.l) * 5) * s; c.strokeStyle = '#2f9fd8'; c.lineWidth = 4 * s; c.lineCap = 'round'; for (let i = 0; i < 3; i++) { const an = i * Math.PI / 3 + t; c.beginPath(); c.moveTo(p[0] - Math.cos(an) * 17 * s, y - Math.sin(an) * 17 * s); c.lineTo(p[0] + Math.cos(an) * 17 * s, y + Math.sin(an) * 17 * s); c.stroke(); } c.fillStyle = '#fff'; c.beginPath(); c.arc(p[0], y, 5 * s, 0, 7); c.fill(); }
      }
      // the sled and its rider
      const pp = proj(laneX, 0.06, w, h), lift = hop > 0 ? Math.sin((0.62 - hop) / 0.62 * Math.PI) * 70 : 0, x = pp[0], y = pp[1] - lift, lean = (lane - laneX) * 0.35;
      c.fillStyle = 'rgba(40,60,90,' + (0.3 - lift / 400) + ')'; c.beginPath(); c.ellipse(pp[0], pp[1] + 8, 46 - lift * 0.2, 10, 0, 0, 7); c.fill();
      c.save(); c.translate(x, y); c.rotate(lean + (crashed ? 0.5 : 0));
      c.strokeStyle = '#5b6b85'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-36, 8); c.quadraticCurveTo(-44, -6, -30, -10); c.moveTo(36, 8); c.quadraticCurveTo(44, -6, 30, -10); c.moveTo(-36, 8); c.lineTo(36, 8); c.stroke();
      c.fillStyle = '#ef5350'; rr(c, -34, -12, 68, 14, 6); c.fillStyle = '#c62828'; rr(c, -34, -4, 68, 6, 3);
      c.fillStyle = ctx.player.color || '#5cc8f0'; rr(c, -17, -44, 34, 34, 12);
      c.fillStyle = '#ffd27a'; rr(c, -17, -22, 34, 7, 3);
      K.drawFace(c, 0, -62, 24, '#fff'); c.restore();
      c.fillStyle = 'rgba(255,255,255,.85)'; for (const f of snow) { const fy = ((f[1] + t * 0.12 * f[2]) % 1) * h, fx = ((f[0] + Math.sin(t + f[1] * 9) * 0.01) % 1) * w; c.fillRect(fx, fy, 2 * f[2], 2 * f[2]); }
    };
    function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
    function pine(c, x, y, s) {
      c.fillStyle = 'rgba(40,60,90,.22)'; c.beginPath(); c.ellipse(x + 8 * s, y + 2 * s, 30 * s, 8 * s, 0, 0, 7); c.fill();
      c.fillStyle = '#6b4a2c'; c.fillRect(x - 5 * s, y - 20 * s, 10 * s, 20 * s);
      for (let i = 0; i < 3; i++) { const b = y - (16 + i * 28) * s, wd = (40 - i * 9) * s; c.fillStyle = i % 2 ? '#2f7d4b' : '#256a3e'; c.beginPath(); c.moveTo(x - wd, b); c.lineTo(x, b - 46 * s); c.lineTo(x + wd, b); c.fill(); c.fillStyle = '#f4fbff'; c.beginPath(); c.moveTo(x - wd * 0.45, b - 24 * s); c.lineTo(x, b - 46 * s); c.lineTo(x + wd * 0.45, b - 24 * s); c.fill(); }
    }
    function snowman(c, x, y, s) {
      c.fillStyle = 'rgba(40,60,90,.25)'; c.beginPath(); c.ellipse(x + 6 * s, y + 2 * s, 34 * s, 9 * s, 0, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.strokeStyle = '#b9d3ea'; c.lineWidth = 2 * s;
      for (const [yy, r] of [[-24, 28], [-66, 21], [-98, 15]]) { c.beginPath(); c.arc(x, y + yy * s, r * s, 0, 7); c.fill(); c.stroke(); }
      c.fillStyle = '#24324a'; for (const dx of [-5, 5]) { c.beginPath(); c.arc(x + dx * s, y - 101 * s, 2.2 * s, 0, 7); c.fill(); }
      c.fillStyle = '#ff8a3d'; c.beginPath(); c.moveTo(x, y - 96 * s); c.lineTo(x + 14 * s, y - 93 * s); c.lineTo(x, y - 90 * s); c.fill();
      c.fillStyle = '#ef5350'; rr(c, x - 17 * s, y - 86 * s, 34 * s, 7 * s, 3 * s);
    }
    window.ArcadeGames['snow-sliders'].debug = () => ({ K, state: () => ({ lane, things, hop, dist }), steer, jump });
  }
  window.ArcadeGames['snow-sliders'] = { start, stop() { if (K) K.destroy(); K = null; } };
})();
