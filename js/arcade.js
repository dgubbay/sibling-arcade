/* Arcade shell: pick a player, pick a game. Each game's code is loaded only when it is first opened.
   The page itself (index.html) follows the design canvas; this file fills in the players and wires the buttons. */
(function () {
  'use strict';
  const PLAYERS = window.ARCADE_PLAYERS;
  // Games that can be played. A tile in index.html with data-game="<id>" opens it.
  const KIT = ['games/kit/kit.js'], KIT_CSS = ['games/kit/kit.css'];
  const GAMES = {
    'little-empires': { css: ['games/little-empires/css/game.css'],
      js: ['data', 'map', 'sim', 'ai', 'art-units', 'art-buildings', 'art-world', 'render', 'audio', 'quiz', 'game'].map(f => 'games/little-empires/js/' + f + '.js') },
    'snow-sliders': { css: KIT_CSS, js: KIT.concat('games/snow-sliders/game.js') },
    'flap-flap': { css: KIT_CSS, js: KIT.concat('games/flap-flap/game.js') },
    'slingshot-castle': { css: KIT_CSS, js: KIT.concat('games/slingshot-castle/matter.min.js', 'games/slingshot-castle/game.js') },
    'beat-jumper': { css: KIT_CSS, js: KIT.concat('games/beat-jumper/game.js') },
    'stick-kingdom': { css: KIT_CSS, js: KIT.concat('games/stick-kingdom/game.js') }
  };
  // Tiles in index.html are matched to games by their title.
  const TITLES = { 'Snow Sliders': 'snow-sliders', 'Flap Flap!': 'flap-flap', 'Slingshot Castle': 'slingshot-castle', 'Beat Jumper': 'beat-jumper', 'Stick Kingdom': 'stick-kingdom' };
  const $ = id => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage is off */ } }
  };
  let me = null, current = null;
  const loaded = {};
  const fill = (tpl, item) => tpl.replace(/\{\{ item\.(\w+) \}\}/g, (m, k) => item[k]);
  const seatTpl = $('tpl-seat').innerHTML, cardTpl = $('tpl-card').innerHTML;

  function render() {
    const cur = me || PLAYERS[0];
    const items = PLAYERS.map(p => { const on = !!me && p.id === me.id; return Object.assign({}, p, {
      current: on, bg: on ? 'rgba(255,255,255,0.08)' : 'transparent', ring: on ? '0 0 0 2px #0e131d, 0 0 0 4px ' + p.color : 'none',
      weight: on ? 700 : 500, nameColor: on ? '#ffffff' : '#aab4c5', border: on ? p.color : '#2a3449', glow: on ? p.color : '#2a3449',
      status: on ? 'Playing Now' : 'Play as ' + p.name }); });
    $('seats').innerHTML = items.map(i => fill(seatTpl, i)).join('');
    $('cards').innerHTML = items.map(i => fill(cardTpl, i)).join('');
    document.querySelectorAll('[data-me]').forEach(el => { el.textContent = cur.name; });
    document.querySelectorAll('[data-tint]').forEach(el => { el.style.background = cur.tint; });
    document.querySelectorAll('[data-img]').forEach(el => { el.src = cur.img; });
  }
  function show(which) {
    $('home').hidden = which !== 'home'; $('pick').hidden = which !== 'pick'; $('chip').hidden = which !== 'home';
    $('shell').scrollTop = 0;
  }
  function choose(id) {
    me = PLAYERS.find(p => p.id === id) || PLAYERS[0];
    store.set('arcade.player', me.id);
    render(); show('home');
  }
  $('shell').addEventListener('click', e => {
    const pick = e.target.closest('[data-pick]');
    if (pick) return choose(pick.dataset.pick);
    if (e.target.closest('#chip')) return show('pick');
    const tile = e.target.closest('[data-game]');
    if (tile && GAMES[tile.dataset.game]) open(tile.dataset.game);
  });

  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    return (loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }));
  }
  function loadCss(href) {
    if (loaded[href]) return loaded[href];
    return (loaded[href] = new Promise(res => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = res; l.onerror = res; document.head.appendChild(l); }));
  }
  async function open(id) {
    const g = GAMES[id];
    $('loading').hidden = false;
    try {
      await Promise.all((g.css || []).map(loadCss));
      for (const src of g.js) await loadScript(src);
      $('shell').hidden = true; $('stage').hidden = false;
      current = window.ArcadeGames[id];
      current.start($('stage'), { player: me, store, exit: close });
    } catch (err) {
      $('offline').textContent = 'That game could not load. Check the internet connection and try again.';
      console.error(err);
    }
    $('loading').hidden = true;
  }
  function close() {
    if (current && current.stop) current.stop();
    current = null; $('stage').innerHTML = ''; $('stage').hidden = true; $('shell').hidden = false;
  }

  // A game that has been built gets the same "Ready to Play" badge and Play button as the first tile.
  (function markReady() {
    const first = document.querySelector('.ga-tile[data-game]'), badge = first.querySelector('span'), play = first.querySelector('.ga-play');
    document.querySelectorAll('.ga-tile:not([data-game])').forEach(tile => {
      const id = TITLES[tile.querySelector('h3').textContent.trim()]; if (!id || !GAMES[id]) return;
      tile.dataset.game = id;
      tile.querySelector('span').replaceWith(badge.cloneNode(true));
      const b = play.cloneNode(true); b.removeAttribute('id'); tile.querySelector('p').after(b);
    });
  })();

  // First visit: ask who is playing. After that, go straight to that player's arcade.
  const last = store.get('arcade.player');
  if (last && PLAYERS.some(p => p.id === last)) choose(last); else { render(); show('pick'); }

  // Offline support: only where service workers are allowed (the installed app and its website).
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(() => { $('offline').textContent = 'Ready to play without internet.'; }).catch(() => {});
  }
  // Stop the page itself from pinch-zooming under the games.
  document.addEventListener('gesturestart', e => e.preventDefault());
})();
