/* Offline support. Every file the arcade needs is saved on the tablet the first time it is opened.
   Change VERSION whenever any file changes, so tablets fetch the new copy next time they are online. */
const VERSION = 'arcade-v14';
const FILES = [
  './', 'index.html', 'manifest.webmanifest', 'css/arcade.css', 'js/players.js', 'js/arcade.js',
  'fonts/chakra-petch-500.woff2', 'fonts/chakra-petch-600.woff2', 'fonts/chakra-petch-700.woff2', 'fonts/inter.woff2', 'fonts/cinzel.woff2', 'fonts/barlow-500.woff2', 'fonts/barlow-600.woff2', 'fonts/barlow-700.woff2',
  'fonts/barlow-condensed-600.woff2', 'fonts/barlow-condensed-700.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'avatars/elle.webp', 'avatars/aiden.webp', 'avatars/liv.webp', 'avatars/zoe.webp',
  'games/little-empires/css/game.css',
  'games/little-empires/js/data.js', 'games/little-empires/js/map.js', 'games/little-empires/js/sim.js',
  'games/little-empires/js/ai.js', 'games/little-empires/js/art-units.js', 'games/little-empires/js/art-buildings.js', 'games/little-empires/js/art-world.js',
  'games/little-empires/js/render.js', 'games/little-empires/js/audio.js',
  'games/little-empires/js/game.js',
  'games/little-empires/art/title.svg', 'games/little-empires/art/victory.svg', 'games/little-empires/art/map-thessaly.svg',
  'games/kit/kit.js', 'games/kit/kit.css', 'games/snow-sliders/game.js',
  'games/flap-flap/game.js',
  'games/slingshot-castle/game.js', 'games/slingshot-castle/matter.min.js',
  'games/beat-jumper/game.js',
  'games/stick-kingdom/game.js',
  'games/little-empires/js/quiz.js'
];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(e.request)));
});
