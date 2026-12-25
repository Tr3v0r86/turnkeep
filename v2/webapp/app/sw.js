// Offline cache. One version per load: every file of a version is cached together at install and served
// from that cache only. CACHE carries a hash of the files (node tools/stamp.mjs), so a change installs a new
// worker, which takes over once the pages of the old one are closed.
const CACHE = 'turnkeep-d15d32568ca2';
const FILES = [
  'index.html',
  'app.css',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'fonts/IBMPlexSans-Regular.ttf',
  'fonts/IBMPlexSans-Bold.ttf',
  'fonts/IBMPlexMono-Bold.ttf',
  'LICENSES/IBM-Plex-OFL.txt',
  'src/core/bytes.js',
  'src/core/cbor.js',
  'src/core/cobs.js',
  'src/core/crc32.js',
  'src/core/frames.js',
  'src/core/log.js',
  'src/core/pack.js',
  'src/core/party.js',
  'src/core/portrait.js',
  'src/core/rules.js',
  'src/core/text.js',
  'src/link/ble.js',
  'src/link/client.js',
  'src/link/errors.js',
  'src/link/flow.js',
  'src/link/serial.js',
  'src/link/sim-transport.js',
  'src/link/support.js',
  'src/model/character.js',
  'src/model/derive.js',
  'src/model/examples.js',
  'src/model/files.js',
  'src/model/levelup.js',
  'src/model/session.js',
  'src/model/store.js',
  'src/sim/box.js',
  'src/ui/about.js',
  'src/ui/box-panel.js',
  'src/ui/crop.js',
  'src/ui/dom.js',
  'src/ui/editor.js',
  'src/ui/list.js',
  'src/ui/main.js',
  'src/ui/preview.js',
  'src/ui/print.js',
  'src/ui/push.js',
];

self.addEventListener('install', (event) => {
  // "reload" skips the HTTP cache, so a new version is never built from old copies.
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...FILES].map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('turnkeep-') && k !== CACHE).map((k) => caches.delete(k)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(CACHE)
    .then((cache) => cache.match(request, { ignoreSearch: true }))
    .then((cached) => cached || fetch(request)));
});
