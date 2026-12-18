/* ArcadeKit: the parts every small arcade game shares.
   A game calls ArcadeKit.mount(root, ctx, options) and gets back `K` with a canvas, a frame loop,
   touch/mouse/keyboard input, sounds, the player's face, the score bar and the start and game-over cards.

   The game sets:  K.reset()            called each time a round starts
                   K.update(dt)         game logic, only while a round is running
                   K.draw(c, w, h)      drawing, every frame (also behind the cards)
                   K.down(x, y) / K.move(x, y) / K.up(x, y) / K.key(code)   input, optional
   The game calls: K.score(n)  K.end(note)  K.beep(...)  K.drawFace(c, x, y, r)                              */
(function () {
  'use strict';
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  function mount(root, ctx, o) {
    const K = { w: 300, h: 300, t: 0, playing: false, points: 0, best: 0, reset() {}, update() {}, draw() {} };
    const bestKey = 'best.' + o.id + '.' + ctx.player.id;
    K.best = +(ctx.store.get(bestKey) || 0);
    root.innerHTML = '<div class="ak" style="--accent:' + o.accent + '"><canvas class="ak-cv"></canvas>' +
      '<div class="ak-top"><button class="ak-back" data-a="exit" aria-label="Back to the arcade">‹ Arcade</button><span class="grow"></span>' +
      '<span class="ak-pill">' + esc(o.scoreLabel || 'Score') + ' <b class="ak-score">0</b></span><span class="ak-pill best">Best <b class="ak-best">' + K.best + '</b></span></div>' +
      '<div class="ak-bar"></div><div class="ak-over"></div></div>';
    const el = root.firstChild, cv = el.querySelector('.ak-cv'), c = cv.getContext('2d'), over = el.querySelector('.ak-over');
    K.el = el; K.cv = cv; K.c = c; K.bar = el.querySelector('.ak-bar'); K.player = ctx.player;
    let raf = 0, last = 0, dead = false, dpr = 1, ac = null;

    /* ----- sound: short tones made in code ----- */
    K.unlock = function () { try { if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { ac = null; } };
    K.beep = function (f0, f1, dur, type, vol, delay) {
      if (!ac) return;
      try {
        const t = ac.currentTime + (delay || 0), osc = ac.createOscillator(), g = ac.createGain();
        osc.type = type || 'triangle'; osc.frequency.setValueAtTime(f0, t); osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1 || f0), t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(ac.destination); osc.start(t); osc.stop(t + dur + 0.02);
      } catch (e) { /* sound is a nice-to-have */ }
    };
    K.sfx = {
      tap: () => K.beep(520, 700, 0.07), good: () => { K.beep(660, 880, 0.09); K.beep(880, 1320, 0.12, 'triangle', 0.1, 0.08); },
      bad: () => { K.beep(260, 90, 0.35, 'sawtooth', 0.12); }, win: () => [523, 659, 784, 1047].forEach((f, i) => K.beep(f, f, 0.18, 'triangle', 0.14, i * 0.14)),
      thud: () => K.beep(140, 60, 0.14, 'square', 0.1)
    };

    /* ----- the player's face ----- */
    const face = new Image(); face.src = ctx.player.img; K.face = face;
    K.drawFace = function (g, x, y, r, ring) {
      g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = ctx.player.tint || '#dfe6f5'; g.fill(); g.clip();
      if (face.complete && face.naturalWidth) g.drawImage(face, x - r, y - r, r * 2, r * 2);
      g.restore();
      if (ring !== false) { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = Math.max(2, r * 0.12); g.strokeStyle = ring || ctx.player.color || '#fff'; g.stroke(); }
    };

    /* ----- cards ----- */
    function card(html) { over.hidden = false; over.innerHTML = '<div class="ak-card">' + html + '</div>'; }
    function showStart() {
      card('<span class="eyebrow">Playing as ' + esc(ctx.player.name) + '</span><h1>' + esc(o.title) + '</h1><img class="face" src="' + ctx.player.img + '" alt="" style="background:' + (ctx.player.tint || '#fff') + '">' +
        '<ul>' + o.howTo.map(t => '<li>' + esc(t) + '</li>').join('') + '</ul><div class="ak-row"><button class="ak-btn" data-a="play">▶ Play</button></div>');
    }
    K.score = function (n) { K.points = n; el.querySelector('.ak-score').textContent = n; };
    K.end = function (note, won) {
      if (!K.playing) return; K.playing = false;
      const isBest = K.points > K.best;
      if (isBest) { K.best = K.points; ctx.store.set(bestKey, String(K.best)); el.querySelector('.ak-best').textContent = K.best; }
      if (won || isBest) K.sfx.win(); else K.sfx.bad();
      card('<span class="eyebrow">' + (isBest ? 'New best, ' + esc(ctx.player.name) + '!' : won ? 'Well done, ' + esc(ctx.player.name) + '!' : 'Good try, ' + esc(ctx.player.name)) + '</span><h1>' + esc(o.overTitle || 'Game over') + '</h1>' +
        '<div class="nums"><div class="num"><span>' + esc(o.scoreLabel || 'Score') + '</span><b>' + K.points + '</b></div><div class="num best"><span>Best</span><b>' + K.best + '</b></div></div>' +
        (note ? '<p class="note">' + esc(note) + '</p>' : '') + '<div class="ak-row"><button class="ak-btn" data-a="play">Play again</button><button class="ak-btn quiet" data-a="exit">Back to the arcade</button></div>');
    };
    K.start = function () { over.hidden = true; K.score(0); K.t = 0; K.reset(); K.playing = true; last = performance.now(); };
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b) return;
      K.unlock();
      if (b.dataset.a === 'exit') ctx.exit(); else if (b.dataset.a === 'play') { K.sfx.tap(); K.start(); }
    });

    /* ----- canvas size, loop, input ----- */
    function resize() {
      const r = el.getBoundingClientRect(); dpr = Math.min(2, window.devicePixelRatio || 1);
      K.w = Math.max(200, r.width); K.h = Math.max(200, r.height); cv.width = Math.round(K.w * dpr); cv.height = Math.round(K.h * dpr);
      if (K.resized) K.resized();
    }
    function frame(now) {
      if (dead) return; raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      if (K.playing && !document.hidden) { K.t += dt; K.update(dt); }
      c.setTransform(dpr, 0, 0, dpr, 0, 0); K.draw(c, K.w, K.h, dt);
    }
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { K.unlock(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } const p = pos(e); K.px = p[0]; K.py = p[1]; K.held = true; if (K.playing && K.down) K.down(p[0], p[1]); e.preventDefault(); });
    cv.addEventListener('pointermove', e => { const p = pos(e); K.px = p[0]; K.py = p[1]; if (K.playing && K.move) K.move(p[0], p[1]); });
    const up = e => { const p = pos(e); K.held = false; if (K.playing && K.up) K.up(p[0], p[1]); };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('contextmenu', e => e.preventDefault());
    const onKey = e => { if (e.repeat) return; if (!K.playing) { if ((e.code === 'Space' || e.code === 'Enter') && !over.hidden) { K.unlock(); K.start(); e.preventDefault(); } return; }
      if (K.key) { K.key(e.code); if (/^(Space|Arrow)/.test(e.code)) e.preventDefault(); } };
    window.addEventListener('keydown', onKey); window.addEventListener('resize', resize);
    K.destroy = function () { dead = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); window.removeEventListener('resize', resize); try { if (ac) ac.close(); } catch (e) { /* fine */ } };
    K.rnd = (a, b) => a + Math.random() * (b - a);
    resize(); showStart(); last = performance.now(); raf = requestAnimationFrame(frame);
    return K;
  }
  window.ArcadeKit = { mount };
  window.ArcadeGames = window.ArcadeGames || {};
})();
