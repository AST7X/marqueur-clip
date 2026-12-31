// Hors ligne : l'appli est prise sur le réseau quand il répond, sinon dans le cache.
// Les grosses bibliothèques (vendor/), les polices et les images d'exemple ne changent pas : cache d'abord. Change CACHE si tu en remplaces une.
const CACHE = 'braise-v10';
const BASE = ['./', 'style.css', 'manifest.webmanifest', 'icones/icone.svg', 'vendor/mediabunny.js', 'vendor/aac.js', 'vendor/reconstruction/x2.bin',
  ...['affichage', 'allure', 'apercu-vif', 'prerendu', 'app', 'analyse', 'arbres', 'cadrage', 'decoupe', 'detourage', 'ecriture', 'effets-kills', 'etalonnage', 'export', 'favoris', 'fond', 'frise', 'grilles', 'icones', 'kills', 'kills-donnees', 'lecture', 'lecture-ouvrier', 'dire', 'marque', 'matieres', 'voix-off', 'voix-ouvrier', 'medias', 'miniature', 'montage-auto', 'mots-kills', 'moteur', 'panneau-couleur', 'panneau-fond', 'panneau-image', 'panneau-kills', 'panneau-recherche', 'panneau-rendu', 'panneau-son', 'panneau-texte', 'panneaux', 'parcours', 'personnage', 'plan-montage', 'plaque', 'polices', 'preparation', 'projet', 'realisme', 'releve', 'releve-ouvrier', 'relief', 'relief-ouvrier', 'rendu', 'shaders', 'sol', 'son', 'soustitres', 'stabilisation', 'stickers', 'tache-export', 'texte', 'ui', 'vignettes'].map((n) => `js/${n}.js`),
  // Les autres polices sont gardées dès qu'elles ont servi une fois
  ...['mona-sans', 'gabarito', 'anton', 'bangers', 'bebas-neue', 'pacifico', 'permanent-marker', 'press-start-2p', 'poppins', 'playfair'].map((n) => `polices/${n}.woff2`),
  ...['avion', 'casquettes', 'cote', 'epave', 'fenetre', 'ferme', 'ile', 'maisons', 'motos', 'perroquets', 'phare', 'pierre', 'plage', 'regates', 'riviere', 'riviere-relief', 'statue', 'voiles', 'voilier'].map((n) => `exemples/${n}.webp`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((c) => c.startsWith('braise-') && c !== CACHE).map((c) => caches.delete(c)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), cle = e.request.mode === 'navigate' ? './' : e.request;
    if (/\/(vendor|polices|exemples)\//.test(u.pathname)) { const r = await c.match(cle); if (r) return r; }
    try { const r = await fetch(e.request); if (r.ok) c.put(cle, r.clone()).catch(() => {}); return r; }
    catch (x) { const r = await c.match(cle, { ignoreSearch: true }); if (r) return r; throw x; }
  })());
});
