/* Little Empires screens and controls: title, match setup, the in-game buttons and panels,
   touch and mouse input, the advisor, History Cards and the end screen. */
(function () {
  'use strict';
  const LE = window.LE, D = LE.data, S = LE.sim, R = LE.render, A = LE.audio;
  const STEP = 1 / 30, SPEEDS = [0.6, 1, 1.7], SPEED_NAMES = ['Slow', 'Normal', 'Fast'], ZOOMS = [0.5, 0.8, 1.2];
  let root, arcade, g = null, view = null, ui = null, raf = 0, paused = false, acc = 0, lastT = 0, cv, c2d, mini, miniCtx;
  let settings, cards, setup, screen = '', panelSig = '', secTimer = 0, saveTimer = 0, miniTimer = 0, stepIdx = -1, warn = null, lastAttackAlert = -99;
  const pts = new Map(); let gesture = null, lastTap = { t: 0, type: '' };

  const art = n => LE.art.url(n);
  const ICON = {
    food: '<img src="' + art('i_food') + '" alt="">', wood: '<img src="' + art('i_wood') + '" alt="">', gold: '<img src="' + art('i_gold') + '" alt="">',
    iron: '<img src="' + art('i_iron') + '" alt="">', stone: '<img src="' + art('i_stone') + '" alt="">'
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const $ = sel => root.querySelector(sel);
  const me = () => g.state.players[g.state.human];
  function govName(p) { return D.nations[p.nation].govName; }
  const team = o => R.team(o);
  const banner = o => '<img src="' + art(team(o).art) + '" alt="">';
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
    setScreen('load', '<div class="le-screen le-load"><h1 class="forged" style="font-size:44px">Little Empires</h1><div class="well track"><b></b></div><p class="lab">Loading the artwork</p></div>');
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('resize', resize);
    const mine = root;
    LE.art.load(f => { const b = mine.querySelector('.le-load .track b'); if (b) b.style.width = Math.round(f * 100) + '%'; }).then(() => { if (root === mine && screen === 'load') showTitle(); });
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
    setScreen('title', '<div class="le-screen le-title" style="background-image:url(' + art('scene_title') + ')">' +
      '<h1 class="forged">Little<br>Empires</h1><p class="sub">Age of Heroes</p>' +
      '<div class="menu">' +
      (has ? '<button class="le-btn gold big" data-act="continue">▶ Continue</button><button class="le-btn" data-act="new">New match</button>'
        : '<button class="le-btn gold big" data-act="new">▶ Play</button>') +
      '<button class="le-btn" data-act="book">History Book <i>' + cards.length + '</i></button>' +
      '<button class="le-btn" data-act="settings">Settings</button>' +
      '<button class="le-btn small" data-act="exit">‹ Back to the arcade</button></div>' +
      '<div class="leader"><img src="' + arcade.player.img + '" alt=""><span>Leader: <strong>' + esc(arcade.player.name) + '</strong></span></div>' +
      '<p class="foot">Kingdom of Macedon · Roman Republic · Greek city-states · Plays fully offline</p></div>');
  }
  function seg(key, opts, cur, idx, cls) {
    return '<div class="le-seg ' + (cls || '') + '">' + opts.map(o => '<button data-act="set" data-k="' + key + '" data-v="' + o[0] + '"' + (idx != null ? ' data-i="' + idx + '"' : '') + (String(cur) === String(o[0]) ? ' class="on"' : '') + '>' + o[1] + '</button>').join('') + '</div>';
  }
  function toggles() {
    const tg = (k, label) => '<button class="le-tog' + (settings[k] ? ' on' : '') + '" data-act="toggle" data-k="' + k + '"><span>' + label + '</span><b>' + (settings[k] ? 'On' : 'Off') + '</b></button>';
    return tg('sound', 'Sounds') + tg('speak', 'Read the advisor aloud') + tg('autoGather', 'New workers find a job by themselves') + tg('warnings', 'Warn me 30 seconds before an attack');
  }
  function showSettings() {
    setScreen('settings', '<div class="le-screen"><div class="le-head"><button class="le-btn small" data-act="title">‹ Back</button><h2 class="forged">Settings</h2><span class="rule"></span></div>' +
      '<div class="pnl le-modal" style="align-self:center">' + toggles() + '</div></div>');
  }
  function showSetup() {
    const list = [{ nation: setup.nation }].concat(setup.rivals.map(r => ({ nation: r.nation }))); D.assignBanners(list);
    const bimg = k => '<img src="' + art(D.teams[k].art) + '" alt="">';
    const nat = ['grk', 'rom', 'mac'].map(id => { const n = D.nations[id]; return '<button class="le-nation' + (setup.nation === id ? ' on' : '') + '" data-act="set" data-k="nation" data-v="' + id + '">' + bimg(id) +
      '<span class="n">' + n.name + '</span><span class="st">' + n.style + '</span><span class="lv">' + n.level + '</span></button>'; }).join('');
    const riv = setup.rivals.map((r, i) => '<div class="well le-rival"><div class="who">' + bimg(list[i + 1].banner) + '<button class="name" data-act="rivalnation" data-i="' + i + '">' + D.nations[r.nation].name + '<small>tap to change</small></button>' +
      (setup.rivals.length > 1 ? '<button class="rm" data-act="rivalremove" data-i="' + i + '" aria-label="Remove this opponent">×</button>' : '') + '</div>' +
      seg('rd', [['recruit', 'Recruit'], ['soldier', 'Soldier']], r.diff, i) + '</div>').join('');
    const opt = (label, html) => '<div class="le-opt"><span class="lab">' + label + '</span>' + html + '</div>';
    const m = D.maps.thessaly, mine = D.nations[setup.nation];
    setScreen('setup', '<div class="le-screen le-setup"><div class="le-head"><button class="le-btn small" data-act="title">‹ Back</button><h2 class="forged">Match setup</h2><span class="rule"></span></div>' +
      '<div class="le-cols">' +
      '<section class="pnl le-col"><h3 class="sect">Your nation</h3>' + nat + '<div class="well le-note"><span class="lab">Nation bonus</span>' + mine.bonus + '</div></section>' +
      '<section class="pnl le-col"><h3 class="sect">Map</h3><div class="well le-map"><img src="' + art('map_thessaly') + '" alt=""><span class="n">' + m.name + '</span><span class="lv">Beginner</span></div>' +
      '<div class="well le-note"><span class="lab">' + m.name + '</span>' + m.tip + ' ' + m.card + '</div></section>' +
      '<section class="pnl le-col"><h3 class="sect">Opponents</h3>' + riv + (setup.rivals.length < 3 ? '<button class="le-add" data-act="rivaladd">+ Add opponent</button>' : '') +
      opt('Game speed', seg('speed', [[0, 'Slow'], [1, 'Normal'], [2, 'Fast']], setup.speed)) +
      opt('Resources', seg('startRes', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], setup.startRes)) +
      opt('Peace timer', seg('peace', [[0, 'Off'], [300, '5'], [600, '10'], [900, '15 min']], setup.peace)) + '</section></div>' +
      '<div class="pnl le-startbar"><p>' + mine.short + ' · ' + m.name + ' · ' + setup.rivals.length + (setup.rivals.length > 1 ? ' opponents' : ' opponent') + ' · Conquest</p><button class="le-btn gold big" data-act="go">Start match</button></div></div>');
  }
  // The History Book shows each nation's own artwork, whoever is playing right now.
  function cardOwner(nat) { const k = ['grk', 'rom', 'mac'].indexOf(nat); return k < 0 ? 0 : k; }
  function cardList() {
    const list = [];
    for (const id in D.nations) list.push({ id: 'n:' + id, kind: 'Nation', name: D.nations[id].name, text: D.nations[id].card, pic: '<img src="' + art(D.teams[id].art) + '" alt="" style="width:44px;height:55px">' });
    list.push({ id: 'm:thessaly', kind: 'Map', name: D.maps.thessaly.name, text: D.maps.thessaly.card, pic: '<img src="' + art('map_thessaly') + '" alt="" style="width:150px;border-radius:3px">' });
    for (const id in D.units) list.push({ id: 'u:' + id, kind: 'Unit', name: D.units[id].name, text: D.units[id].card, pic: R.icon('u', id, cardOwner(id.slice(0, 3)), 84) });
    for (const id of D.buildMenu) list.push({ id: 'b:' + id, kind: 'Building', name: D.buildings[id].name, text: D.buildings[id].card, pic: R.icon('b', id, 0, 96) });
    return list;
  }
  function showBook() {
    cancelAnimationFrame(raf); raf = 0; g = null;
    R.reset({ state: { players: [{ nation: 'grk' }, { nation: 'rom' }, { nation: 'mac' }] } });
    const list = cardList(), n = list.filter(c => cards.indexOf(c.id) >= 0).length;
    setScreen('book', '<div class="le-screen"><div class="le-head"><button class="le-btn small" data-act="title">‹ Back</button><h2 class="forged">History Book</h2>' +
      '<div class="le-progress">' + n + ' of ' + list.length + ' cards<span class="well track"><b style="width:' + Math.round(n / list.length * 100) + '%"></b></span></div></div>' +
      '<div class="le-cards">' + list.map(c => cards.indexOf(c.id) >= 0 ? '<article class="papyrus le-hc"><span class="k">' + c.kind + '</span><span class="pic">' + c.pic + '</span><h4>' + esc(c.name) + '</h4><p>' + esc(c.text) + '</p></article>'
        : '<article class="le-hc locked"><b>?</b><span>' + c.kind + ' card<br>not found yet</span></article>').join('') + '</div></div>');
  }

  /* ---------- the match ---------- */
  function newMatch() {
    const players = [{ name: arcade.player.name, nation: setup.nation }].concat(setup.rivals.map(r => ({ name: D.nations[r.nation].short, nation: r.nation, isAI: true, diff: r.diff })));
    g = S.newGame({ seed: (Math.random() * 2e9) | 0, players, startRes: setup.startRes, speed: +setup.speed, peace: +setup.peace, assists: { autoGather: settings.autoGather, warnings: settings.warnings } });
    R.reset(g);
    for (const id of ['n:' + setup.nation, 'm:thessaly', 'b:gov', 'u:worker', 'u:scout']) unlock(id);
    enterPlay(true);
  }
  function continueMatch() {
    try { g = S.load(arcade.store.get('le.save.' + arcade.player.id)); } catch (e) { g = null; }
    if (!g) { arcade.store.del('le.save.' + arcade.player.id); return showTitle(); }
    enterPlay(false);
  }
  function enterPlay(fresh) {
    R.reset(g); R.prewarm(g);
    const p = me();
    setScreen('play', '<div class="le-play"><canvas class="le-cv"></canvas>' +
      '<div class="le-top"><div class="le-bar">' + D.resources.map(r => '<div class="le-res" data-r="' + r + '"><span class="tile">' + ICON[r] + '</span><span class="num"><b>0</b><em>' + D.resNames[r] + '</em></span></div>').join('') +
      '<i class="sep"></i><div class="le-res" data-r="pop"><span class="num"><b>0</b><em>Pop</em></span></div><i class="sep"></i><div class="le-era"></div></div><span class="grow"></span>' +
      '<div class="le-seg speed">' + SPEED_NAMES.map((n, i) => '<button data-act="speed" data-v="' + i + '">' + n + '</button>').join('') + '</div>' +
      '<button class="le-hb" data-act="zoomout" aria-label="Zoom out">−</button><button class="le-hb" data-act="zoomin" aria-label="Zoom in">+</button>' +
      '<button class="le-hb pause" data-act="pause" aria-label="Pause"><i></i><i></i></button></div>' +
      '<div class="le-warn" hidden><span class="arrow">➤</span><p></p></div><div class="le-toasts"></div>' +
      '<div class="le-mini"><h4>' + D.maps.thessaly.name + '</h4><div class="well"><canvas width="216" height="125"></canvas></div></div>' +
      '<div class="le-dock"><div class="le-advisor" data-act="advisor"><img src="' + arcade.player.img + '" alt=""><b>Advisor:</b><p></p></div>' +
      '<div class="le-panel" hidden></div><div class="le-placebar" hidden><p></p><button class="le-btn gold small" data-act="placeok">Build here</button><button class="le-btn small" data-act="placecancel">Cancel</button></div></div>' +
      '<div class="le-side"><button class="le-sq box" data-act="box"><div class="face"></div><span>Select area</span></button>' +
      '<button class="le-sq idle" data-act="idle"><div class="face"><img src="' + art('i_idle') + '" alt=""></div><i>0</i><span>Idle worker</span></button>' +
      '<button class="le-sq rally" data-act="army"><div class="face"><img src="' + art('i_rally') + '" alt=""></div><i>0</i><span>Rally army</span></button></div>' +
      '<div class="le-over" hidden></div></div>');
    cv = $('.le-cv'); c2d = cv.getContext('2d'); mini = $('.le-mini canvas'); miniCtx = mini.getContext('2d');
    ui = { sel: [], selSet: new Set(), mode: '', place: null, box: null, boxMode: false, rally: null, ping: null, alerts: [], give: '' };
    const gv = g.rt.bldgs.find(b => b.o === p.id && b.t === 'gov') || { x: p.sx, y: p.sy };
    view = { cx: gv.x + 1.5, cy: gv.y + 1.5, z: ZOOMS[1], w: 100, h: 100, dpr: 1 };
    paused = false; acc = 0; lastT = performance.now(); panelSig = ''; stepIdx = -1; warn = null; secTimer = 0; saveTimer = D.tuning.autosaveEvery; miniTimer = 0;
    resize(); bindInput();
    $('.le-play').addEventListener('pointerdown', onHud);
    setSpeed(g.state.speed);
    if (fresh) say(D.maps.thessaly.tip + ' ' + advisorText(0), true); else updateAdvisor(true);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function setSpeed(v) { g.state.speed = v; root.querySelectorAll('.le-seg.speed button').forEach(b => b.classList.toggle('on', +b.dataset.v === v)); }
  function resize() {
    if (!cv || screen !== 'play') return;
    const r = cv.getBoundingClientRect(); view.dpr = Math.min(2, window.devicePixelRatio || 1); view.w = r.width; view.h = r.height;
    cv.width = Math.round(r.width * view.dpr); cv.height = Math.round(r.height * view.dpr);
  }
  function setPaused(v) {
    paused = v; if (!g || screen !== 'play') return;
    const o = $('.le-over');
    if (!v) { o.hidden = true; lastT = performance.now(); return; }
    o.hidden = false; o.innerHTML = '<div class="pnl le-modal"><h2 class="forged">Paused</h2>' + toggles() +
      '<div class="le-menu"><button class="le-btn gold big" data-act="resume">Keep playing</button><button class="le-btn" data-act="savequit">Save and leave</button><button class="le-btn small" data-act="giveup">Give up this match</button></div></div>';
  }

  /* ---------- little messages ---------- */
  function toast(msg, kind) {
    if (screen !== 'play') return; const box = $('.le-toasts'); if (!box) return;
    if (box.lastChild && box.lastChild.textContent === msg) return;
    const el = document.createElement('div'); el.className = 'le-toast ' + (kind || ''); el.textContent = msg; box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => { if (el.parentNode) el.parentNode.removeChild(el); }, 3200);
  }
  function say(text, quiet) { const b = $('.le-advisor p'); if (!b) return; b.textContent = text; $('.le-advisor').classList.remove('min'); if (!quiet) A.play('card', 500); A.say(text); }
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
  function costHTML(c, p) { return Object.keys(c).map(k => '<span class="c' + (p && p.res[D.costKeys[k]] < c[k] ? ' short' : '') + '">' + ICON[D.costKeys[k]] + c[k] + '</span>').join(''); }
  function panelHTML() {
    const p = me(), sel = selEnts(), human = g.state.human;
    if (ui.place) return '';
    const head = (pic, name, sub, hp, hpText, info) => '<div class="ph"><div class="pic">' + pic + '</div><div class="pt"><h3>' + esc(name) + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') +
      (hp != null ? '<div class="hp"><span><i style="width:' + Math.round(hp * 100) + '%"></i></span>' + hpText + '</div>' : '') + '</div>' +
      (info ? '<button class="i" data-act="info" data-id="' + info + '" aria-label="History Card">i</button>' : '') + '<button class="x" data-act="desel" aria-label="Close">×</button></div>';
    if (ui.mode === 'build') {
      return '<div class="ph"><div class="pt"><h3>Build</h3></div><button class="x" data-act="closebuild" aria-label="Close">×</button></div><div class="grid">' +
        D.buildMenu.map(t => { const d = D.buildings[t], c = D.cost(d, p), locked = d.era > p.era;
          return '<button class="pb' + (locked ? ' locked' : !S.canAfford(p, c) ? ' poor' : '') + '" data-act="place" data-t="' + t + '">' + R.icon('b', t, human, 52) + '<span class="n">' + bName(t, p) + '</span><span class="cost">' + (locked ? 'City Era' : costHTML(c, p)) + '</span></button>'; }).join('') + '</div>';
    }
    if (!sel.length) return '';
    const e = sel[0];
    if (e.k === 'u') {
      const d = D.units[e.t], mine = e.o === human, same = sel.every(x => x.t === e.t);
      const hp = sel.reduce((a, x) => a + x.hp / D.units[x.t].hp, 0) / sel.length;
      let sub = same ? (D.strongVs[d.cls] ? 'Strong against: ' + D.strongVs[d.cls] : d.cls === 'worker' ? 'Gathers, builds and repairs' : 'Fast explorer') : sel.length + ' units';
      if (!mine) sub = team(e.o).name + ' team';
      let h = head(R.icon('u', e.t, e.o, 76), (sel.length > 1 && same ? sel.length + ' × ' : '') + (same ? d.name : 'Mixed group'), sub, hp, sel.length === 1 ? Math.ceil(e.hp) + ' / ' + d.hp : '', 'u:' + e.t);
      if (mine) {
        h += '<div class="acts">';
        if (sel.some(x => x.t === 'worker')) h += '<button class="le-btn gold small" data-act="buildmenu">Build</button>';
        if (sel.some(x => x.t === 'scout')) h += '<button class="le-btn gold small" data-act="explore">Explore</button>';
        h += '<button class="le-btn small" data-act="stopunits">Stop</button></div>';
        h += '<p class="hint">' + (sel.some(x => x.t === 'worker') ? 'Tap a tree, bush, rocks or a farm to work there.' : 'Tap the map to walk there. Tap a rival to attack.') + '</p>';
      }
      return h;
    }
    if (e.k === 'r') { const d = D.nodes[e.t]; return head(ICON[d.res].replace('<img', '<img style="width:52px;height:52px"'), d.name, D.resNames[d.res] + ' left: ' + Math.ceil(e.amt), null, '', null) + '<p class="hint">Tap a worker, then tap this to gather.</p>'; }
    const d = D.buildings[e.t], owner = g.state.players[e.o], mine = e.o === human;
    let h = head(R.icon('b', e.t, e.o, 76), bName(e.t, owner), mine ? (e.done ? '' : 'Being built: ' + Math.round(e.prog * 100) + '%') : team(e.o).name + ' team', e.hp / d.hp, Math.ceil(e.hp) + ' / ' + d.hp, 'b:' + e.t);
    if (!mine) return h + '<p class="hint">Tap your soldiers, then tap this to attack it.</p>';
    if (!e.done) return h + '<p class="hint">Tap a worker, then tap this building to help build it.</p><div class="acts"><button class="le-btn small" data-act="demolish">Cancel building</button></div>';
    h += '<div class="grid">';
    for (const id of D.trainList(d, p)) { const u = D.units[id], c = D.cost(u, p), locked = u.era > p.era;
      h += '<button class="pb' + (locked ? ' locked' : !S.canAfford(p, c) ? ' poor' : '') + '" data-act="train" data-t="' + id + '">' + R.icon('u', id, human, 52) + '<span class="n">' + u.name + '</span><span class="cost">' + (locked ? 'City Era' : costHTML(c, p)) + '</span></button>'; }
    for (const id of d.research || []) { const t = D.tech[id], c = D.cost(t, p), have = p.tech[id], busy = g.rt.bldgs.some(b => b.o === p.id && b.q.some(q => q.tech === id));
      h += '<button class="pb tech' + (have || busy ? ' locked' : !S.canAfford(p, c) ? ' poor' : '') + '" data-act="tech" data-t="' + id + '"><span class="n">' + t.name + '</span><span class="d">' + t.desc + '</span><span class="cost">' + (have ? 'Done' : busy ? 'Working…' : costHTML(c, p)) + '</span></button>'; }
    if (e.t === 'gov' && p.era < D.maxEra) { const c = D.eras[p.era + 1].cost, r = S.eraReady(g, p);
      h += '<button class="pb tech era' + (r.ok ? '' : r.why === 'busy' ? ' locked' : ' poor') + '" data-act="era"><span class="n">Advance to ' + D.eras[p.era + 1].name + '</span><span class="d">' + (r.why === 'need' ? 'Needs a Barracks and a Granary' : 'New soldiers and buildings') + '</span><span class="cost">' + (r.why === 'busy' ? 'Working…' : costHTML(c, p)) + '</span></button>'; }
    h += '</div>';
    if (d.market) {
      const T = D.tuning;
      h += '<div class="market"><p>Swap ' + T.marketGive + ' of one thing for ' + T.marketGet + ' of another.</p><div class="mrow"><em>Give</em>' + D.resources.map(r => '<button class="mb' + (ui.give === r ? ' on' : '') + (p.res[r] < T.marketGive ? ' poor' : '') + '" data-act="give" data-r="' + r + '" aria-label="Give ' + r + '">' + ICON[r] + '</button>').join('') + '</div>' +
        '<div class="mrow"><em>Get</em>' + D.resources.map(r => '<button class="mb' + (!ui.give || ui.give === r ? ' poor' : '') + '" data-act="get" data-r="' + r + '" aria-label="Get ' + r + '">' + ICON[r] + '</button>').join('') + '</div></div>';
    }
    if (e.q.length) h += '<div class="queue"><span class="lab">Training:</span>' + e.q.map((q, i) => '<button class="q" data-act="cancelq" data-i="' + i + '" aria-label="Cancel">' + (q.u ? R.icon('u', q.u, human, 46) : '<span>' + (q.era ? 'Era' : 'Up') + '</span>') + (i === 0 ? '<i class="bar"><b></b></i>' : '') + '</button>').join('') + '<span class="hint">Tap one to cancel</span></div>';
    else if (d.trains) h += '<p class="hint">Tap the map to set where new units walk to.</p>';
    else if (d.heal) h += '<p class="hint">Heals your units nearby.</p>';
    else if (e.t === 'farm') h += '<p class="hint">Tap a worker, then tap the farm to grow food here.</p>';
    else if (d.drop && e.t !== 'gov') h += '<p class="hint">Workers bring ' + d.drop.map(r => D.resNames[r].toLowerCase()).join(', ') + ' here.</p>';
    if (e.t !== 'gov' && !e.q.length) h += '<div class="acts"><button class="le-btn small" data-act="demolish">Knock down</button></div>';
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
    const pop = $('.le-res[data-r=pop]'); pop.querySelector('b').textContent = p.pop + ' / ' + p.popCap; pop.classList.toggle('full', p.pop >= p.popCap);
    const era = g.rt.bldgs.find(b => b.o === p.id && b.q.some(q => q.era));
    $('.le-era').textContent = era ? 'City Era in ' + Math.ceil(era.q.find(q => q.era).tt - era.q.find(q => q.era).t) + ' s' : D.eras[p.era].name;
    const idle = S.idleWorkers(g, p.id).length, ib = $('.le-sq.idle'); ib.querySelector('i').textContent = idle; ib.classList.toggle('glow', idle > 0);
    $('.le-sq.rally i').textContent = S.soldiers(g, p.id).length;
    $('.le-sq.box').classList.toggle('on', ui.boxMode);
    if (warn) {
      const left = Math.ceil(warn.until - g.state.time), el = $('.le-warn');
      if (left <= -8) { warn = null; el.hidden = true; }
      else { el.hidden = false; el.querySelector('p').textContent = left > 0 ? team(warn.from).name + ' army is coming! About ' + left + ' seconds away.' : team(warn.from).name + ' army is attacking!';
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
      case 'settings': showSettings(); break;
      case 'rivaladd': if (setup.rivals.length < 3) setup.rivals.push({ nation: ['rom', 'mac', 'grk'][setup.rivals.length % 3], diff: 'recruit' }); showSetup(); break;
      case 'rivalremove': setup.rivals.splice(+b.dataset.i, 1); showSetup(); break;
      case 'rivalnation': { const r = setup.rivals[+b.dataset.i], o = ['grk', 'rom', 'mac']; r.nation = o[(o.indexOf(r.nation) + 1) % 3]; showSetup(); break; }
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
      case 'toggle': { const k = b.dataset.k; settings[k] = !settings[k]; arcade.store.set('le.settings', JSON.stringify(settings)); A.on = settings.sound; A.speak = settings.speak; if (g) { g.state.assists.autoGather = settings.autoGather; g.state.assists.warnings = settings.warnings; setPaused(true); } else showSettings(); break; }
      case 'savequit': saveGame(); showTitle(); break;
      case 'giveup': arcade.store.del('le.save.' + arcade.player.id); showTitle(); break;
      case 'again': showSetup(); break;
      case 'speed': setSpeed(+b.dataset.v); A.play('tap'); break;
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
    const kind = id[0], t = id.slice(2), p = me(), human = g.state.human; let name, text, pic, stats = '';
    if (kind === 'u') { const d = D.units[t]; name = d.name; text = d.card; pic = R.icon('u', t, human, 120);
      stats = stat('Health', d.hp) + stat('Attack', d.atk) + stat('Armor', d.armor) + stat('Reach', d.range) + stat('Speed', d.speed + ' of 5') + (D.strongVs[d.cls] ? stat('Strong against', D.strongVs[d.cls]) : ''); }
    else { const d = D.buildings[t]; name = bName(t, p); text = t === 'gov' ? D.govCards[p.nation] : d.card; pic = R.icon('b', t, human, 150); stats = stat('Health', d.hp) + (d.pop ? stat('Room for', d.pop + ' people') : ''); }
    const known = cards.indexOf(id) >= 0;
    paused = true; const o = $('.le-over'); o.hidden = false;
    o.innerHTML = '<div style="display:flex;flex-direction:column;gap:16px;align-items:center"><article class="papyrus hcard"><span class="k">History Card</span><span class="pic">' + pic + '</span><h4>' + esc(name) + '</h4><div class="stats">' + stats + '</div><p>' + (known ? esc(text) : 'Train or build one of these to unlock its story.') + '</p></article>' +
      '<div class="le-menu rowm">' + (known ? '<button class="le-btn" data-act="readcard" data-text="' + esc(text) + '">Read it to me</button>' : '') + '<button class="le-btn gold" data-act="closecard">Close</button></div></div>';
  }
  function showEnd() {
    const p = me(), won = g.state.over.won, st = g.state, mins = st.time / 60, nat = D.nations[p.nation];
    arcade.store.del('le.save.' + arcade.player.id);
    const stars = won ? 1 + (mins < 25 ? 1 : 0) + (p.stats.lost < 15 ? 1 : 0) : 0;
    const blds = g.rt.bldgs.filter(b => b.o === p.id && b.done).length, army = S.soldiers(g, p.id).length;
    const sc = [['City size', blds * 20], ['Army', army * 10], ['Resources gathered', Math.round(p.stats.gathered / 10)], ['Enemy buildings captured', p.stats.razed * 30]];
    const total = sc.reduce((a, r) => a + r[1], 0), fmt = n => n.toLocaleString('en-US');
    if (won) { unlock('n:' + p.nation); A.play('win'); } else A.play('lose');
    const o = $('.le-over'); o.hidden = false; paused = true;
    o.innerHTML = '<div class="le-end' + (won ? '' : ' lost') + '" style="background-image:url(' + art('scene_victory') + ')">' +
      '<p class="kick">Conquest · ' + D.maps.thessaly.name + ' · ' + Math.floor(mins) + ' min</p><h2 class="forged">' + (won ? 'Victory' : 'Defeat') + '</h2>' +
      (won ? '<div class="starsrow" aria-label="' + stars + ' of 3 stars">' + [0, 1, 2].map(i => '<span class="' + (i < stars ? 'on' : '') + '">★</span>').join('') + '</div>' : '') +
      '<div class="two"><div class="pnl score"><h3 class="sect">Score</h3>' + sc.map(r => '<div class="row"><span>' + r[0] + '</span><b>' + fmt(r[1]) + '</b></div>').join('') + '<div class="total"><span class="lab">Total</span><b>' + fmt(total) + '</b></div></div>' +
      '<article class="papyrus">' + (won ? '<span class="k">History Card</span><h4>' + nat.name + '</h4><p>' + nat.card + '</p>'
        : '<span class="k">Advice for next time</span><h4>Good try, ' + esc(arcade.player.name) + '</h4><p>Every great leader lost a battle or two. ' + D.tips[Math.floor(Math.random() * D.tips.length)] + '</p>') + '</article></div>' +
      '<div class="le-menu rowm"><button class="le-btn gold big" data-act="again">Play again</button><button class="le-btn" data-act="book">History Book</button><button class="le-btn" data-act="title">Main menu</button></div></div>';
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
        case 'era': if (e.o === human) { A.play('win'); toast('Welcome to the City Era! New buildings and soldiers are unlocked.', 'good'); } else toast(team(e.o).name + ' team reached the City Era.', ''); break;
        case 'attacked': if (e.o === human && st.time - lastAttackAlert > 14) { lastAttackAlert = st.time; ui.alerts.push({ x: e.x, y: e.y, t: now }); toast('Your town is under attack!', 'bad'); A.play('horn', 4000); } break;
        case 'warning': if (e.to === human) { warn = { from: e.from, x: e.x, y: e.y, until: st.time + e.eta }; A.play('horn', 3000); say(team(e.from).name + ' team is sending an army. Get your soldiers ready and stand near your towers!'); } break;
        case 'captured': if (e.o === human) toast('You captured a Government Seat!', 'good'); else if (e.from === human) toast('A rival captured your Government Seat!', 'bad'); break;
        case 'defeated': if (e.o !== human) toast(team(e.o).name + ' team has been defeated.', 'good'); break;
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
    }
    if (g.state.over && !ui.ended) { ui.ended = true; updateTop(); showEnd(); }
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
