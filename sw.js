/* Offline support. Every file the arcade needs is saved on the tablet the first time it is opened.
   Change VERSION whenever any file changes, so tablets fetch the new copy next time they are online. */
const VERSION = 'arcade-v2';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/arcade.css', 'js/players.js', 'js/arcade.js', 'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2',
  'fonts/barlow-700.woff2', 'fonts/barlow-condensed-700.woff2', 'fonts/cinzel-800.woff2', 'fonts/fredoka.woff2', 'icons/icon-192.png',
  'icons/icon-512.png', 'icons/apple-touch-icon.png', 'avatars/elle.webp', 'avatars/aiden.webp', 'avatars/liv.webp', 'avatars/zoe.webp',
  'games/little-empires/css/game.css', 'games/little-empires/js/data.js', 'games/little-empires/js/map.js', 'games/little-empires/js/sim.js',
  'games/little-empires/js/ai.js', 'games/little-empires/js/art.js', 'games/little-empires/js/render.js', 'games/little-empires/js/audio.js',
  'games/little-empires/js/game.js', 'games/little-empires/art/b_barracks.svg', 'games/little-empires/art/b_farm.svg',
  'games/little-empires/art/b_gov_grk.svg', 'games/little-empires/art/b_gov_mac.svg', 'games/little-empires/art/b_gov_rom.svg',
  'games/little-empires/art/b_granary.svg', 'games/little-empires/art/b_healer.svg', 'games/little-empires/art/b_house.svg',
  'games/little-empires/art/b_lumber.svg', 'games/little-empires/art/b_market.svg', 'games/little-empires/art/b_mine.svg',
  'games/little-empires/art/b_range.svg', 'games/little-empires/art/b_school.svg', 'games/little-empires/art/b_stable.svg',
  'games/little-empires/art/b_tower.svg', 'games/little-empires/art/banner_alt.svg', 'games/little-empires/art/banner_grk.svg',
  'games/little-empires/art/banner_mac.svg', 'games/little-empires/art/banner_rom.svg', 'games/little-empires/art/i_food.svg',
  'games/little-empires/art/i_gold.svg', 'games/little-empires/art/i_idle.svg', 'games/little-empires/art/i_iron.svg',
  'games/little-empires/art/i_rally.svg', 'games/little-empires/art/i_stone.svg', 'games/little-empires/art/i_wood.svg',
  'games/little-empires/art/manifest.js', 'games/little-empires/art/map_thessaly.svg', 'games/little-empires/art/n_berry.svg',
  'games/little-empires/art/n_deer.svg', 'games/little-empires/art/n_gold.svg', 'games/little-empires/art/n_iron.svg',
  'games/little-empires/art/n_oak.svg', 'games/little-empires/art/n_olive.svg', 'games/little-empires/art/n_pine.svg',
  'games/little-empires/art/n_stone.svg', 'games/little-empires/art/scene_title.svg', 'games/little-empires/art/scene_victory.svg',
  'games/little-empires/art/u_grk_cavalry.svg', 'games/little-empires/art/u_grk_hoplite.svg', 'games/little-empires/art/u_grk_peltast.svg',
  'games/little-empires/art/u_grk_slinger.svg', 'games/little-empires/art/u_grk_thureophoros.svg', 'games/little-empires/art/u_mac_archer.svg',
  'games/little-empires/art/u_mac_cavalry.svg', 'games/little-empires/art/u_mac_hypaspist.svg', 'games/little-empires/art/u_mac_javelin.svg',
  'games/little-empires/art/u_mac_phalangite.svg', 'games/little-empires/art/u_rom_eques.svg', 'games/little-empires/art/u_rom_hastatus.svg',
  'games/little-empires/art/u_rom_princeps.svg', 'games/little-empires/art/u_rom_triarius.svg', 'games/little-empires/art/u_rom_veles.svg',
  'games/little-empires/art/u_worker.svg'
];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
