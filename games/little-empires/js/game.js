/* Little Empires screens and controls: title, match setup, the in-game buttons and panels,
   touch and mouse input, the advisor, History Cards and the end screen. */
(function () {
  'use strict';
  const LE = window.LE, D = LE.data, S = LE.sim, R = LE.render, A = LE.audio;
  const STEP = 1 / 30, SPEEDS = [0.6, 1, 1.7], SPEED_NAMES = ['Slow', 'Normal', 'Fast'], ZOOMS = [0.5, 0.8, 1.2];
  let root, arcade, g = null, view = null, ui = null, raf = 0, paused = false, acc = 0, lastT = 0, cv, c2d, mini, miniCtx;
  let settings, cards, setup, screen = '', panelSig = '', secTimer = 0, saveTimer = 0, miniTimer = 0, stepIdx = -1, warn = null, lastAttackAlert = -99;
  const pts = new Map(); let gesture = null, lastTap = { t: 0, type: '' };

  const ICON = {
    food: '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="14" rx="10" ry="6.5" fill="#d9963f"/><path d="M7 12l2 3M11.5 11l2 3M16 12l2 3" stroke="#8a5a20" stroke-width="1.6" stroke-linecap="round"/></svg>',
    wood: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="10" rx="5" fill="#9a6a3d"/><ellipse cx="18" cy="12" rx="3.4" ry="4.6" fill="#e2b77c"/><ellipse cx="18" cy="12" rx="1.4" ry="2" fill="#9a6a3d"/></svg>',
    gold: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="#f7c531"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="#c99400" stroke-width="1.6"/></svg>',
    iron: '<svg viewBox="0 0 24 24"><path d="M6 8h12l4 9H2z" fill="#5b646c"/><path d="M6 8h12l1.4 3H4.6z" fill="#87929b"/></svg>',
    stone: '<svg viewBox="0 0 24 24"><path d="M3 16l3-8 7-3 7 4 1 8-6 3H7z" fill="#c9c9c2"/><path d="M6 8l7-3 2 6-7 2z" fill="#e6e6e0"/></svg>',
    pop: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4.5" fill="#f3c9a3"/><path d="M3.5 22c0-6 3.6-9 8.5-9s8.5 3 8.5 9z" fill="#1976d2"/></svg>'
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = sel => root.querySelector(sel);
  const me = () => g.state.players[g.state.human];
  function costHTML(c, p) { return Object.keys(c).map(k => '<span class="c' + (p && p.res[D.costKeys[k]] < c[k] ? ' short' : '') + '">' + ICON[D.costKeys[k]] + c[k] + '</span>').join(''); }
  function govName(p) { return D.nations[p.nation].govName; }
  function bName(b, p) { return b === 'gov' ? govName(p) : D.buildings[b].name; }

  /* ---------- storage ---------- */
  function loadJSON(k, d) { try { const s = arcade.store.get(k); return s ? JSON.parse(s) : d; } catch (e) { return d; } }
  function saveGame() { if (g && !g.state.over) arcade.store.set('le.save.' + arcade.player.id, S.serialize(g)); }
  function unlock(id) {
    if (cards.indexOf(id) >= 0) return;
    cards.push(id); arcade.store.set('le.cards.' + arcade.player.id, JSON.stringify(cards));
    toast('New History Card! Tap the i button to read it.', 'good'); A.play('card', 800);
  }

  /* ---------- start and stop (called by the arcade) ---------- */
  function start(el, ctx) {
    root = el; arcade = ctx;
    settings = Object.assign({ sound: true, speak: false, autoGather: true, warnings: true }, loadJSON('le.settings', {}));
    cards = loadJSON('le.cards.' + ctx.player.id, []);
    A.on = settings.sound; A.speak = settings.speak;
    setup = { nation: 'grk', rivals: [{ nation: 'rom', diff: 'recruit' }], startRes: 'normal', speed: 1, peace: 0 };
    root.innerHTML = '<div class="le"></div>';
    root.firstChild.addEventListener('click', onClick);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('resize', resize);
    showTitle();
  }
  function stop() {
    saveGame(); cancelAnimationFrame(raf); raf = 0; g = null;
    document.removeEventListener('visibilitychange', onHide); window.removeEventListener('resize', resize);
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* no voice */ }
  }
  function onHide() { if (document.hidden && g && screen === 'play') { saveGame(); setPaused(true); } }

  /* ---------- title, setup, book ---------- */
  function setScreen(name, html) { screen = name; root.firstChild.innerHTML = html; }
  function showTitle() {
    cancelAnimationFrame(raf); raf = 0; g = null;
    const has = !!arcade.store.get('le.save.' + arcade.player.id);
    setScreen('title', '<div class="le-title"><div class="le-card">' +
      '<p class="le-kicker">340 to 146 BC</p><h1>Little Empires</h1><p class="le-sub">Age of Heroes</p>' +
      '<div class="le-leader"><img src="' + arcade.player.img + '" alt=""><p>Leader: <strong>' + esc(arcade.player.name) + '</strong></p></div>' +
      '<div class="le-menu">' +
      (has ? '<button class="le-btn big" data-act="continue">Continue</button>' : '') +
      '<button class="le-btn big' + (has ? ' alt' : '') + '" data-act="new">New match</button>' +
      '<button class="le-btn alt" data-act="book">History Book <i>' + cards.length + '</i></button>' +
      '<button class="le-btn plain" data-act="exit">Back to the arcade</button></div></div></div>');
  }
  function seg(key, opts, cur, idx) {
    return '<div class="le-seg">' + opts.map(o => '<button data-act="set" data-k="' + key + '" data-v="' + o[0] + '"' + (idx != null ? ' data-i="' + idx + '"' : '') + (String(cur) === String(o[0]) ? ' class="on"' : '') + '>' + o[1] + '</button>').join('') + '</div>';
  }
  function showSetup() {
    const hero = { grk: 'grk_hoplite', rom: 'rom_hastatus', mac: 'mac_phalangite' };
    const nat = Object.keys(D.nations).map(id => { const n = D.nations[id]; return '<button class="le-nation' + (setup.nation === id ? ' on' : '') + '" data-act="set" data-k="nation" data-v="' + id + '">' +
      '<img src="' + R.iconURL('u', hero[id], 0) + '" alt=""><span class="n">' + n.short + '</span><span class="lv">' + n.level + '</span><span class="st">' + n.style + '</span><span class="bo">' + n.bonus + '</span></button>'; }).join('');
    const natOpts = Object.keys(D.nations).map(id => [id, D.nations[id].short]);
    const riv = setup.rivals.map((r, i) => '<div class="le-rival"><span class="dot" style="background:' + D.teams[i + 1].color + '"></span>' +
      seg('rn', natOpts, r.nation, i) + seg('rd', [['recruit', 'Recruit (easy)'], ['soldier', 'Soldier (harder)']], r.diff, i) + '</div>').join('');
    setScreen('setup', '<div class="le-setup"><div class="le-card wide"><h2>Set up your match</h2>' +
      '<h3>Pick your nation</h3><div class="le-nations">' + nat + '</div>' +
      '<h3>Rivals</h3>' + seg('count', [[1, '1 rival'], [2, '2 rivals'], [3, '3 rivals']], setup.rivals.length) + riv +
      '<div class="le-row"><div><h3>Starting supplies</h3>' + seg('startRes', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], setup.startRes) + '</div>' +
      '<div><h3>Game speed</h3>' + seg('speed', [[0, 'Slow'], [1, 'Normal'], [2, 'Fast']], setup.speed) + '</div>' +
      '<div><h3>Peace time (no rival attacks)</h3>' + seg('peace', [[0, 'Off'], [300, '5 min'], [600, '10 min'], [900, '15 min']], setup.peace) + '</div></div>' +
      '<p class="le-mapnote"><strong>Map: ' + D.maps.thessaly.name + '.</strong> ' + D.maps.thessaly.card + '</p>' +
      '<div class="le-menu rowm"><button class="le-btn plain" data-act="title">Back</button><button class="le-btn big" data-act="go">Start the match</button></div></div></div>');
  }
  function cardList() {
    const list = [];
    for (const id in D.nations) list.push({ id: 'n:' + id, name: D.nations[id].name, text: D.nations[id].card, img: '' });
    list.push({ id: 'm:thessaly', name: D.maps.thessaly.name, text: D.maps.thessaly.card, img: '' });
    for (const id in D.units) list.push({ id: 'u:' + id, name: D.units[id].name, text: D.units[id].card, img: R.iconURL('u', id, 0) });
    for (const id of D.buildMenu) list.push({ id: 'b:' + id, name: D.buildings[id].name, text: D.buildings[id].card, img: R.iconURL('b', id, 0, 2) });
    return list;
  }
  function showBook() {
    const list = cardList(), n = list.filter(c => cards.indexOf(c.id) >= 0).length;
    setScreen('book', '<div class="le-book"><div class="le-card wide"><h2>History Book</h2><p class="le-count">' + n + ' of ' + list.length + ' cards collected. Train units, build buildings and win matches to find the rest.</p><div class="le-cards">' +
      list.map(c => cards.indexOf(c.id) >= 0 ? '<article class="le-hc">' + (c.img ? '<img src="' + c.img + '" alt="">' : '<span class="scroll"></span>') + '<h4>' + esc(c.name) + '</h4><p>' + esc(c.text) + '</p></article>'
        : '<article class="le-hc locked"><span class="q">?</span><h4>Not found yet</h4></article>').join('') +
      '</div><div class="le-menu rowm"><button class="le-btn big" data-act="title">Back</button></div></div></div>');
  }

  /* ---------- the match ---------- */
  function newMatch() {
    const players = [{ name: arcade.player.name, nation: setup.nation }].concat(setup.rivals.map(r => ({ name: D.nations[r.nation].short, nation: r.nation, isAI: true, diff: r.diff })));
    g = S.newGame({ seed: (Math.random() * 2e9) | 0, players, startRes: setup.startRes, speed: +setup.speed, peace: +setup.peace, assists: { autoGather: settings.autoGather, warnings: settings.warnings } });
    unlock('n:' + setup.nation); unlock('m:thessaly');
    enterPlay(true);
  }
  function continueMatch() {
    try { g = S.load(arcade.store.get('le.save.' + arcade.player.id)); } catch (e) { g = null; }
    if (!g) { arcade.store.del('le.save.' + arcade.player.id); return showTitle(); }
    enterPlay(false);
  }
  function enterPlay(fresh) {
    R.reset();
    const p = me();
    setScreen('play', '<div class="le-play"><canvas class="le-cv"></canvas>' +
      '<div class="le-top">' + D.resources.map(r => '<div class="le-res" data-r="' + r + '" title="' + D.resNames[r] + '">' + ICON[r] + '<b>0</b></div>').join('') +
      '<div class="le-res" data-r="pop" title="People">' + ICON.pop + '<b>0</b></div><div class="le-era"></div><div class="le-clock">0:00</div><span class="grow"></span>' +
      '<button class="le-hb" data-act="zoomout" aria-label="Zoom out">−</button><button class="le-hb" data-act="zoomin" aria-label="Zoom in">+</button>' +
      '<button class="le-hb txt" data-act="speed"></button><button class="le-hb txt" data-act="pause">Pause</button></div>' +
      '<div class="le-advisor" data-act="advisor"><img src="' + arcade.player.img + '" alt=""><div class="bubble"><p></p></div></div>' +
      '<div class="le-warn" hidden><span class="arrow">➤</span><p></p></div><div class="le-toasts"></div>' +
      '<div class="le-mini"><canvas width="232" height="116"></canvas></div><div class="le-panel" hidden></div>' +
      '<div class="le-side"><button class="le-sb" data-act="idle"><span>Idle workers</span><i>0</i></button><button class="le-sb" data-act="army"><span>Rally army</span><i>0</i></button><button class="le-sb" data-act="box"><span>Select area</span></button></div>' +
      '<div class="le-placebar" hidden><p></p><button class="le-btn" data-act="placeok">Build here</button><button class="le-btn plain" data-act="placecancel">Cancel</button></div>' +
      '<div class="le-over" hidden></div></div>');
    cv = $('.le-cv'); c2d = cv.getContext('2d'); mini = $('.le-mini canvas'); miniCtx = mini.getContext('2d');
    ui = { sel: [], selSet: new Set(), mode: '', place: null, box: null, boxMode: false, rally: null, ping: null, alerts: [], give: '' };
    const gv = g.rt.bldgs.find(b => b.o === p.id && b.t === 'gov') || { x: p.sx, y: p.sy };
    view = { cx: gv.x + 1.5, cy: gv.y + 1.5, z: ZOOMS[1], w: 100, h: 100, dpr: 1 };
    paused = false; acc = 0; lastT = performance.now(); panelSig = ''; stepIdx = -1; warn = null; secTimer = 0; saveTimer = D.tuning.autosaveEvery; miniTimer = 0;
    resize(); bindInput();
    const hud = $('.le-play'); hud.addEventListener('pointerdown', onHud);
    $('.le-hb[data-act=speed]').textContent = SPEED_NAMES[g.state.speed];
    if (fresh) say(D.maps.thessaly.tip + ' ' + advisorText(0), true); else updateAdvisor(true);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function resize() {
    if (!cv || screen !== 'play') return;
    const r = cv.getBoundingClientRect(); view.dpr = Math.min(2, window.devicePixelRatio || 1); view.w = r.width; view.h = r.height;
    cv.width = Math.round(r.width * view.dpr); cv.height = Math.round(r.height * view.dpr);
  }
  function setPaused(v) {
    paused = v; if (!g || screen !== 'play') return;
    const o = $('.le-over');
    if (!v) { o.hidden = true; lastT = performance.now(); return; }
    const tg = (k, label) => '<button class="le-tog' + (settings[k] ? ' on' : '') + '" data-act="toggle" data-k="' + k + '"><span>' + label + '</span><b>' + (settings[k] ? 'On' : 'Off') + '</b></button>';
    o.hidden = false; o.innerHTML = '<div class="le-card"><h2>Paused</h2><div class="le-togs">' + tg('sound', 'Sounds') + tg('speak', 'Read the advisor aloud') + tg('autoGather', 'New workers find a job by themselves') + tg('warnings', 'Warn me 30 seconds before an attack') + '</div>' +
      '<div class="le-menu"><button class="le-btn big" data-act="resume">Keep playing</button><button class="le-btn alt" data-act="savequit">Save and leave</button><button class="le-btn plain" data-act="giveup">Give up this match</button></div></div>';
  }

  /* ---------- little messages ---------- */
  function toast(msg, kind) {
    if (screen !== 'play') return; const box = $('.le-toasts'); if (!box) return;
    if (box.lastChild && box.lastChild.textContent === msg) return;
    const el = document.createElement('div'); el.className = 'le-toast ' + (kind || ''); el.textContent = msg; box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3200);
  }
  function say(text, quiet) { const b = $('.le-advisor .bubble p'); if (!b) return; b.textContent = text; $('.le-advisor').classList.remove('min'); if (!quiet) A.play('card', 500); A.say(text); }
  function needMsg(r) {
    if (r.err === 'res') return 'Not enough ' + D.resNames[r.res] + '.';
    if (r.err === 'pop') return 'Your town is full. Build a House first.';
    if (r.err === 'place') return 'You cannot build there. Try open grass you have explored.';
    if (r.err === 'full') return 'That building is busy. Wait for it to finish.';
    if (r.err === 'need') return 'You need two of these first: Barracks, Granary, Market.';
    if (r.err === 'busy') return 'Already working on it.';
    return 'Not yet.';
  }
  function fail(r) { toast(needMsg(r), 'bad'); A.play('no', 200); }

  const STEPS = [
    { t: () => 'Tap the Idle Workers button, then tap a berry bush or a tree to put a worker to work.', d: p => p.stats.gathered >= 10 },
    { t: () => 'Tap a worker, tap Build, then place a House so more people can live here.', d: p => count(p, 'house') >= 1 },
    { t: p => 'Tap your ' + govName(p) + ' and train workers until you have 8.', d: p => workers(p) >= 8 },
    { t: () => 'Build a Barracks so you can train soldiers.', d: p => count(p, 'barracks') >= 1 },
    { t: () => 'Soldiers need iron. Send two workers to the dark iron rocks.', d: p => p.res.iron >= 20 || g.rt.units.some(u => u.o === p.id && u.ct === 'iron') },
    { t: () => 'Tap the Barracks and train 5 soldiers.', d: p => S.soldiers(g, p.id).length >= 5 },
    { t: () => 'Build a Granary and two Farms to keep the food coming.', d: p => count(p, 'granary') >= 1 && count(p, 'farm') >= 2 },
    { t: p => 'Save 400 Food and 200 Wood. Then tap your ' + govName(p) + ' and advance to the City Era.', d: p => p.era >= 2 },
    { t: () => 'Tap your Scout Rider, then tap Explore to find the rival city across the river.', d: p => g.rt.bldgs.some(b => b.t === 'gov' && S.enemies(g, p.id, b.o) && g.rt.explored[b.y * g.rt.W + b.x]) },
    { t: () => 'Train a big army, tap Rally Army, then tap the rival Government Seat to capture it!', d: () => false }
  ];
  function count(p, t) { return g.rt.bldgs.filter(b => b.o === p.id && b.t === t && b.done && !b.dead).length; }
  function workers(p) { return g.rt.units.filter(u => u.o === p.id && u.t === 'worker' && !u.dead).length; }
  function advisorText(i) { return STEPS[i].t(me()); }
  function updateAdvisor(force) {
    const p = me(); let i = 0; while (i < STEPS.length - 1 && STEPS[i].d(p)) i++;
    if (i !== stepIdx || force) { const first = stepIdx < 0; stepIdx = i; say(advisorText(i), first || force); }
  }

  /* ---------- selection ---------- */
  function setSel(ids) { ui.sel = ids.filter(id => S.get(g, id)); ui.selSet = new Set(ui.sel); ui.mode = ''; ui.give = ''; panelSig = ''; }
  function selEnts() { const out = []; let changed = false; for (const id of ui.sel) { const e = S.get(g, id); if (e) out.push(e); else changed = true; } if (changed) { ui.sel = out.map(e => e.id); ui.selSet = new Set(ui.sel); } return out; }
  function myUnits(list) { return list.filter(e => e.k === 'u' && e.o === g.state.human); }
  function seen(e) {
    const rt = g.rt;
    if (e.k === 'u') return g.state.players[e.o].team === me().team || !!rt.vis[(e.y | 0) * rt.W + (e.x | 0)];
    if (e.k === 'b' && g.state.players[e.o].team === me().team) return true;
    return !!rt.explored[e.y * rt.W + e.x];
  }
  function pickAt(sx, sy) {
    const z = view.z; let best = null, bd = 30;
    for (const u of g.rt.units) {
      if (u.dead || !seen(u)) continue;
      const p = R.toScreen(view, u.x, u.y), d = Math.hypot(sx - p[0], sy - (p[1] - 16 * z)) - (u.o === g.state.human ? 4 : 0);
      if (d < bd) { bd = d; best = u; }
    }
    if (best) return best;
    // buildings and trees are tall, so also look a little further down the screen for their footprint
    for (const k of [0, 14, 28, 44]) {
      const w = R.toWorld(view, sx, sy + k * z), x = Math.floor(w[0]), y = Math.floor(w[1]);
      if (x < 0 || y < 0 || x >= g.rt.W || y >= g.rt.H) continue;
      const e = S.get(g, g.rt.occ[y * g.rt.W + x]);
      if (!e || !seen(e)) continue;
      if (e.k === 'b') { const d = D.buildings[e.t], tall = e.t === 'farm' ? 0 : d.w >= 3 || e.t === 'tower' ? 44 : d.w === 2 ? 28 : 14; if (k <= tall) return e; }
      else if (k <= 14 || (e.t === 'tree' && k <= 28)) return e;
    }
    return null;
  }
  function centreOn(x, y) { view.cx = x; view.cy = y; clampView(); }
  function clampView() { view.cx = Math.max(0, Math.min(g.rt.W, view.cx)); view.cy = Math.max(0, Math.min(g.rt.H, view.cy)); }

  function tap(sx, sy) {
    A.unlock();
    const w = R.toWorld(view, sx, sy), now = performance.now() / 1000, human = g.state.human;
    if (ui.place) return movePlace(w[0], w[1], true);
    const e = pickAt(sx, sy), sel = selEnts(), units = myUnits(sel);
    const selB = sel.length === 1 && sel[0].k === 'b' && sel[0].o === human ? sel[0] : null;
    if (units.length) {
      const ids = units.map(u => u.id), wk = units.filter(u => u.t === 'worker').map(u => u.id);
      if (e && e.k === 'u' && e.o === human) return selectUnit(e, now);
      if (e && e.k === 'r') {
        if (wk.length) { S.cmdGather(g, wk, e.id); ping(w, '#ffe680'); A.play('go'); const rest = ids.filter(i => wk.indexOf(i) < 0); if (rest.length) S.cmdMove(g, rest, w[0], w[1], true); return; }
        S.cmdMove(g, ids, w[0], w[1], true); ping(w, '#fff'); A.play('go'); return;
      }
      if (e && e.o != null && S.enemies(g, human, e.o)) { S.cmdAttack(g, ids, e.id); ping(w, '#ff6b5e'); A.play('go'); return; }
      if (e && e.k === 'b' && e.o === human) {
        const def = D.buildings[e.t];
        if (wk.length && (!e.done || e.hp < def.hp)) { S.cmdBuild(g, wk, e.id); ping(w, '#ffd23f'); A.play('go'); return; }
        if (wk.length && e.t === 'farm') { S.cmdFarm(g, [wk[0]], e.id); ping(w, '#ffd23f'); A.play('go'); return; }
        setSel([e.id]); A.play('tap'); return;
      }
      S.cmdMove(g, ids, w[0], w[1], true); ping(w, '#fff'); A.play('go'); return;
    }
    if (selB && selB.done && D.buildings[selB.t].trains && !(e && e.o === human)) {
      if (e && e.k === 'r') { S.setRally(g, selB.id, e.x + 0.5, e.y + 0.5, e.id); toast('New workers from here will gather there.', 'good'); }
      else if (!e) { S.setRally(g, selB.id, w[0], w[1], 0); toast('New units from here will walk to the flag.', 'good'); }
      else { setSel([e.id]); }
      A.play('go'); return;
    }
    if (e) { if (e.k === 'u' && e.o === human) return selectUnit(e, now); setSel([e.id]); A.play('tap'); }
    else setSel([]);
  }
  function selectUnit(e, now) {
    if (now - lastTap.t < 0.4 && lastTap.type === e.t) { // double tap: everyone of that kind on screen
      const ids = g.rt.units.filter(u => !u.dead && u.o === e.o && u.t === e.t && onScreen(u)).map(u => u.id); setSel(ids);
    } else setSel([e.id]);
    lastTap = { t: now, type: e.t }; A.play('tap');
  }
  function onScreen(u) { const p = R.toScreen(view, u.x, u.y); return p[0] > 0 && p[0] < view.w && p[1] > 0 && p[1] < view.h; }
  function ping(w, col) { ui.ping = { x: w[0], y: w[1], t: performance.now() / 1000, col }; }
  function boxSelect(b) {
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    let us = g.rt.units.filter(u => { if (u.dead || u.o !== g.state.human) return false; const p = R.toScreen(view, u.x, u.y); return p[0] >= x0 && p[0] <= x1 && p[1] - 14 * view.z >= y0 && p[1] - 14 * view.z <= y1; });
    if (us.some(S.isSoldier)) us = us.filter(S.isSoldier);
    setSel(us.map(u => u.id)); if (us.length) A.play('tap');
  }

  /* ---------- placing buildings ---------- */
  function startPlace(type) {
    const p = me(), def = D.buildings[type];
    if (def.era > p.era) return fail({ err: 'era' });
    const miss = S.missing(p, D.cost(def, p)); if (miss) return fail({ err: 'res', res: miss });
    const builders = myUnits(selEnts()).filter(u => u.t === 'worker').map(u => u.id);
    const w = R.toWorld(view, view.w / 2, view.h * 0.42);
    ui.place = { type, x: 0, y: 0, ok: false, builders }; ui.mode = '';
    movePlace(w[0], w[1], false);
    $('.le-placebar').hidden = false; $('.le-placebar p').textContent = def.wall ? 'Tap each spot for a piece of ' + def.name + '. Tap Done when you finish.' : 'Tap where the ' + bName(type, p) + ' should go.';
    $('.le-placebar [data-act=placeok]').hidden = !!def.wall; $('.le-placebar [data-act=placecancel]').textContent = def.wall ? 'Done' : 'Cancel';
    $('.le-panel').hidden = true; A.play('tap');
  }
  function movePlace(wx, wy, tapped) {
    const def = D.buildings[ui.place.type];
    ui.place.x = Math.floor(wx - (def.w - 1) / 2); ui.place.y = Math.floor(wy - (def.h - 1) / 2);
    ui.place.ok = S.canPlace(g, g.state.human, ui.place.type, ui.place.x, ui.place.y);
    if (tapped && def.wall) confirmPlace();
  }
  function confirmPlace() {
    const pl = ui.place, def = D.buildings[pl.type];
    const r = S.placeBuilding(g, g.state.human, pl.type, pl.x, pl.y, pl.builders.filter(id => S.get(g, id)));
    if (r.err) return fail(r);
    A.play('place');
    if (!pl.builders.length) toast('Tap a worker, then tap the new building to start work on it.', '');
    if (def.wall) { pl.ok = false; return; }
    endPlace();
  }
  function endPlace() { ui.place = null; $('.le-placebar').hidden = true; panelSig = ''; }

  /* ---------- the bottom panel ---------- */
  function stat(label, v) { return '<span class="s"><em>' + label + '</em>' + v + '</span>'; }
  function panelHTML() {
    const p = me(), sel = selEnts();
    if (ui.place) return '';
    if (ui.mode === 'build') {
      return '<div class="ph"><h3>Build</h3><button class="x" data-act="closebuild" aria-label="Close">×</button></div><div class="grid">' +
        D.buildMenu.map(t => { const d = D.buildings[t], c = D.cost(d, p), locked = d.era > p.era;
          return '<button class="pb' + (locked ? ' locked' : !S.canAfford(p, c) ? ' poor' : '') + '" data-act="place" data-t="' + t + '"><img src="' + R.iconURL('b', t, 0, Math.max(p.era, d.era)) + '" alt=""><span class="n">' + bName(t, p) + '</span><span class="cost">' + (locked ? 'City Era' : costHTML(c, p)) + '</span></button>'; }).join('') + '</div>';
    }
    if (!sel.length) return '';
    const e = sel[0], human = g.state.human;
    const head = (img, name, sub, hp, info) => '<div class="ph">' + (img ? '<img src="' + img + '" alt="">' : '') + '<div class="pt"><h3>' + esc(name) + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + (hp != null ? '<div class="hp"><i style="width:' + Math.round(hp * 100) + '%"></i></div>' : '') + '</div>' +
      (info ? '<button class="i" data-act="info" data-id="' + info + '" aria-label="History Card">i</button>' : '') + '<button class="x" data-act="desel" aria-label="Close">×</button></div>';
    if (e.k === 'u') {
      const d = D.units[e.t], mine = e.o === human, same = sel.every(x => x.t === e.t);
      const hp = sel.reduce((a, x) => a + x.hp / D.units[x.t].hp, 0) / sel.length;
      let sub = same ? (D.strongVs[d.cls] ? 'Strong against: ' + D.strongVs[d.cls] : d.cls === 'worker' ? 'Gathers, builds and repairs' : 'Fast explorer') : sel.length + ' units';
      if (!mine) sub = D.teams[e.o].name + ' team';
      let h = head(R.iconURL('u', e.t, e.o), (sel.length > 1 && same ? sel.length + ' × ' : '') + (same ? d.name : 'Mixed group'), sub, hp, 'u:' + e.t);
      if (mine) {
        h += '<div class="acts">';
        if (sel.some(x => x.t === 'worker')) h += '<button class="le-btn" data-act="buildmenu">Build</button>';
        if (sel.some(x => x.t === 'scout')) h += '<button class="le-btn" data-act="explore">Explore</button>';
        h += '<button class="le-btn plain" data-act="stopunits">Stop</button></div>';
        h += '<p class="hint">' + (sel.some(x => x.t === 'worker') ? 'Tap a tree, bush, rocks or a farm to work there.' : 'Tap the map to walk there. Tap a rival to attack.') + '</p>';
      }
      return h;
    }
    if (e.k === 'r') { const d = D.nodes[e.t]; return head('', d.name, D.resNames[d.res] + ' left: ' + Math.ceil(e.amt), null, null) + '<p class="hint">Tap a worker, then tap this to gather.</p>'; }
    const d = D.buildings[e.t], owner = g.state.players[e.o], mine = e.o === human;
    let h = head(R.iconURL('b', e.t, e.o, owner.era), bName(e.t, owner), mine ? (e.done ? '' : 'Being built: ' + Math.round(e.prog * 100) + '%') : D.teams[e.o].name + ' team', e.hp / d.hp, 'b:' + e.t);
    if (!mine) return h + '<p class="hint">Tap your soldiers, then tap this to attack it.</p>';
    if (!e.done) return h + '<p class="hint">Tap a worker, then tap this building to help build it.</p><div class="acts"><button class="le-btn plain" data-act="demolish">Cancel building</button></div>';
    h += '<div class="grid">';
    for (const id of D.trainList(d, p)) { const u = D.units[id], c = D.cost(u, p), locked = u.era > p.era;
      h += '<button class="pb' + (locked ? ' locked' : !S.canAfford(p, c) ? ' poor' : '') + '" data-act="train" data-t="' + id + '"><img src="' + R.iconURL('u', id, 0) + '" alt=""><span class="n">' + u.name + '</span><span class="cost">' + (locked ? 'City Era' : costHTML(c, p)) + '</span></button>'; }
    for (const id of d.research || []) { const t = D.tech[id], c = D.cost(t, p), have = p.tech[id], busy = g.rt.bldgs.some(b => b.o === p.id && b.q.some(q => q.tech === id));
      h += '<button class="pb tech' + (have || busy ? ' locked' : !S.canAfford(p, c) ? ' poor' : '') + '" data-act="tech" data-t="' + id + '"><span class="n">' + t.name + '</span><span class="d">' + t.desc + '</span><span class="cost">' + (have ? 'Done' : busy ? 'Working…' : costHTML(c, p)) + '</span></button>'; }
    if (e.t === 'gov' && p.era < D.maxEra) { const c = D.eras[p.era + 1].cost, r = S.eraReady(g, p);
      h += '<button class="pb tech era' + (r.ok ? '' : r.why === 'busy' ? ' locked' : ' poor') + '" data-act="era"><span class="n">Advance to ' + D.eras[p.era + 1].name + '</span><span class="d">' + (r.why === 'need' ? 'Needs a Barracks and a Granary' : 'New soldiers and buildings') + '</span><span class="cost">' + (r.why === 'busy' ? 'Working…' : costHTML(c, p)) + '</span></button>'; }
    h += '</div>';
    if (d.market) {
      const T = D.tuning;
      h += '<div class="market"><p>Swap ' + T.marketGive + ' of one thing for ' + T.marketGet + ' of another.</p><div class="mrow"><em>Give</em>' + D.resources.map(r => '<button class="mb' + (ui.give === r ? ' on' : '') + (p.res[r] < T.marketGive ? ' poor' : '') + '" data-act="give" data-r="' + r + '">' + ICON[r] + '</button>').join('') + '</div>' +
        '<div class="mrow"><em>Get</em>' + D.resources.map(r => '<button class="mb' + (!ui.give || ui.give === r ? ' poor' : '') + '" data-act="get" data-r="' + r + '">' + ICON[r] + '</button>').join('') + '</div></div>';
    }
    if (e.q.length) h += '<div class="queue">' + e.q.map((q, i) => '<button class="q" data-act="cancelq" data-i="' + i + '" aria-label="Cancel">' + (q.u ? '<img src="' + R.iconURL('u', q.u, 0) + '" alt="">' : '<span>' + (q.era ? 'Era' : 'Up') + '</span>') + (i === 0 ? '<i class="bar"><b></b></i>' : '') + '</button>').join('') + '<span class="qh">Tap to cancel</span></div>';
    else if (d.trains) h += '<p class="hint">Tap the map to set where new units walk to.</p>';
    else if (d.heal) h += '<p class="hint">Heals your units nearby.</p>';
    else if (e.t === 'farm') h += '<p class="hint">Tap a worker, then tap the farm to grow food here.</p>';
    else if (d.drop && e.t !== 'gov') h += '<p class="hint">Workers bring ' + d.drop.map(r => D.resNames[r].toLowerCase()).join(', ') + ' here.</p>';
    if (e.t !== 'gov' && !e.q.length) h += '<div class="acts"><button class="le-btn plain small" data-act="demolish">Knock down</button></div>';
    return h;
  }
  function updatePanel() {
    const el = $('.le-panel'); if (!el) return;
    const p = me(), sel = selEnts();
    const sig = [ui.mode, ui.place ? 'pl' : '', ui.give, sel.map(e => e.id + (e.k === 'b' ? (e.done ? 'd' : Math.round(e.prog * 20)) + e.q.map(q => q.u || q.tech || 'era').join('.') + Math.round(e.hp / 20) + e.o : Math.round(e.hp / 4))).join(','), p.era, Object.keys(p.tech).join(''),
      D.resources.map(r => Math.floor(p.res[r] / 10)).join('.'), sel.length && sel[0].k === 'r' ? Math.ceil(sel[0].amt / 5) : ''].join('|');
    if (sig !== panelSig) { panelSig = sig; const h = panelHTML(); el.hidden = !h; el.innerHTML = h; ui.rally = null; if (sel.length === 1 && sel[0].k === 'b' && sel[0].o === p.id && sel[0].rx != null) ui.rally = { x: sel[0].rx, y: sel[0].ry }; }
    const bar = el.querySelector('.queue .bar b'); if (bar && sel[0] && sel[0].q && sel[0].q[0]) bar.style.width = Math.round(sel[0].q[0].t / sel[0].q[0].tt * 100) + '%';
  }
  function updateTop() {
    const p = me();
    for (const r of D.resources) $('.le-res[data-r=' + r + '] b').textContent = Math.floor(p.res[r]);
    const pop = $('.le-res[data-r=pop]'); pop.querySelector('b').textContent = p.pop + '/' + p.popCap; pop.classList.toggle('full', p.pop >= p.popCap);
    const era = g.rt.bldgs.find(b => b.o === p.id && b.q.some(q => q.era));
    $('.le-era').textContent = era ? 'City Era in ' + Math.ceil(era.q.find(q => q.era).tt - era.q.find(q => q.era).t) + ' s' : D.eras[p.era].name;
    const t = Math.floor(g.state.time); $('.le-clock').textContent = Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
    const idle = S.idleWorkers(g, p.id).length, ib = $('.le-sb[data-act=idle]'); ib.querySelector('i').textContent = idle; ib.classList.toggle('glow', idle > 0);
    $('.le-sb[data-act=army] i').textContent = S.soldiers(g, p.id).length;
    $('.le-sb[data-act=box]').classList.toggle('on', ui.boxMode);
    if (warn) {
      const left = Math.ceil(warn.until - g.state.time), el = $('.le-warn');
      if (left <= -8) { warn = null; el.hidden = true; }
      else { el.hidden = false; el.querySelector('p').textContent = left > 0 ? D.teams[warn.from].name + ' army is coming! About ' + left + ' seconds away.' : D.teams[warn.from].name + ' army is attacking!';
        const a = R.toScreen(view, warn.x, warn.y); el.querySelector('.arrow').style.transform = 'rotate(' + Math.atan2(a[1] - view.h / 2, a[0] - view.w / 2) + 'rad)'; }
    }
  }

  /* ---------- buttons ---------- */
  function onHud(ev) {
    const b = ev.target.closest('[data-act]'); if (!b || ev.target === cv) return;
    A.unlock(); ev.preventDefault(); act(b.dataset.act, b);
  }
  function onClick(ev) { if (screen === 'play') return; const b = ev.target.closest('[data-act]'); if (b) { A.unlock(); A.play('tap'); act(b.dataset.act, b); } }
  function act(a, b) {
    const human = g ? g.state.human : 0;
    switch (a) {
      // menus
      case 'exit': arcade.exit(); break;
      case 'title': showTitle(); break;
      case 'new': showSetup(); break;
      case 'book': showBook(); break;
      case 'continue': continueMatch(); break;
      case 'go': newMatch(); break;
      case 'set': {
        const k = b.dataset.k, v = b.dataset.v, i = +b.dataset.i;
        if (k === 'count') { while (setup.rivals.length < +v) setup.rivals.push({ nation: ['rom', 'mac', 'grk'][setup.rivals.length % 3], diff: 'recruit' }); setup.rivals.length = +v; }
        else if (k === 'rn') setup.rivals[i].nation = v; else if (k === 'rd') setup.rivals[i].diff = v; else setup[k] = v;
        const sc = root.querySelector('.le-setup'), top = sc ? sc.scrollTop : 0; showSetup(); root.querySelector('.le-setup').scrollTop = top; break;
      }
      // in the match
      case 'pause': setPaused(true); A.play('tap'); break;
      case 'resume': setPaused(false); break;
      case 'toggle': { const k = b.dataset.k; settings[k] = !settings[k]; arcade.store.set('le.settings', JSON.stringify(settings)); A.on = settings.sound; A.speak = settings.speak; g.state.assists.autoGather = settings.autoGather; g.state.assists.warnings = settings.warnings; setPaused(true); break; }
      case 'savequit': saveGame(); showTitle(); break;
      case 'giveup': arcade.store.del('le.save.' + arcade.player.id); showTitle(); break;
      case 'again': showSetup(); break;
      case 'speed': g.state.speed = (g.state.speed + 1) % 3; b.textContent = SPEED_NAMES[g.state.speed]; A.play('tap'); break;
      case 'zoomin': case 'zoomout': { let i = 0; ZOOMS.forEach((z, k) => { if (Math.abs(z - view.z) < Math.abs(ZOOMS[i] - view.z)) i = k; }); i = Math.max(0, Math.min(2, i + (a === 'zoomin' ? 1 : -1))); view.z = ZOOMS[i]; A.play('tap'); break; }
      case 'advisor': { const el = $('.le-advisor'); if (el.classList.contains('min')) { el.classList.remove('min'); A.say(el.querySelector('p').textContent); } else el.classList.add('min'); break; }
      case 'idle': { const list = S.idleWorkers(g, human); if (!list.length) { toast('Every worker is busy. Nice!', 'good'); break; }
        ui.idleI = ((ui.idleI || 0) + 1) % list.length; const u = list[ui.idleI]; setSel([u.id]); centreOn(u.x, u.y); A.play('tap'); break; }
      case 'army': { const list = S.soldiers(g, human); if (!list.length) { toast('You have no soldiers yet. Train some at a Barracks.', ''); break; }
        setSel(list.map(u => u.id)); A.play('unit'); toast('Army ready. Tap where they should go.', 'good'); break; }
      case 'box': ui.boxMode = !ui.boxMode; if (ui.boxMode) toast('Drag a box around your units.', ''); A.play('tap'); break;
      case 'desel': setSel([]); break;
      case 'buildmenu': ui.mode = 'build'; panelSig = ''; A.play('tap'); break;
      case 'closebuild': ui.mode = ''; panelSig = ''; break;
      case 'place': startPlace(b.dataset.t); break;
      case 'placeok': if (ui.place.ok) confirmPlace(); else fail({ err: 'place' }); break;
      case 'placecancel': endPlace(); break;
      case 'stopunits': S.cmdStop(g, ui.sel); A.play('tap'); break;
      case 'explore': S.cmdExplore(g, myUnits(selEnts()).filter(u => u.t === 'scout').map(u => u.id)); toast('Your scout is exploring.', 'good'); A.play('go'); break;
      case 'train': { const r = S.queue(g, ui.sel[0], { u: b.dataset.t }); if (r.err) fail(r.err === 'era' ? { err: 'x' } : r); else { A.play('tap'); panelSig = ''; } break; }
      case 'tech': { const r = S.queue(g, ui.sel[0], { tech: b.dataset.t }); if (r.err) { if (r.err !== 'done') fail(r); } else { A.play('tap'); panelSig = ''; } break; }
      case 'era': { const r = S.queue(g, ui.sel[0], { era: true }); if (r.err) fail(r); else { A.play('done'); toast('Advancing to the City Era. This takes one minute.', 'good'); panelSig = ''; } break; }
      case 'cancelq': S.cancelQueue(g, ui.sel[0], +b.dataset.i); panelSig = ''; A.play('tap'); break;
      case 'demolish': S.demolish(g, ui.sel[0]); setSel([]); A.play('crumble'); break;
      case 'give': ui.give = b.dataset.r; panelSig = ''; A.play('tap'); break;
      case 'get': if (ui.give && S.marketSwap(g, human, ui.give, b.dataset.r)) { A.play('done'); panelSig = ''; } else A.play('no'); break;
      case 'info': showCard(b.dataset.id); break;
      case 'closecard': $('.le-over').hidden = true; paused = false; lastT = performance.now(); break;
      case 'readcard': { const was = A.speak; A.speak = true; A.say(b.dataset.text); A.speak = was; break; }
    }
  }
  function showCard(id) {
    const kind = id[0], t = id.slice(2), p = me(); let name, text, img, stats = '';
    if (kind === 'u') { const d = D.units[t]; name = d.name; text = d.card; img = R.iconURL('u', t, 0);
      stats = stat('Health', d.hp) + stat('Attack', d.atk) + stat('Armor', d.armor) + stat('Reach', d.range) + stat('Speed', d.speed + ' of 5') + (D.strongVs[d.cls] ? stat('Strong against', D.strongVs[d.cls]) : ''); }
    else { const d = D.buildings[t]; name = bName(t, p); text = t === 'gov' ? D.govCards[p.nation] : d.card; img = R.iconURL('b', t, 0, 2); stats = stat('Health', d.hp) + (d.pop ? stat('Room for', d.pop + ' people') : ''); }
    const known = cards.indexOf(id) >= 0;
    paused = true; const o = $('.le-over'); o.hidden = false;
    o.innerHTML = '<div class="le-card hcard"><p class="le-kicker">History Card</p><img src="' + img + '" alt=""><h2>' + esc(name) + '</h2><div class="stats">' + stats + '</div><p class="fact">' + (known ? esc(text) : 'Train or build one of these to unlock its story.') + '</p>' +
      '<div class="le-menu rowm">' + (known ? '<button class="le-btn alt" data-act="readcard" data-text="' + esc(text) + '">Read it to me</button>' : '') + '<button class="le-btn big" data-act="closecard">Close</button></div></div>';
  }
  function showEnd() {
    const p = me(), won = g.state.over.won, st = g.state, mins = st.time / 60;
    arcade.store.del('le.save.' + arcade.player.id);
    const stars = won ? 1 + (mins < 25 ? 1 : 0) + (p.stats.lost < 15 ? 1 : 0) : 0;
    const blds = g.rt.bldgs.filter(b => b.o === p.id && b.done).length, army = S.soldiers(g, p.id).length;
    const score = blds * 20 + army * 10 + Math.round(p.stats.gathered / 10) + p.stats.razed * 30;
    if (won) { unlock('n:' + p.nation); A.play('win'); } else A.play('lose');
    const parade = won ? '<div class="parade">' + g.rt.units.filter(u => u.o === p.id).slice(0, 9).map((u, i) => '<img src="' + R.iconURL('u', u.t, 0) + '" style="animation-delay:' + (i * 0.12) + 's" alt="">').join('') + '</div>' : '';
    const nat = D.nations[p.nation];
    const o = $('.le-over'); o.hidden = false; paused = true;
    o.innerHTML = '<div class="le-card end"><img class="who" src="' + arcade.player.img + '" alt=""><h2>' + (won ? 'Victory, ' + esc(arcade.player.name) + '!' : 'Good try, ' + esc(arcade.player.name) + '!') + '</h2>' +
      (won ? '<p class="starsrow">' + [0, 1, 2].map(i => '<span class="' + (i < stars ? 'on' : '') + '">★</span>').join('') + '</p>' + parade : '<p class="fact">Every great leader lost a battle or two. Tip: ' + D.tips[Math.floor(Math.random() * D.tips.length)] + '</p>') +
      '<div class="stats">' + stat('City', blds + ' buildings') + stat('Army', army + ' soldiers') + stat('Gathered', p.stats.gathered) + stat('Rival buildings taken', p.stats.razed) + stat('Score', score) + stat('Time', Math.floor(mins) + ' min') + '</div>' +
      (won ? '<p class="fact"><strong>' + nat.name + '.</strong> ' + nat.card + '</p>' : '') +
      '<div class="le-menu rowm"><button class="le-btn plain" data-act="title">Main menu</button><button class="le-btn big" data-act="again">Play again</button></div></div>';
  }

  /* ---------- sim events ---------- */
  function handleEvents(now) {
    const st = g.state, human = st.human, ev = g.rt.events;
    for (const e of ev) {
      R.addEvent(g, e, now);
      switch (e.type) {
        case 'hit': if (g.rt.vis[(e.y | 0) * g.rt.W + (e.x | 0)]) A.play('clang', 110); break;
        case 'shot': A.play('whoosh', 150); break;
        case 'crumble': A.play('crumble', 300); break;
        case 'trained': if (e.o === human) { A.play('unit', 300); unlock('u:' + e.ut); } break;
        case 'built': if (e.o === human) { A.play('done', 300); unlock('b:' + e.bt); toast(bName(e.bt, me()) + ' is finished.', 'good'); } break;
        case 'researched': if (e.o === human) { A.play('done'); toast(D.tech[e.tech].name + ' is ready.', 'good'); } break;
        case 'era': if (e.o === human) { A.play('win'); toast('Welcome to the City Era! New buildings and soldiers are unlocked.', 'good'); } else toast(D.teams[e.o].name + ' team reached the City Era.', ''); break;
        case 'attacked': if (e.o === human && st.time - lastAttackAlert > 14) { lastAttackAlert = st.time; ui.alerts.push({ x: e.x, y: e.y, t: now }); toast('Your town is under attack!', 'bad'); A.play('horn', 4000); } break;
        case 'warning': if (e.to === human) { warn = { from: e.from, x: e.x, y: e.y, until: st.time + e.eta }; A.play('horn', 3000); say(D.teams[e.from].name + ' team is sending an army. Get your soldiers ready and stand near your towers!'); } break;
        case 'captured': if (e.o === human) toast('You captured a Government Seat!', 'good'); else if (e.from === human) toast('A rival captured your Government Seat!', 'bad'); break;
        case 'defeated': if (e.o !== human) toast(D.teams[e.o].name + ' team has been defeated.', 'good'); break;
      }
    }
    ev.length = 0;
    ui.alerts = ui.alerts.filter(a => now - a.t < 7);
  }

  /* ---------- the loop ---------- */
  function frame(tms) {
    if (!g || screen !== 'play') return;
    raf = requestAnimationFrame(frame);
    const now = tms / 1000, dt = Math.min(0.1, (tms - lastT) / 1000); lastT = tms;
    if (!paused && !g.state.over) {
      acc += dt * SPEEDS[g.state.speed]; let n = 0;
      while (acc >= STEP && n++ < 6) { S.step(g, STEP); acc -= STEP; }
      if (n >= 6) acc = 0;
      handleEvents(now);
      secTimer -= dt; if (secTimer <= 0) { secTimer = 0.25; updateTop(); updatePanel(); updateAdvisor(false); }
      saveTimer -= dt; if (saveTimer <= 0) { saveTimer = D.tuning.autosaveEvery; saveGame(); }
      if (g.state.over) { updateTop(); showEnd(); }
    }
    if (ui.place) ui.place.ok = S.canPlace(g, g.state.human, ui.place.type, ui.place.x, ui.place.y);
    R.draw(c2d, g, view, ui, now);
    miniTimer -= dt; if (miniTimer <= 0) { miniTimer = 0.2; R.drawMini(miniCtx, g, view, mini.width, mini.height, ui, now); }
  }

  /* ---------- touch and mouse ---------- */
  function pos(e) { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function bindInput() {
    pts.clear(); gesture = null;
    cv.addEventListener('pointerdown', e => {
      if (paused) return; A.unlock();
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      const p = pos(e); pts.set(e.pointerId, p);
      if (pts.size === 1) gesture = { sx: p.x, sy: p.y, lx: p.x, ly: p.y, moved: false, t: performance.now(), box: ui.boxMode || e.button === 2 };
      else if (pts.size === 2) { const a = Array.from(pts.values()); gesture.pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), z: view.z }; gesture.moved = true; ui.box = null; }
      e.preventDefault();
    });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !gesture) return;
      const p = pos(e); pts.set(e.pointerId, p);
      if (pts.size >= 2 && gesture.pinch) {
        const a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
        view.z = Math.max(0.38, Math.min(1.6, gesture.pinch.z * d / Math.max(20, gesture.pinch.d))); return;
      }
      if (!gesture.moved && Math.hypot(p.x - gesture.sx, p.y - gesture.sy) > 10) gesture.moved = true;
      if (gesture.moved && !gesture.pinch) {
        if (gesture.box) ui.box = { x0: gesture.sx, y0: gesture.sy, x1: p.x, y1: p.y };
        else { const a = (p.x - gesture.lx) / (R.HW * view.z), b = (p.y - gesture.ly) / (R.HH * view.z); view.cx -= (a + b) / 2; view.cy -= (b - a) / 2; clampView(); }
      }
      gesture.lx = p.x; gesture.ly = p.y;
    });
    const up = e => {
      if (!pts.has(e.pointerId)) return;
      const p = pos(e); pts.delete(e.pointerId);
      if (!gesture) return;
      if (pts.size === 0) {
        if (ui.box) { boxSelect(ui.box); ui.box = null; ui.boxMode = false; }
        else if (!gesture.moved && e.type === 'pointerup' && performance.now() - gesture.t < 700) tap(p.x, p.y);
        gesture = null;
      } else gesture.pinch = null;
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('wheel', e => { e.preventDefault(); view.z = Math.max(0.38, Math.min(1.6, view.z * (e.deltaY > 0 ? 0.9 : 1.1))); }, { passive: false });
    const mm = $('.le-mini');
    const jump = e => { const r = mini.getBoundingClientRect(), w = R.miniToWorld((e.clientX - r.left) * mini.width / r.width, (e.clientY - r.top) * mini.height / r.height, mini.width, mini.height, g.rt.W, g.rt.H); centreOn(w[0], w[1]); };
    mm.addEventListener('pointerdown', e => { mm.dataset.down = '1'; try { mm.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } jump(e); e.stopPropagation(); });
    mm.addEventListener('pointermove', e => { if (mm.dataset.down) jump(e); });
    mm.addEventListener('pointerup', () => { delete mm.dataset.down; }); mm.addEventListener('pointercancel', () => { delete mm.dataset.down; });
  }

  window.ArcadeGames = window.ArcadeGames || {};
  window.ArcadeGames['little-empires'] = { start, stop, debug: () => ({ g, view, ui }) };
})();
