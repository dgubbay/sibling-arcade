/* Beat Jumper: a little cube runs by itself in time with a drum beat. Tap to jump the spikes and hop the
   blocks; every obstacle sits exactly on a beat, so jumping to the music gets you through. */
(function () {
  'use strict';
  let K = null;
  const SPB = 0.54;                      // seconds per beat (about 111 beats a minute)
  const NOTES = [262, 294, 330, 392, 440, 523, 440, 392];
  function start(root, ctx) {
    K = ArcadeKit.mount(root, ctx, { id: 'beat-jumper', title: 'Beat Jumper', accent: '#ff5fc4', scoreLabel: 'Beats',
      howTo: ['Your cube runs by itself.', 'Tap to jump. Hold to keep jumping.', 'Jump the spikes on the beat. You can land on blocks.'], overTitle: 'Off the beat!' });
    let u, y, vy, ground, rot, obs, nextBeat, lastBeat, cleared, pulse, gems, trail, gapNow;
    const SIZE = () => 54 * u, PX = () => K.w * 0.24, GY = () => K.h * 0.74, D = () => 245 * u, SPEED = () => D() / SPB;

    K.resized = () => { u = K.h / 820; };
    K.resized();
    K.reset = function () { y = 0; vy = 0; ground = true; rot = 0; obs = []; nextBeat = 5; lastBeat = -1; cleared = 0; pulse = 0; gems = 0; trail = []; gapNow = 3; };
    K.reset();
    function jump() { if (!ground) return; vy = 1230 * u; ground = false; K.beep(420, 840, 0.1, 'square', 0.05); }
    K.down = jump;
    K.key = code => { if (code === 'Space' || code === 'ArrowUp') jump(); };

    function plan(beat) {            // decide what sits on this beat
      const r = Math.random(), late = beat > 24, k = r < 0.5 ? 'spike' : r < 0.72 && late ? 'spike2' : r < 0.88 ? 'block' : 'spike';
      obs.push({ b: beat, k, done: false });
      if (Math.random() < 0.45) obs.push({ b: beat + (k === 'block' ? 0 : 0), k: 'gem', lift: k === 'block' ? 150 : 135, done: false });
      gapNow = beat > 60 ? (Math.random() < 0.5 ? 1 : 2) : beat > 24 ? 2 : (Math.random() < 0.5 ? 2 : 3);
      nextBeat = beat + gapNow;
    }
    K.update = function (dt) {
      const beatF = K.t / SPB, beat = Math.floor(beatF);
      if (beat !== lastBeat) {       // the drum machine
        lastBeat = beat; pulse = 1;
        K.beep(130, 45, 0.16, 'sine', 0.22);
        K.beep(NOTES[beat % 8] * (beat % 16 < 8 ? 1 : 1.5), null, 0.14, 'triangle', 0.045);
        if (beat % 2) K.beep(190, 120, 0.09, 'square', 0.05);
      }
      if (beatF % 1 > 0.5 && !K._hat) { K._hat = true; K.beep(7000, 5000, 0.03, 'square', 0.015); } else if (beatF % 1 <= 0.5) K._hat = false;
      pulse = Math.max(0, pulse - dt * 3.2);
      while (nextBeat < beatF + 8) plan(nextBeat);
      // the cube
      if (K.held && ground) jump();
      const s = SIZE(), wx = K.t * SPEED(), d = D();
      let floor = 0;
      for (const o of obs) {
        if (o.k !== 'block') continue;
        const ox = o.b * d - wx, half = 34 * u;
        if (ox - half < s / 2 && ox + half > -s / 2) {                 // the cube is over this block
          const top = 52 * u;
          if (y >= top - 14 * u) floor = Math.max(floor, top); else return crash();
        }
      }
      if (!ground) { vy -= 4900 * u * dt; y += vy * dt; rot += dt * 6.4; }
      if (y <= floor) { if (!ground || y < floor) { if (!ground) K.beep(160, 110, 0.05, 'square', 0.04); } y = floor; vy = 0; ground = true; rot = Math.round(rot / (Math.PI / 2)) * (Math.PI / 2); }
      else if (ground && y > floor + 1) ground = false;                 // ran off the end of a block
      for (const o of obs) {
        const ox = o.b * d - wx;
        if (o.k === 'gem') { if (!o.done && Math.abs(ox) < s * 0.7 && Math.abs(y + s / 2 - o.lift * u) < s * 0.8) { o.done = true; o.got = true; gems++; K.sfx.good(); } continue; }
        if (o.k === 'spike' || o.k === 'spike2') {
          const half = (o.k === 'spike2' ? 44 : 21) * u;
          if (Math.abs(ox) < half + s * 0.3 && y < 34 * u) return crash();
        }
        if (!o.done && ox < -s) { o.done = true; cleared++; }
      }
      obs = obs.filter(o => o.b * d - wx > -K.w * 0.4 && !o.got);
      K.score(cleared + gems * 2);
      trail.push({ x: 0, y: y, t: 0 }); for (const p of trail) { p.t += dt; p.x -= SPEED() * dt; } trail = trail.filter(p => p.t < 0.3);
    };
    function crash() { K.end('You cleared ' + cleared + (cleared === 1 ? ' obstacle' : ' obstacles') + ' and caught ' + gems + (gems === 1 ? ' gem.' : ' gems.')); }

    K.draw = function (c, w, h) {
      const gy = GY(), px = PX(), s = SIZE(), d = D(), wx = K.playing || K.t ? K.t * SPEED() : 0, tt = performance.now() / 1000;
      let g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#12061f'); g.addColorStop(0.6, '#2a0f45'); g.addColorStop(1, '#3d1257'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      // towers that bounce with the drum
      for (let layer = 0; layer < 2; layer++) {
        const sp = (layer ? 190 : 130) * u, par = layer ? 0.45 : 0.22, off = (wx * par) % sp;
        for (let x = -off - sp; x < w + sp; x += sp) {
          const i = Math.round((x + wx * par) / sp), hh = (90 + ((i * 53) % 7) * 34 + (layer ? 0 : 80)) * u * (1 + pulse * 0.06 * (i % 2 ? 1 : 0.4));
          c.fillStyle = layer ? '#5b1d7a' : '#3a1458'; c.fillRect(x, gy - hh, sp * 0.52, hh); c.fillStyle = layer ? '#7a2a9c' : '#4a1b6c'; c.fillRect(x, gy - hh, sp * 0.52, 6 * u);
        }
      }
      c.fillStyle = '#1a0a2b'; c.fillRect(0, gy, w, h - gy);
      c.fillStyle = '#ff5fc4'; c.shadowColor = '#ff5fc4'; c.shadowBlur = 12 + pulse * 22; c.fillRect(0, gy - 2 * u, w, 5 * u); c.shadowBlur = 0;
      const lo = (wx) % (d / 2); c.fillStyle = 'rgba(255,95,196,.22)'; for (let x = px - lo - d * 4; x < w; x += d / 2) c.fillRect(x, gy + 16 * u, 6 * u, h);
      for (const o of obs) {
        const x = px + o.b * d - wx; if (x < -120 * u || x > w + 120 * u) continue;
        if (o.k === 'gem') { const yy = gy - o.lift * u + Math.sin(tt * 5 + o.b) * 5 * u; c.fillStyle = '#ffe08a'; c.shadowColor = '#ffe08a'; c.shadowBlur = 14; c.beginPath(); c.moveTo(x, yy - 16 * u); c.lineTo(x + 13 * u, yy); c.lineTo(x, yy + 16 * u); c.lineTo(x - 13 * u, yy); c.fill(); c.shadowBlur = 0; }
        else if (o.k === 'block') { c.fillStyle = '#ff5fc4'; c.beginPath(); c.roundRect(x - 34 * u, gy - 52 * u, 68 * u, 52 * u, 6 * u); c.fill(); c.fillStyle = '#ffa6e0'; c.fillRect(x - 34 * u, gy - 52 * u, 68 * u, 8 * u); c.fillStyle = '#c2338f'; c.fillRect(x + 20 * u, gy - 44 * u, 14 * u, 44 * u); }
        else { const n = o.k === 'spike2' ? 2 : 1; for (let i = 0; i < n; i++) { const sx = x + (i - (n - 1) / 2) * 44 * u; c.fillStyle = '#f4f0ff'; c.beginPath(); c.moveTo(sx - 22 * u, gy); c.lineTo(sx, gy - 50 * u); c.lineTo(sx + 22 * u, gy); c.fill(); c.fillStyle = '#b9a6e8'; c.beginPath(); c.moveTo(sx, gy - 50 * u); c.lineTo(sx + 22 * u, gy); c.lineTo(sx + 4 * u, gy); c.fill(); } }
      }
      for (const p of trail) { c.globalAlpha = (1 - p.t / 0.3) * 0.35; c.fillStyle = ctx.player.color || '#ff5fc4'; c.fillRect(px + p.x - s * 0.3, gy - p.y - s * 0.8, s * 0.6, s * 0.6); } c.globalAlpha = 1;
      // the cube, with its driver looking out
      c.save(); c.translate(px, gy - y - s / 2); c.rotate(rot);
      c.fillStyle = '#ffe08a'; c.shadowColor = '#ffe08a'; c.shadowBlur = 10 + pulse * 16; c.beginPath(); c.roundRect(-s / 2, -s / 2, s, s, 9 * u); c.fill(); c.shadowBlur = 0;
      c.strokeStyle = '#8a5412'; c.lineWidth = 3 * u; c.stroke();
      K.drawFace(c, 0, 0, s * 0.38, '#1a1206'); c.restore();
    };
    window.ArcadeGames['beat-jumper'].debug = () => ({ K, jump, state: () => ({ y, ground, obs, wx: K.t * SPEED(), d: D(), u, speed: SPEED() }) });
  }
  window.ArcadeGames['beat-jumper'] = { start, stop() { if (K) K.destroy(); K = null; } };
})();
