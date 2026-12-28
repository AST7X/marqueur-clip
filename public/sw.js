// Hors ligne : tous les fichiers sont mis en cache à l'installation.
// Après toute modification de l'appli, change VERSION pour que les téléphones la récupèrent.
const VERSION = 'v3';
const CACHE = `marqueur-clip-${VERSION}`;
const FICHIERS = [
  './', 'style.css', 'appli.js', 'logique.js', 'twitch.js', 'config.js', 'orbe.js', 'hanken.woff2', 'manifest.webmanifest',
  'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-masque-512.png', 'icones/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((cles) => Promise.all(cles.filter((c) => c.startsWith('marqueur-clip-') && c !== CACHE).map((c) => caches.delete(c))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const cible = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(cible, { ignoreSearch: true }))
    .then((r) => r || fetch(e.request)));
});
