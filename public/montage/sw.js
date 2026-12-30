// Hors ligne : l'appli est prise sur le réseau quand il répond, sinon dans le cache.
// Les grosses bibliothèques (vendor/) et les polices ne changent pas : cache d'abord. Change CACHE si tu en remplaces une.
const CACHE = 'braise-v2';
const BASE = ['./', 'style.css', 'manifest.webmanifest', 'icones/icone.svg', 'vendor/mediabunny.js', 'vendor/aac.js', 'polices/mona-sans.woff2', 'polices/gabarito.woff2',
  ...['app', 'projet', 'moteur', 'shaders', 'texte', 'lecture', 'frise', 'panneaux', 'medias', 'son', 'export', 'detourage', 'soustitres', 'ui', 'icones', 'plaque'].map((n) => `js/${n}.js`),
  ...['anton', 'bangers', 'bebas-neue', 'pacifico', 'permanent-marker', 'press-start-2p', 'poppins', 'playfair'].map((n) => `polices/${n}.woff2`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((c) => c.startsWith('braise-') && c !== CACHE).map((c) => caches.delete(c)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), cle = e.request.mode === 'navigate' ? './' : e.request;
    if (/\/(vendor|polices)\//.test(u.pathname)) { const r = await c.match(cle); if (r) return r; }
    try { const r = await fetch(e.request); if (r.ok) c.put(cle, r.clone()).catch(() => {}); return r; }
    catch (x) { const r = await c.match(cle, { ignoreSearch: true }); if (r) return r; throw x; }
  })());
});
