/* Little Empires screens and controls: title, match setup, the in-game buttons and panels,
   touch and mouse input, the advisor, History Cards and the end screen. */
(function () {
  'use strict';
  const LE = window.LE, D = LE.data, S = LE.sim, R = LE.render, A = LE.audio;
  const STEP = 1 / 30, SPEEDS = [0.6, 1, 1.7], SPEED_NAMES = ['Slow', 'Normal', 'Fast'], ZOOMS = [0.5, 0.8, 1.2];
  let root, arcade, g = null, view = null, ui = null, raf = 0, paused = false, acc = 0, lastT = 0, cv, c2d, mini, miniCtx;
  let panelAbout = '', panelTouch = false;
  let learned = [], lesson = null, lessonAt = 0, lessonTick = 0;
  let settings, cards, setup, screen = '', panelSig = '', secTimer = 0, saveTimer = 0, miniTimer = 0, stepIdx = -1, warn = null, lastAttackAlert = -99;
  const pts = new Map(); let gesture = null, lastTap = { t: 0, type: '' };

  const ICON = {
    food: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 46V20" stroke="#B8862F" stroke-width="3"/><g fill="url(#le-grain)"><path d="M24 2L29 10L24 18L19 10Z"/><path d="M13 12L21 15L22 24L14 21Z"/><path d="M13 25L21 28L22 37L14 34Z"/></g><g fill="#B8862F"><path d="M35 12L27 15L26 24L34 21Z"/><path d="M35 25L27 28L26 37L34 34Z"/></g></svg>',
    wood: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="9" width="34" height="13" fill="url(#le-log)"/><circle cx="38" cy="15.5" r="6.5" fill="url(#le-ring)"/><circle cx="38" cy="15.5" r="2.5" fill="#8A5A2E"/><rect x="10" y="27" width="34" height="13" fill="url(#le-log)"/><circle cx="10" cy="33.5" r="6.5" fill="url(#le-ring)"/><circle cx="10" cy="33.5" r="2.5" fill="#6E4522"/></svg>',
    gold: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="url(#le-gold)"/><path d="M24 6A18 18 0 0 1 24 42Z" fill="#7C5519" fill-opacity=".35"/><circle cx="24" cy="24" r="11" fill="#F0C75E"/><path d="M24 13A11 11 0 0 1 24 35Z" fill="#E0A82E"/><ellipse cx="17" cy="15" rx="4" ry="2.4" fill="#fff" fill-opacity=".6"/></svg>',
    iron: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M13 22L17 8H31L35 22Z" fill="url(#le-iron)"/><path d="M24 8H31L35 22H24Z" fill="#6F81A3"/><path d="M2 41L6 27H20L24 41Z" fill="url(#le-iron)"/><path d="M13 27H20L24 41H13Z" fill="#5B6B8C"/><path d="M24 41L28 27H42L46 41Z" fill="url(#le-iron)"/><path d="M35 27H42L46 41H35Z" fill="#5B6B8C"/></svg>',
    stone: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 31L12 11L30 6L44 20L40 40L14 43Z" fill="#B9BEC8"/><path d="M12 11L24 24L14 43L5 31Z" fill="url(#le-rockL)"/><path d="M24 24L44 20L40 40L14 43Z" fill="url(#le-rockR)"/><path d="M12 11L30 6L44 20L24 24Z" fill="url(#le-rockT)"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="5,2 22,12 5,22" fill="#2A1C06"/><polygon points="5,2 22,12 5,12" fill="#FFF0C8" opacity=".18"/></svg>',
    scroll: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="5" width="14" height="14" fill="#DCC690"/><rect x="8" y="8.5" width="8" height="1.3" fill="#5A3E18" opacity=".7"/><rect x="8" y="11.5" width="8" height="1.3" fill="#5A3E18" opacity=".7"/><rect x="8" y="14.5" width="5" height="1.3" fill="#5A3E18" opacity=".7"/><rect x="3" y="2" width="18" height="4" rx="2" fill="url(#le-metal)"/><rect x="3" y="18" width="18" height="4" rx="2" fill="url(#le-metal)"/></svg>',
    book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1 7L12 9L23 7V21L12 23L1 21Z" fill="url(#le-metal)"/><path d="M2 5Q7 3.6 12 6.2V21Q7 18.6 2 19.6Z" fill="#EADDB6"/><path d="M12 6.2Q17 3.6 22 5V19.6Q17 18.6 12 21Z" fill="#CDBB8A"/><path d="M4 8Q7 7.2 10 8.4M4 11Q7 10.2 10 11.4M4 14Q7 13.2 10 14.4M14 8.4Q17 7.2 20 8M14 11.4Q17 10.2 20 11M14 14.4Q17 13.2 20 14" fill="none" stroke="#6A4E22" stroke-width=".9" opacity=".6"/></svg>',
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4L7 12L15 20" fill="none" stroke="#E3B866" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    horn: '<svg viewBox="0 0 32 28" aria-hidden="true"><path d="M3 11L13 9L28 2V26L13 19L3 17Z" fill="url(#le-metal)"/><path d="M13 9L28 2V26L13 19Z" fill="#7C5519" fill-opacity=".35"/><rect x="1" y="10" width="4" height="8" fill="#8C6420"/><rect x="8" y="18" width="4" height="8" fill="url(#le-crimson)"/></svg>',
    pick: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M9.5 42L27.5 15L30.5 17L12.5 44Z" fill="url(#le-haft)"/><path d="M8.6 41.4L12.8 44.2L11.2 46.6L7 43.8Z" fill="#3E2610"/><path d="M13 5.4Q34 .6 46.6 27Q31.4 12.8 13 5.4Z" fill="url(#le-iron)"/><path d="M13 5.4Q31.4 12.8 46.6 27Q33 17.6 13 5.4Z" fill="#3E4A60"/><path d="M16 5.2Q32 3 42.6 19.4" stroke="#fff" stroke-opacity=".85" stroke-width="1.1" fill="none" stroke-linecap="round"/><path d="M26.2 11.4L32.6 15.2L30.6 18.8L24.2 15Z" fill="url(#le-metal)"/></svg>',
    flag: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="10" y="4" width="4" height="42" fill="#EDE6D6"/><path d="M14 7H42L35 17L42 27H14Z" fill="#EDE6D6"/><path d="M28 7H42L35 17L42 27H28Z" fill="#9AA3B5" fill-opacity=".45"/></svg>',
    area: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="9" width="34" height="30" rx="2" fill="rgba(227,184,102,.15)" stroke="#E3B866" stroke-width="3" stroke-dasharray="7 5"/><circle cx="19" cy="22" r="3.5" fill="#EDE6D6"/><circle cx="30" cy="22" r="3.5" fill="#EDE6D6"/><circle cx="24.5" cy="31" r="3.5" fill="#EDE6D6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11V8a5 5 0 0 1 10 0v3" fill="none" stroke="#9AA3B5" stroke-width="2.4"/><rect x="4.5" y="10.5" width="15" height="11" rx="2" fill="url(#le-metal)"/><circle cx="12" cy="15.5" r="1.8" fill="#2A1C06"/></svg>',
    say: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3z" fill="#2A1C06"/><path d="M16 8q3 4 0 8M18.5 5.5q5.5 6.5 0 13" fill="none" stroke="#2A1C06" stroke-width="2" stroke-linecap="round"/></svg>'
  };
  // Gradients the little icons and banners share. They sit once beside the game, out of sight.
  const DEFS = '<svg class="le-defs" aria-hidden="true" width="0" height="0"><defs>' +
    '<linearGradient id="le-grain" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBE29A"/><stop offset=".5" stop-color="#E0A82E"/><stop offset="1" stop-color="#A87A2C"/></linearGradient>' +
    '<linearGradient id="le-log" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B9844E"/><stop offset=".5" stop-color="#8A5A2E"/><stop offset="1" stop-color="#4A2E15"/></linearGradient>' +
    '<radialGradient id="le-ring" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#F6D3A0"/><stop offset="1" stop-color="#B07A45"/></radialGradient>' +
    '<radialGradient id="le-gold" cx=".3" cy=".3" r=".8"><stop offset="0" stop-color="#FFF6C0"/><stop offset=".3" stop-color="#F0C75E"/><stop offset=".7" stop-color="#C8963E"/><stop offset="1" stop-color="#7C5519"/></radialGradient>' +
    '<linearGradient id="le-iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F4F6FA"/><stop offset=".5" stop-color="#9AA3B5"/><stop offset="1" stop-color="#4E5C78"/></linearGradient>' +
    '<linearGradient id="le-rockL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B9BFC9"/><stop offset="1" stop-color="#7C828E"/></linearGradient>' +
    '<linearGradient id="le-rockR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6F7480"/><stop offset="1" stop-color="#40444C"/></linearGradient>' +
    '<linearGradient id="le-rockT" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D3D8E0"/><stop offset="1" stop-color="#9EA4AE"/></linearGradient>' +
    '<linearGradient id="le-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F3D48A"/><stop offset=".38" stop-color="#D4A44B"/><stop offset=".62" stop-color="#A87A2C"/><stop offset="1" stop-color="#7C5519"/></linearGradient>' +
    '<linearGradient id="le-crimson" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E0685B"/><stop offset=".45" stop-color="#B5352A"/><stop offset="1" stop-color="#7A1F17"/></linearGradient>' +
    '<linearGradient id="le-haft" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5A3A1C"/><stop offset=".4" stop-color="#C08850"/><stop offset="1" stop-color="#4A2E15"/></linearGradient>' +
    '<linearGradient id="le-pole" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F6D98C"/><stop offset=".5" stop-color="#C8963E"/><stop offset="1" stop-color="#6E4A14"/></linearGradient>' +
    '<linearGradient id="le-fold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity=".22"/><stop offset=".8" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>' +
    '<radialGradient id="le-dome" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".6" stop-color="#E4DCC8"/><stop offset="1" stop-color="#8F8872"/></radialGradient>' +
    '</defs></svg>';
  const STAR16 = '40,16 44.2,29.8 57,23 50.2,35.8 64,40 50.2,44.2 57,57 44.2,50.2 40,64 35.8,50.2 23,57 29.8,44.2 16,40 29.8,35.8 23,23 35.8,29.8';
  // A team's hanging banner: colour plus shape.
  function banner(t, w) {
    const c = t.color;
    const mark = t.shape === 'circle' ? '<circle cx="41" cy="42" r="19" opacity=".3"/><circle cx="40" cy="40" r="19" fill="url(#le-dome)"/><circle cx="40" cy="40" r="12" fill="none" stroke="' + c + '" stroke-width="4"/>'
      : t.shape === 'square' ? '<rect x="23" y="24" width="36" height="36" rx="2" opacity=".3"/><rect x="22" y="22" width="36" height="36" rx="2" fill="url(#le-dome)"/><path d="M33 49a10 10 0 1 1 14 0" fill="none" stroke="' + c + '" stroke-width="4"/>'
      : t.shape === 'star' ? '<polygon points="' + STAR16 + '" fill="#FFF3D0" opacity=".5" transform="translate(1 2)"/><polygon points="' + STAR16 + '" fill="#12151C"/><circle cx="40" cy="40" r="5" fill="url(#le-gold)"/>'
      : '<polygon points="41,22 63,60 19,60" opacity=".3"/><polygon points="40,20 62,58 18,58" fill="url(#le-dome)"/>';
    return '<svg class="ban" role="img" aria-label="' + t.name + ' banner with a ' + t.shape + '" viewBox="0 0 80 90" style="width:' + w + 'px;height:' + Math.round(w * 1.125) + 'px"><path d="M10 7H70V86L40 71L10 86Z" fill="' + c + '"/><path d="M10 7H70V86L40 71L10 86Z" fill="url(#le-fold)"/>' + mark +
      '<rect x="4" y="2" width="72" height="8" rx="4" fill="url(#le-pole)"/><circle cx="4" cy="6" r="5" fill="url(#le-gold)"/><circle cx="76" cy="6" r="5" fill="url(#le-gold)"/></svg>';
  }
  function chip(t) {
    const m = t.shape === 'circle' ? '<circle cx="9" cy="9" r="7"' : t.shape === 'square' ? '<rect x="2.5" y="2.5" width="13" height="13" rx="1.5"' : t.shape === 'star' ? '<polygon transform="translate(-4.5 -4.5) scale(.3375)" points="' + STAR16 + '"' : '<polygon points="9,2 16.5,15.5 1.5,15.5"';
    return '<svg class="chip" viewBox="0 0 18 18" aria-hidden="true">' + m + ' fill="' + t.color + '" stroke="' + t.dark + '" stroke-width="1"/></svg>';
  }
  const natTeam = id => Object.assign({ nation: id }, D.palette[D.nationColour[id]]);
  const ART = 'games/little-empires/art/';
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
    toast('New History Card! It will open in a moment.', 'good'); A.play('card', 800);
  }

  /* ---------- History Card lessons ----------
     Every card a player collects must be read and its question answered before it counts as learned.
     During a match the game stops for one card at a time, spaced out so play keeps flowing;
     the game only goes on once the question is answered right. */
  const LESSON_GAP = 40;   // game seconds between lessons
  function quizKey(id) { return id === 'b:gov' ? 'gov:' + (g ? me().nation : 'grk') : id; }
  function cardInfo(id) {
    const c = cardList().find(x => x.id === id); if (!c) return null;
    if (id === 'b:gov' && g) { c.text = D.govCards[me().nation]; c.name = govName(me()); }
    return c;
  }
  function nextLesson() { return cards.find(id => learned.indexOf(id) < 0 && LE.quiz && LE.quiz[quizKey(id)] && cardInfo(id)); }
  function openLesson(id) {
    const c = cardInfo(id), q = LE.quiz[quizKey(id)];
    lesson = { id, c, q, step: 'read', tries: 0, wait: Math.max(5, Math.min(12, Math.round(c.text.split(/\s+/).length / 2.5))) };
    paused = true; A.play('card'); drawLesson();
    if (settings.speak) A.say(c.name + '. ' + c.text);
  }
  function drawLesson() {
    const L = lesson, c = L.c, pic = c.ban ? banner(c.ban, 72) : '<img src="' + c.img + '" alt="">';
    const card = '<div class="pcard le-lcard"><span class="k">New History Card · ' + c.kind + '</span><div class="le-lpic">' + pic + '</div><h2>' + esc(c.name) + '</h2><p class="fact">' + esc(c.text) + '</p>' +
      '<button class="le-btn small paper" data-act="lessonread">' + ICON.say + '<span>Read aloud</span></button></div>';
    let side;
    if (L.step === 'read') {
      side = '<div class="le-card box le-quiz"><span class="lab">Read the card</span><p class="le-qtext">Read it carefully. A question about it comes next, and the game goes on when you get it right.</p>' +
        '<button class="le-btn big gold" data-act="lessonready"' + (L.wait > 0 ? ' disabled' : '') + '>' + (L.wait > 0 ? 'Ready in ' + L.wait : 'I read it') + '</button></div>';
    } else if (L.step === 'quiz') {
      if (!L.order) { L.order = [1, 2, 3]; for (let i = 2; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = L.order[i]; L.order[i] = L.order[j]; L.order[j] = t; } }
      side = '<div class="le-card box le-quiz"><span class="lab">Question</span><p class="le-qtext">' + esc(L.q[0]) + '</p><div class="le-ans">' +
        L.order.map(k => '<button class="le-btn" data-act="lessonans" data-k="' + k + '">' + esc(L.q[k]) + '</button>').join('') + '</div>' +
        (L.tries ? '<p class="le-qhint">Not quite. Look at the card again, the answer is in it.</p>' : '') + '</div>';
    } else {
      side = '<div class="le-card box le-quiz right"><span class="lab">Correct!</span><p class="le-qtext">' + esc(L.q[1]) + '. You learned it.</p>' +
        '<p class="le-reward">Reward: +50 food</p><button class="le-btn big gold" data-act="lessondone">Keep playing</button></div>';
    }
    cover('<div class="le-lesson">' + card + side + '</div>', 'lesson');
  }
  function lessonTimer(dt) {   // counts down the "I read it" button, in real seconds
    if (!lesson || lesson.step !== 'read' || lesson.wait <= 0) return;
    lessonTick += dt; if (lessonTick < 1) return; lessonTick -= 1;
    lesson.wait--; const b = root.querySelector('[data-act=lessonready]');
    if (b) { b.disabled = lesson.wait > 0; b.textContent = lesson.wait > 0 ? 'Ready in ' + lesson.wait : 'I read it'; }
  }
  function answer(k) {
    const L = lesson;
    if (+k === 1) {
      L.step = 'done'; learned.push(L.id); arcade.store.set('le.learned.' + arcade.player.id, JSON.stringify(learned));
      me().res.food += 50; A.play('win'); drawLesson();
    } else {
      L.tries++; L.step = 'read'; L.order = null; L.wait = 3; lessonTick = 0; A.play('no'); drawLesson();
    }
  }
  function closeLesson() {
    lesson = null; $('.le-over').hidden = true; paused = false; lastT = performance.now(); lessonAt = g.state.time;
    try { if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) { /* no voice */ }
  }

  /* ---------- start and stop (called by the arcade) ---------- */
  function start(el, ctx) {
    root = el; arcade = ctx;
    settings = Object.assign({ sound: true, speak: false, autoGather: true, warnings: true }, loadJSON('le.settings', {}));
    cards = loadJSON('le.cards.' + ctx.player.id, []);
    learned = loadJSON('le.learned.' + ctx.player.id, []);
    A.on = settings.sound; A.speak = settings.speak;
    setup = { nation: 'grk', rivals: [{ nation: 'rom', diff: 'recruit' }], startRes: 'normal', speed: 1, peace: 0 };
    root.innerHTML = '<div class="le"></div>' + DEFS;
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
    setScreen('title', '<div class="le-title"><img class="bg" src="' + ART + 'title.svg" alt=""><div class="tt">' +
      '<div><h1 class="forged"><span>Little</span><span>Empires</span></h1><p class="le-sub">Age of Heroes</p></div>' +
      '<div class="le-leader"><img src="' + arcade.player.img + '" alt=""><p><span class="lab">Leader</span><strong>' + esc(arcade.player.name) + '</strong></p></div>' +
      '<div class="le-menu">' +
      (has ? '<button class="le-btn big gold" data-act="continue">' + ICON.play + '<span>Continue</span></button>' : '') +
      '<button class="le-btn big' + (has ? '' : ' gold') + '" data-act="new">' + (has ? ICON.scroll : ICON.play) + '<span>' + (has ? 'New match' : 'Play') + '</span></button>' +
      '<button class="le-btn big" data-act="book">' + ICON.book + '<span>History Book</span><i>' + cards.length + '</i></button>' +
      '<button class="le-btn big" data-act="exit">' + ICON.back + '<span>Back to the arcade</span></button></div>' +
      '<p class="le-foot">Kingdom of Macedon · Roman Republic · Greek city-states</p></div>' +
      '<div class="bans">' + ['mac', 'rom', 'grk'].map(n => banner(natTeam(n), 46)).join('') + '</div></div>');
  }
  function seg(key, opts, cur, idx) {
    return '<div class="le-seg">' + opts.map(o => '<button data-act="set" data-k="' + key + '" data-v="' + o[0] + '"' + (idx != null ? ' data-i="' + idx + '"' : '') + (String(cur) === String(o[0]) ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + o[1] + '</button>').join('') + '</div>';
  }
  function showSetup() {
    const teams = D.setTeams([setup.nation].concat(setup.rivals.map(r => r.nation)));
    const nat = Object.keys(D.nations).map(id => { const n = D.nations[id]; return '<button class="le-nation' + (setup.nation === id ? ' on' : '') + '" data-act="set" data-k="nation" data-v="' + id + '" aria-pressed="' + (setup.nation === id) + '">' +
      banner(natTeam(id), 54) + '<span class="tx"><span class="n">' + n.name + '</span><span class="st">' + n.style + '</span><span class="lv">' + n.level + '</span>' + (id === 'grk' ? '<span class="rec">Recommended first nation</span>' : '') + '</span><span class="ck"></span></button>'; }).join('');
    const natOpts = Object.keys(D.nations).map(id => [id, D.nations[id].short]);
    const riv = setup.rivals.map((r, i) => '<div class="le-rival"><div class="who">' + chip(teams[i + 1]) + '<span>' + D.nations[r.nation].name + '</span>' +
      (setup.rivals.length > 1 ? '<button class="x" data-act="set" data-k="del" data-i="' + i + '" aria-label="Remove this opponent">×</button>' : '') + '</div>' +
      seg('rn', natOpts, r.nation, i) + seg('rd', [['recruit', 'Recruit'], ['soldier', 'Soldier']], r.diff, i) + '</div>').join('');
    const opt = (label, html) => '<div class="le-opt"><span class="lab">' + label + '</span>' + html + '</div>';
    const m = D.maps.thessaly, n = setup.rivals.length;
    setScreen('setup', '<div class="le-page le-setup">' +
      '<div class="le-head"><button class="le-btn" data-act="title">' + ICON.back + '<span>Back</span></button><h2 class="forged">Match Setup</h2><span class="rule"></span></div>' +
      '<div class="le-cols">' +
      '<section class="le-col box"><h3 class="sec">Your nation</h3>' + nat + '<div class="le-note well"><span class="lab">Nation bonus</span><span>' + D.nations[setup.nation].bonus + '</span></div></section>' +
      '<section class="le-col box"><h3 class="sec">Map</h3><div class="le-map"><img src="' + ART + 'map-thessaly.svg" alt="A green plain crossed by one river"><div class="n"><span>' + m.name + '</span><span class="le-tag">Beginner</span></div></div>' +
      '<div class="le-note well"><span class="lab">' + m.name + '</span><strong>' + m.tip + '</strong><span class="dim">' + m.card + '</span></div></section>' +
      '<section class="le-col box"><h3 class="sec">Opponents</h3>' + riv + (n < 3 ? '<button class="le-add" data-act="set" data-k="add">+ Add opponent</button>' : '') +
      opt('Game speed', seg('speed', [[0, 'Slow'], [1, 'Normal'], [2, 'Fast']], setup.speed)) +
      opt('Resources', seg('startRes', [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']], setup.startRes)) +
      opt('Peace timer (no rival attacks)', seg('peace', [[0, 'Off'], [300, '5'], [600, '10'], [900, '15 min']], setup.peace)) + '</section></div>' +
      '<div class="le-go box"><div class="sum">' + chip(teams[0]) + '<span>' + D.nations[setup.nation].short + ' · ' + m.name + ' · ' + n + (n === 1 ? ' opponent' : ' opponents') + '</span></div>' +
      '<button class="le-btn big gold" data-act="go">Start match</button></div></div>');
  }
  function cardList() {
    const list = [];
    for (const id in D.nations) list.push({ id: 'n:' + id, kind: 'Nation', name: D.nations[id].name, text: D.nations[id].card, img: '', ban: natTeam(id) });
    list.push({ id: 'm:thessaly', kind: 'Map', name: D.maps.thessaly.name, text: D.maps.thessaly.card, img: ART + 'map-thessaly.svg' });
    for (const id in D.units) list.push({ id: 'u:' + id, kind: 'Unit', name: D.units[id].name, text: D.units[id].card, img: R.iconURL('u', id, -1) });
    for (const id of D.buildMenu) list.push({ id: 'b:' + id, kind: 'Building', name: D.buildings[id].name, text: D.buildings[id].card, img: R.iconURL('b', id, -1) });
    return list;
  }
  function showBook() {
    const list = cardList(), n = list.filter(c => cards.indexOf(c.id) >= 0).length;
    setScreen('book', '<div class="le-page le-book">' +
      '<div class="le-head"><button class="le-btn" data-act="title">' + ICON.back + '<span>Back</span></button><h2 class="forged">History Book</h2>' +
      '<div class="le-count"><span class="lab">' + n + ' of ' + list.length + ' cards</span><span class="le-prog"><i style="width:' + Math.round(n / list.length * 100) + '%"></i></span></div></div>' +
      '<p class="le-foot">Train units, build buildings and win matches to find the rest.</p><div class="le-cards">' +
      list.map(c => cards.indexOf(c.id) >= 0 ? '<article class="le-hc">' + (c.ban ? '<span style="align-self:center">' + banner(c.ban, 64) + '</span>' : '<img src="' + c.img + '" alt="">') + '<span class="k">History Card · ' + c.kind + (learned.indexOf(c.id) >= 0 ? ' · <b class="le-learned">Learned</b>' : ' · <b class="le-due">Question waiting</b>') + '</span><h4>' + esc(c.name) + '</h4><p>' + esc(c.text) + '</p></article>'
        : '<article class="le-hc locked">' + ICON.lock + '<h4>Not found yet</h4></article>').join('') +
      '</div></div>');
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
    D.setTeams(g.state.players.map(p => p.nation));
    R.reset(); R.preload(g);
    const p = me();
    setScreen('play', '<div class="le-play"><canvas class="le-cv"></canvas>' +
      '<div class="le-top"><div class="le-bar box">' + D.resources.map(r => '<div class="le-res" data-r="' + r + '"><span class="ic">' + ICON[r] + '</span><span><b>0</b><em>' + D.resNames[r] + '</em></span></div>').join('') +
      '<span class="le-div"></span><div class="le-res" data-r="pop"><span><b>0</b><em>Pop</em></span></div><span class="le-div"></span>' +
      '<span class="le-era"></span><button class="le-btn small" data-act="eratop" hidden>Advance</button><span class="le-clock">0:00</span></div>' +
      '<div class="le-ctl"><div class="le-seg le-speed" role="group" aria-label="Game speed">' + SPEED_NAMES.map((n, i) => '<button data-act="setspeed" data-v="' + i + '">' + n + '</button>').join('') + '</div>' +
      '<button class="le-sq" data-act="zoomout" aria-label="Zoom out">−</button><button class="le-sq" data-act="zoomin" aria-label="Zoom in">+</button>' +
      '<button class="le-sq pause" data-act="pause" aria-label="Pause"><span></span><span></span></button></div></div>' +
      '<div class="le-warn" role="alert" hidden>' + ICON.horn + '<p></p><span class="arrow"></span></div><div class="le-toasts"></div>' +
      '<div class="le-mini box"><span class="lab">' + D.maps.thessaly.name + '</span><div class="well"><canvas width="216" height="125"></canvas></div></div>' +
      '<div class="le-dock"><div class="le-advisor box" data-act="advisor"><img src="' + arcade.player.img + '" alt=""><span class="lab">Advisor:</span><p></p></div>' +
      '<div class="le-panel box" hidden></div>' +
      '<div class="le-placebar box" hidden><p></p><button class="le-btn gold" data-act="placeok">Build here</button><button class="le-btn" data-act="placecancel">Cancel</button></div></div>' +
      '<div class="le-side"><button class="le-sb idle" data-act="idle" aria-label="Idle workers"><span class="face">' + ICON.pick + '</span><i>0</i><span>Idle Worker</span></button>' +
      '<button class="le-sb army" data-act="army" aria-label="Rally army"><span class="face">' + ICON.flag + '</span><i>0</i><span>Rally Army</span></button>' +
      '<button class="le-sb sel" data-act="box" aria-label="Select an area"><span class="face">' + ICON.area + '</span><span>Select Area</span></button></div>' +
      '<div class="le-over" hidden></div></div>');
    cv = $('.le-cv'); c2d = cv.getContext('2d'); mini = $('.le-mini canvas'); miniCtx = mini.getContext('2d');
    ui = { sel: [], selSet: new Set(), mode: '', place: null, box: null, boxMode: false, rally: null, ping: null, alerts: [], give: '' };
    const gv = g.rt.bldgs.find(b => b.o === p.id && b.t === 'gov') || { x: p.sx, y: p.sy };
    view = { cx: gv.x + 1.5, cy: gv.y + 1.5, z: ZOOMS[1], w: 100, h: 100, dpr: 1 };
    lesson = null; lessonAt = g.state.time - LESSON_GAP + 6;
    paused = false; acc = 0; lastT = performance.now(); panelSig = ''; stepIdx = -1; warn = null; secTimer = 0; saveTimer = D.tuning.autosaveEvery; miniTimer = 0;
    resize(); bindInput();
    const hud = $('.le-play'); hud.addEventListener('click', onHud);
    const pnl = $('.le-panel');
    pnl.addEventListener('pointerdown', () => { panelTouch = true; });
    const lift = () => { if (panelTouch) { panelTouch = false; panelSig = ''; } };   // redraw anything that changed while the finger was down
    let still = 0;   // a flick keeps scrolling after the finger lifts: wait until it settles
    pnl.addEventListener('scroll', () => { panelTouch = true; clearTimeout(still); still = setTimeout(lift, 350); }, { passive: true });
    pnl.addEventListener('pointerup', () => { clearTimeout(still); still = setTimeout(lift, 350); });
    pnl.addEventListener('pointercancel', () => { clearTimeout(still); still = setTimeout(lift, 350); });
    showSpeed();
    if (fresh) say(D.maps.thessaly.tip + ' ' + advisorText(0), true); else updateAdvisor(true);
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function showSpeed() { root.querySelectorAll('.le-speed button').forEach(b => { const on = +b.dataset.v === g.state.speed; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }
  function cover(html, cls) { const o = $('.le-over'); o.className = 'le-over' + (cls ? ' ' + cls : ''); o.hidden = false; o.innerHTML = html; return o; }
  function resize() {
    if (!cv || screen !== 'play') return;
    const r = cv.getBoundingClientRect(); view.dpr = Math.min(2, window.devicePixelRatio || 1); view.w = r.width; view.h = r.height;
    cv.width = Math.round(r.width * view.dpr); cv.height = Math.round(r.height * view.dpr);
  }
  function setPaused(v) {
    if (lesson) return;
    paused = v; if (!g || screen !== 'play') return;
    const o = $('.le-over');
    if (!v) { o.hidden = true; lastT = performance.now(); return; }
    const tg = (k, label) => '<button class="le-tog' + (settings[k] ? ' on' : '') + '" data-act="toggle" data-k="' + k + '" aria-pressed="' + !!settings[k] + '"><span>' + label + '</span><b>' + (settings[k] ? 'On' : 'Off') + '</b></button>';
    cover('<div class="le-card box"><h2 class="forged">Paused</h2><div class="le-togs">' + tg('sound', 'Sounds') + tg('speak', 'Read the advisor aloud') + tg('autoGather', 'New workers find a job by themselves') + tg('warnings', 'Warn me 30 seconds before an attack') + '</div>' +
      '<div class="le-menu"><button class="le-btn big gold" data-act="resume">Keep playing</button><button class="le-btn" data-act="savequit">Save and leave</button><button class="le-btn" data-act="giveup">Give up this match</button></div></div>');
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
  // The picture of a tree, bush, herd or rock outcrop is taller and wider than the tile it stands on,
  // so resources are picked by where they are drawn on screen, with room for a finger.
  const NODE_BOX = { tree: [26, 78, 12], berry: [30, 44, 14], deer: [34, 50, 12], gold: [64, 56, 34], iron: [64, 56, 34], stone: [64, 56, 34] };   // half-width, height above, depth below
  function pickNode(sx, sy) {
    const z = view.z, rt = g.rt; let best = null, bd = 1e9;
    for (const n of rt.nodes) {
      if (n.dead || !rt.explored[n.y * rt.W + n.x]) continue;
      const d = D.nodes[n.t], b = NODE_BOX[n.t], p = R.toScreen(view, n.x + d.w / 2, n.y + d.h / 2);
      if (Math.abs(sx - p[0]) > b[0] * z + 6 || sy < p[1] - b[1] * z - 6 || sy > p[1] + b[2] * z + 6) continue;
      const dist = Math.hypot(sx - p[0], sy - (p[1] - b[1] * z * 0.35));
      if (dist < bd) { bd = dist; best = n; }
    }
    return best;
  }
  function pickUnit(sx, sy) {
    const z = view.z; let best = null, bd = 30;
    for (const u of g.rt.units) {
      if (u.dead || !seen(u)) continue;
      const p = R.unitScreen(g, view, u), d = Math.hypot(sx - p[0], sy - (p[1] - 16 * z)) - (u.o === g.state.human ? 4 : 0);
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  function pickBuilding(sx, sy) {
    // buildings are tall, so also look a little further down the screen for their footprint
    for (const k of [0, 14, 28, 44]) {
      const w = R.toWorld(view, sx, sy + k * view.z), x = Math.floor(w[0]), y = Math.floor(w[1]);
      if (x < 0 || y < 0 || x >= g.rt.W || y >= g.rt.H) continue;
      const e = S.get(g, g.rt.occ[y * g.rt.W + x]);
      if (!e || e.k !== 'b' || !seen(e)) continue;
      const d = D.buildings[e.t], tall = e.t === 'farm' ? 0 : d.w >= 3 || e.t === 'tower' ? 44 : d.w === 2 ? 28 : 14;
      if (k <= tall) return e;
    }
    return null;
  }
  /* What is under the finger? With workers selected, a job wins over another unit standing on it:
     tapping a berry bush means "gather here", even when a worker is already picking there. */
  function pickAt(sx, sy, workersSelected) {
    if (workersSelected) {
      const n = pickNode(sx, sy); if (n) return n;
      const b = pickBuilding(sx, sy);
      if (b && b.o === g.state.human && (b.t === 'farm' || !b.done || b.hp < D.buildings[b.t].hp)) return b;
    }
    return pickUnit(sx, sy) || pickNode(sx, sy) || pickBuilding(sx, sy);
  }
  function centreOn(x, y) { view.cx = x; view.cy = y; clampView(); }
  function clampView() { view.cx = Math.max(0, Math.min(g.rt.W, view.cx)); view.cy = Math.max(0, Math.min(g.rt.H, view.cy)); }

  function tap(sx, sy) {
    A.unlock();
    const w = R.toWorld(view, sx, sy), now = performance.now() / 1000, human = g.state.human;
    if (ui.place) return movePlace(w[0], w[1], true);
    const sel = selEnts(), units = myUnits(sel), e = pickAt(sx, sy, units.some(u => u.t === 'worker'));
    const selB = sel.length === 1 && sel[0].k === 'b' && sel[0].o === human ? sel[0] : null;
    if (units.length) {
      const ids = units.map(u => u.id), wk = units.filter(u => u.t === 'worker').map(u => u.id);
      if (e && e.k === 'u' && e.o === human) return selectUnit(e, now);
      if (e && e.k === 'r') {
        if (wk.length) { S.cmdGather(g, wk, e.id); ping(w, '#ffe680'); A.play('go'); toast((wk.length > 1 ? wk.length + ' workers are' : 'Worker is') + ' off to gather ' + D.resNames[D.nodes[e.t].res].toLowerCase() + '.', 'good'); const rest = ids.filter(i => wk.indexOf(i) < 0); if (rest.length) S.cmdMove(g, rest, w[0], w[1], true); return; }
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
      return '<div class="ph"><div class="pt"><h3>Build</h3></div><button class="x" data-act="closebuild" aria-label="Close">×</button></div><div class="grid">' +
        D.buildMenu.map(t => { const d = D.buildings[t], c = D.cost(d, p), locked = d.era > p.era;
          return '<button class="pb' + (locked ? ' locked' : !S.canAfford(p, c) ? ' poor' : '') + '" data-act="place" data-t="' + t + '"><img src="' + R.iconURL('b', t, 0) + '" alt=""><span class="n">' + bName(t, p) + '</span><span class="cost">' + (locked ? 'City Era' : costHTML(c, p)) + '</span></button>'; }).join('') + '</div>';
    }
    if (!sel.length) return '';
    const e = sel[0], human = g.state.human;
    const head = (img, name, sub, hp, info) => '<div class="ph">' + (img ? '<span class="pic"><img src="' + img + '" alt=""></span>' : '') + '<div class="pt"><h3>' + esc(name) + '</h3>' + (sub ? '<p>' + sub + '</p>' : '') + (hp != null ? '<div class="hp"><i style="width:' + Math.round(hp * 100) + '%"></i></div>' : '') + '</div>' +
      (info ? '<button class="i" data-act="info" data-id="' + info + '" aria-label="History Card">i</button>' : '') + '<button class="x" data-act="desel" aria-label="Close">×</button></div>';
    if (e.k === 'u') {
      const d = D.units[e.t], mine = e.o === human, same = sel.every(x => x.t === e.t);
      const hp = sel.reduce((a, x) => a + x.hp / D.units[x.t].hp, 0) / sel.length;
      let sub = same ? (D.strongVs[d.cls] ? 'Strong against: ' + D.strongVs[d.cls] : d.cls === 'worker' ? 'Gathers, builds and repairs' : 'Fast explorer') : sel.length + ' units';
      if (!mine) sub = D.teams[e.o].name + ' team';
      let h = head(R.iconURL('u', e.t, e.o), (sel.length > 1 && same ? sel.length + ' × ' : '') + (same ? d.name : 'Mixed group'), sub, hp, 'u:' + e.t);
      if (mine) {
        h += '<div class="acts">';
        if (sel.some(x => x.t === 'worker')) h += '<button class="le-btn gold" data-act="buildmenu">Build</button>';
        if (sel.some(x => x.t === 'scout')) h += '<button class="le-btn" data-act="explore">Explore</button>';
        h += '<button class="le-btn" data-act="stopunits">Stop</button></div>';
        h += '<p class="hint">' + (sel.some(x => x.t === 'worker') ? 'Tap a tree, bush, rocks or a farm to work there.' : 'Tap the map to walk there. Tap a rival to attack.') + '</p>';
      }
      return h;
    }
    if (e.k === 'r') { const d = D.nodes[e.t]; return head('', d.name, D.resNames[d.res] + ' left: ' + Math.ceil(e.amt), null, null) + '<p class="hint">Tap a worker, then tap this to gather.</p>'; }
    const d = D.buildings[e.t], owner = g.state.players[e.o], mine = e.o === human;
    let h = head(R.iconURL('b', e.t, e.o), bName(e.t, owner), mine ? (e.done ? '' : 'Being built: ' + Math.round(e.prog * 100) + '%') : D.teams[e.o].name + ' team', e.hp / d.hp, 'b:' + e.t);
    if (!mine) return h + '<p class="hint">Tap your soldiers, then tap this to attack it.</p>';
    if (!e.done) return h + '<p class="hint">Tap a worker, then tap this building to help build it.</p><div class="acts"><button class="le-btn small" data-act="demolish">Cancel building</button></div>';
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
    if (e.t !== 'gov' && !e.q.length) h += '<div class="acts"><button class="le-btn small" data-act="demolish">Knock down</button></div>';
    return h;
  }
  function updatePanel() {
    const el = $('.le-panel'); if (!el) return;
    const p = me(), sel = selEnts();
    const sig = [ui.mode, ui.place ? 'pl' : '', ui.give, sel.map(e => e.id + (e.k === 'b' ? (e.done ? 'd' : Math.round(e.prog * 20)) + e.q.map(q => q.u || q.tech || 'era').join('.') + Math.round(e.hp / 20) + e.o : Math.round(e.hp / 4))).join(','), p.era, Object.keys(p.tech).join(''),
      D.resources.map(r => Math.floor(p.res[r] / 10)).join('.'), sel.length && sel[0].k === 'r' ? Math.ceil(sel[0].amt / 5) : ''].join('|');
    // what the panel is about: while that stays the same, keep the player's scroll place, and never redraw under a finger
    const about = [ui.mode, ui.place ? 'pl' : '', sel.map(e => e.id).join(',')].join('|');
    if (sig !== panelSig && about === panelAbout && panelTouch) return;
    if (sig !== panelSig) { const keep = about === panelAbout ? el.scrollTop : 0; panelSig = sig; panelAbout = about; const h = panelHTML(); el.hidden = !h; el.innerHTML = h; el.scrollTop = keep; ui.rally = null; if (sel.length === 1 && sel[0].k === 'b' && sel[0].o === p.id && sel[0].rx != null) ui.rally = { x: sel[0].rx, y: sel[0].ry }; }
    const bar = el.querySelector('.queue .bar b'); if (bar && sel[0] && sel[0].q && sel[0].q[0]) bar.style.width = Math.round(sel[0].q[0].t / sel[0].q[0].tt * 100) + '%';
  }
  function updateTop() {
    const p = me();
    for (const r of D.resources) $('.le-res[data-r=' + r + '] b').textContent = Math.floor(p.res[r]);
    const pop = $('.le-res[data-r=pop]'); pop.querySelector('b').textContent = p.pop + ' / ' + p.popCap; pop.classList.toggle('full', p.pop >= p.popCap);
    const era = g.rt.bldgs.find(b => b.o === p.id && b.q.some(q => q.era));
    $('.le-era').textContent = era ? 'City Era in ' + Math.ceil(era.q.find(q => q.era).tt - era.q.find(q => q.era).t) + ' s' : D.eras[p.era].name;
    const adv = $('.le-btn[data-act=eratop]'); adv.hidden = !!era || p.era >= D.maxEra; if (!adv.hidden) adv.classList.toggle('gold', S.eraReady(g, p).ok);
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
    A.unlock(); act(b.dataset.act, b);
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
        if (k === 'add') { if (setup.rivals.length < 3) setup.rivals.push({ nation: ['rom', 'mac', 'grk'][setup.rivals.length % 3], diff: 'recruit' }); }
        else if (k === 'del') { if (setup.rivals.length > 1) setup.rivals.splice(i, 1); }
        else if (k === 'rn') setup.rivals[i].nation = v; else if (k === 'rd') setup.rivals[i].diff = v; else setup[k] = v;
        const sc = root.querySelector('.le-setup'), top = sc ? sc.scrollTop : 0; showSetup(); root.querySelector('.le-setup').scrollTop = top; break;
      }
      // in the match
      case 'pause': setPaused(true); A.play('tap'); break;
      case 'resume': setPaused(false); break;
      case 'lessonread': { const was = A.speak; A.speak = true; A.say(lesson.c.name + '. ' + lesson.c.text); A.speak = was; break; }
      case 'lessonready': if (lesson && lesson.wait <= 0) { lesson.step = 'quiz'; A.play('tap'); drawLesson(); if (settings.speak) A.say(lesson.q[0]); } break;
      case 'lessonans': if (lesson && lesson.step === 'quiz') answer(b.dataset.k); break;
      case 'lessondone': if (lesson) closeLesson(); break;
      case 'toggle': { const k = b.dataset.k; settings[k] = !settings[k]; arcade.store.set('le.settings', JSON.stringify(settings)); A.on = settings.sound; A.speak = settings.speak; g.state.assists.autoGather = settings.autoGather; g.state.assists.warnings = settings.warnings; setPaused(true); break; }
      case 'savequit': saveGame(); showTitle(); break;
      case 'giveup': arcade.store.del('le.save.' + arcade.player.id); showTitle(); break;
      case 'again': showSetup(); break;
      case 'setspeed': { const v = +b.dataset.v; g.state.speed = v === g.state.speed ? (v + 1) % 3 : v; showSpeed(); A.play('tap'); break; } // tapping the lit one steps to the next speed
      case 'eratop': { const gv = g.rt.bldgs.find(x => x.o === human && x.t === 'gov' && x.done && !x.dead); const r = gv ? S.queue(g, gv.id, { era: true }) : { err: 'x' };
        if (r.err) fail(r); else { A.play('done'); toast('Advancing to the City Era. This takes one minute.', 'good'); panelSig = ''; } break; }
      case 'endbook': showBook(); break;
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
    const kind = id[0], t = id.slice(2), p = me(); let name, text, img, of, rows = '', stats = '';
    const row = (l, v) => '<div class="row"><span>' + l + '</span><b>' + v + '</b></div>', eraName = n => (n === 1 ? 'I · ' : 'II · ') + D.eras[n].name.replace(' Era', '');
    if (kind === 'u') { const d = D.units[t]; name = d.name; text = d.card; img = R.iconURL('u', t, 0); of = D.classNames[d.cls];
      rows = row('Built at', bName(d.at, p)) + row('Era', eraName(d.era)) + row('Cost', costHTML(D.cost(d, p)));
      stats = '<div class="stats">' + stat('HP', d.hp) + stat('Attack', d.atk) + stat('Armor', d.armor) + stat('Range', d.range) + stat('Speed', d.speed) + '</div>' + (D.strongVs[d.cls] ? row('Strong against', D.strongVs[d.cls]) : ''); }
    else { const d = D.buildings[t]; name = bName(t, p); text = t === 'gov' ? D.govCards[p.nation] : d.card; img = R.iconURL('b', t, 0); of = 'Building';
      rows = row('Era', eraName(d.era)) + row('Cost', costHTML(D.cost(d, p))) + row('Health', d.hp) + (d.pop ? row('Room for', d.pop + ' people') : ''); }
    const known = cards.indexOf(id) >= 0;
    paused = true;
    cover('<div class="le-duo"><div class="ucard box"><div class="hd">' + chip(D.teams[g.state.human]) + '<div><h2>' + esc(name) + '</h2><p class="of">' + of + '</p></div></div><div class="art"><img src="' + img + '" alt=""></div>' + rows + stats + '</div>' +
      '<div class="pcard"><span class="k">History Card</span><h2>' + esc(name) + '</h2><p class="fact">' + (known ? esc(text) : 'Train or build one of these to unlock its story.') + '</p>' +
      (known ? '<button class="le-btn small paper" data-act="readcard" data-text="' + esc(text) + '">' + ICON.say + '<span>Read aloud</span></button>' : '') +
      '<span class="ft">Collect them all in the History Book</span><div class="le-menu rowm"><button class="le-btn gold" data-act="closecard">Close</button></div></div></div>');
  }
  function showEnd() {
    const p = me(), won = g.state.over.won, st = g.state, mins = st.time / 60;
    arcade.store.del('le.save.' + arcade.player.id);
    const stars = won ? 1 + (mins < 25 ? 1 : 0) + (p.stats.lost < 15 ? 1 : 0) : 0;
    const blds = g.rt.bldgs.filter(b => b.o === p.id && b.done).length, army = S.soldiers(g, p.id).length;
    const pts = [['City size', blds * 20], ['Army', army * 10], ['Resources gathered', Math.round(p.stats.gathered / 10)], ['Enemy buildings captured', p.stats.razed * 30]];
    const score = pts.reduce((a, x) => a + x[1], 0), fmt = n => n.toLocaleString('en-US');
    if (won) { unlock('n:' + p.nation); A.play('win'); } else A.play('lose');
    const nat = D.nations[p.nation];
    const star = on => '<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="32,4 40.2,22.6 60.5,24.7 45.3,38.3 49.6,58.3 32,48 14.4,58.3 18.7,38.3 3.5,24.7 23.8,22.6" fill="' + (on ? 'url(#le-metal)' : '#1A1F2B') + '" stroke="' + (on ? '#3E2A0A' : '#0A0C11') + '" stroke-width="1.5"/>' + (on ? '<polygon points="32,4 40.2,22.6 32,32 23.8,22.6" fill="#FFF3D0" opacity=".45"/>' : '') + '</svg>';
    paused = true;
    cover('<div class="le-end' + (won ? '' : ' lost') + '"><img class="bg" src="' + ART + 'victory.svg" alt="">' +
      '<p class="lab where">Conquest · ' + D.maps.thessaly.name + '</p><h2 class="forged">' + (won ? 'Victory' : 'Defeat') + '</h2>' +
      (won ? '<div class="starsrow" role="img" aria-label="' + stars + ' of 3 stars">' + [0, 1, 2].map(i => star(i < stars)).join('') + '</div><p class="lab">' + stars + ' of 3 stars</p>' : '') +
      '<div class="who"><img src="' + arcade.player.img + '" alt=""><p>' + (won ? 'Well fought, ' : 'Good try, ') + '<strong>' + esc(arcade.player.name) + '</strong>! ' + Math.floor(mins) + (Math.floor(mins) === 1 ? ' minute' : ' minutes') + ' on the field.</p></div>' +
      '<div class="mid"><div class="le-score box"><span class="lab t">Score</span>' + pts.map(x => '<div class="r"><span>' + x[0] + '</span><b>' + fmt(x[1]) + '</b></div>').join('') +
      '<div class="tot"><span class="lab">Total</span><b>' + fmt(score) + '</b></div></div>' +
      (won ? '<div class="pcard"><span class="k">History Card unlocked</span><h2>' + nat.name + '</h2><p class="fact">' + nat.card + '</p></div>'
        : '<div class="pcard"><span class="k">Advice for next time</span><h2>Every great leader lost a battle or two</h2><p class="fact">' + D.tips[Math.floor(Math.random() * D.tips.length)] + '</p></div>') + '</div>' +
      '<div class="le-menu rowm"><button class="le-btn big gold" data-act="again">Play again</button><button class="le-btn big" data-act="endbook">History Book</button><button class="le-btn big" data-act="title">Main menu</button></div></div>', 'endscr');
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
      else if (!lesson && g.state.time - lessonAt >= LESSON_GAP) { const id = nextLesson(); if (id) openLesson(id); else lessonAt = g.state.time - LESSON_GAP + 5; }
    }
    lessonTimer(dt);
    if (ui.place) ui.place.ok = S.canPlace(g, g.state.human, ui.place.type, ui.place.x, ui.place.y);
    // what are the selected workers working on? (shown with a glow and an arrow)
    ui.jobs = new Set();
    for (const id of ui.sel) { const u = g.state.ents[id]; if (!u || u.k !== 'u' || u.o !== g.state.human || u.t !== 'worker') continue;
      if ((u.st === 'gather' || u.st === 'build' || u.st === 'farm' || (u.st === 'return' && u.job === 'gather')) && u.tg) ui.jobs.add(u.tg);
      else if (u.st === 'return' && u.job === 'farm' && u.fm) ui.jobs.add(u.fm); }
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
      if (!gesture.moved && Math.hypot(p.x - gesture.sx, p.y - gesture.sy) > (e.pointerType === 'mouse' ? 8 : 18)) gesture.moved = true;   // a finger wobbles more than a mouse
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
        else if (!gesture.moved && e.type === 'pointerup' && performance.now() - gesture.t < 1200) tap(p.x, p.y);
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
