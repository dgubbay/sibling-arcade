/* Arcade shell: pick a player, pick a game. Each game's code is loaded only when it is first opened. */
(function () {
  'use strict';
  const PLAYERS = window.ARCADE_PLAYERS;
  const GAMES = [
    { id: 'little-empires', title: 'Little Empires', blurb: 'Build a city, train an army, win the ancient world.', color: '#c8553d', art: 'temple', ready: true,
      css: ['games/little-empires/css/game.css'],
      js: ['games/little-empires/art/manifest.js'].concat(['data', 'map', 'sim', 'ai', 'art', 'render', 'audio', 'game'].map(f => 'games/little-empires/js/' + f + '.js')) },
    { id: 'snow-sliders', title: 'Snow Sliders', blurb: 'Sled down the mountain and dodge the snowmen.', color: '#3aa0e6', art: 'sled', next: true },
    { id: 'flap-flap', title: 'Flap Flap!', blurb: 'Tap to flap through the gaps.', color: '#3ddbb4', art: 'wing' },
    { id: 'slingshot-castle', title: 'Slingshot Castle', blurb: 'Pull back, let go, knock the towers down.', color: '#ff8a3d', art: 'sling' },
    { id: 'beat-jumper', title: 'Beat Jumper', blurb: 'Jump the spikes in time with the music.', color: '#b56cf0', art: 'jump' },
    { id: 'stick-kingdom', title: 'Stick Kingdom', blurb: 'Lead a stick-figure army. No blood, lots of bonks.', color: '#ffd23f', art: 'stick' }
  ];
  const ART = {
    temple: '<path d="M10 30h44M14 30V50M24 30V50M34 30V50M44 30V50M50 30V50M8 52h48" stroke-width="5"/><path d="M8 28 32 10l24 18z" fill="currentColor" stroke="none"/>',
    sled: '<path d="M8 42c0 6 4 8 10 8h34M14 36h32l6 8" stroke-width="5"/><circle cx="30" cy="22" r="8" fill="currentColor" stroke="none"/>',
    wing: '<path d="M8 36c10-18 26-22 46-18-6 4-8 8-8 12-8 0-12 4-14 10-10 2-18 0-24-4z" fill="currentColor" stroke="none"/><circle cx="46" cy="24" r="2.6" fill="#16213e" stroke="none"/>',
    sling: '<path d="M32 56V36M32 36 18 12M32 36l14-24" stroke-width="6"/><path d="M18 12c8 14 20 14 28 0" stroke-width="3"/>',
    jump: '<rect x="10" y="14" width="22" height="22" rx="4" fill="currentColor" stroke="none"/><path d="M34 52l8-16 8 16zM6 52h52" stroke-width="5"/>',
    stick: '<circle cx="26" cy="14" r="7" stroke-width="5"/><path d="M26 22v18M26 40l-9 14M26 40l9 14M26 28l-12 6M26 28l14 2" stroke-width="5"/><circle cx="46" cy="32" r="9" fill="currentColor" stroke="none"/>'
  };
  const $ = id => document.getElementById(id);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* storage is off */ } }
  };
  let me = null, current = null;
  const loaded = {};

  $('players').innerHTML = PLAYERS.map(p =>
    '<button class="player" type="button" data-id="' + p.id + '"><img src="' + p.img + '" alt=""><span>' + p.name + '</span></button>').join('');
  $('players').addEventListener('click', e => { const b = e.target.closest('.player'); if (b) choose(b.dataset.id); });
  $('swap').addEventListener('click', () => show('pick'));
  document.querySelector('.bulbs').innerHTML = new Array(27).join('<i></i>');

  function show(which) { $('pick').hidden = which !== 'pick'; $('menu').hidden = which !== 'menu'; }
  function choose(id) {
    me = PLAYERS.find(p => p.id === id) || PLAYERS[0];
    store.set('arcade.player', me.id);
    $('meImg').src = me.img; $('meName').textContent = me.name;
    $('games').innerHTML = GAMES.map(g =>
      '<button class="game' + (g.ready ? '' : ' soon') + '" type="button" data-id="' + g.id + '" style="--tile:' + g.color + '"' + (g.ready ? '' : ' aria-disabled="true"') + '>' +
      '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ART[g.art] + '</svg>' +
      '<span class="t">' + g.title + '</span><span class="b">' + g.blurb + '</span>' +
      '<span class="tag">' + (g.ready ? 'Play' : g.next ? 'Up next' : 'Coming soon') + '</span></button>').join('');
    show('menu');
  }
  $('games').addEventListener('click', e => {
    const b = e.target.closest('.game'); if (!b) return;
    const g = GAMES.find(x => x.id === b.dataset.id);
    if (g.ready) open(g); else { b.classList.remove('wiggle'); void b.offsetWidth; b.classList.add('wiggle'); }
  });

  function loadScript(src) {
    if (loaded[src]) return loaded[src];
    return (loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }));
  }
  function loadCss(href) {
    if (loaded[href]) return loaded[href];
    return (loaded[href] = new Promise(res => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = res; l.onerror = res; document.head.appendChild(l); }));
  }
  async function open(g) {
    $('loading').hidden = false;
    try {
      await Promise.all((g.css || []).map(loadCss));
      for (const src of g.js) await loadScript(src);
      $('arcade').hidden = true; $('stage').hidden = false;
      current = window.ArcadeGames[g.id];
      current.start($('stage'), { player: me, store, exit: close });
    } catch (err) {
      $('offline').textContent = 'That game could not load. Check the internet connection and try again.';
      console.error(err);
    }
    $('loading').hidden = true;
  }
  function close() {
    if (current && current.stop) current.stop();
    current = null; $('stage').innerHTML = ''; $('stage').hidden = true; $('arcade').hidden = false;
  }

  const last = store.get('arcade.player');
  if (last && PLAYERS.some(p => p.id === last)) choose(last);

  // Offline support: only where service workers are allowed (the installed app and its website).
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(() => { $('offline').textContent = 'Ready to play without internet.'; }).catch(() => {});
  }
  // Stop the page itself from pinch-zooming or rubber-banding under the games.
  document.addEventListener('gesturestart', e => e.preventDefault());
})();
