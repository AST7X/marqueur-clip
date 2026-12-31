// Braise s'ouvre depuis l'appareil, sans attendre le réseau. Une nouvelle version est téléchargée d'un bloc à côté de l'ancienne, puis prend sa place en une fois : jamais un mélange des deux.
// À chaque version : le même numéro ici, dans js/app.js et dans version.txt.
const VERSION = 22, APPLI = `braise-appli-${VERSION}`;
// Les grosses bibliothèques (vendor/), les polices et les images d'exemple ne changent pas d'une version à l'autre. Change CACHE si tu en remplaces une.
const CACHE = 'braise-v10', FIXE = /\/(vendor|polices|exemples)\//;
const FICHIERS = ['./', 'style.css', 'manifest.webmanifest', 'icones/icone.svg',
  ...['affichage', 'allure', 'apercu-vif', 'prerendu', 'app', 'analyse', 'arbres', 'cadrage', 'chaleur', 'decoupe', 'detourage', 'ecriture', 'effets-kills', 'etalonnage', 'export', 'favoris', 'fond', 'frise', 'grilles', 'icones', 'kills', 'kills-donnees', 'lecture', 'lecture-ouvrier', 'dire', 'marque', 'matieres', 'voix-off', 'voix-ouvrier', 'medias', 'miniature', 'montage-auto', 'mots-kills', 'moteur', 'panneau-couleur', 'panneau-fond', 'panneau-image', 'panneau-kills', 'panneau-recherche', 'panneau-rendu', 'panneau-son', 'panneau-texte', 'panneaux', 'parcours', 'personnage', 'plan-montage', 'plaque', 'polices', 'preparation', 'projet', 'realisme', 'releve', 'releve-ouvrier', 'relief', 'relief-ouvrier', 'rendu', 'shaders', 'sol', 'son', 'soustitres', 'stabilisation', 'stickers', 'tache-export', 'texte', 'ui', 'vignettes'].map((n) => `js/${n}.js`)];
const FIXES = ['vendor/mediabunny.js', 'vendor/aac.js', 'vendor/reconstruction/x2.bin',
  // Les autres polices sont gardées dès qu'elles ont servi une fois
  ...['mona-sans', 'gabarito', 'anton', 'bangers', 'bebas-neue', 'pacifico', 'permanent-marker', 'press-start-2p', 'poppins', 'playfair'].map((n) => `polices/${n}.woff2`),
  ...['avion', 'casquettes', 'cote', 'epave', 'fenetre', 'ferme', 'ile', 'maisons', 'motos', 'perroquets', 'phare', 'pierre', 'plage', 'regates', 'riviere', 'riviere-relief', 'statue', 'voiles', 'voilier'].map((n) => `exemples/${n}.webp`)];
const enLigne = async () => Number(await (await fetch('version.txt', { cache: 'no-store' })).text());
self.addEventListener('install', (e) => e.waitUntil((async () => {
  if (await enLigne() !== VERSION) throw new Error('Version en cours de publication'); // réessayé plus tard
  const c = await caches.open(CACHE), manque = []; for (const f of FIXES) if (!(await c.match(f))) manque.push(f); await c.addAll(manque);
  await (await caches.open(APPLI)).addAll(FICHIERS.map((f) => new Request(f, { cache: 'no-cache' }))); if (await enLigne() !== VERSION) { await caches.delete(APPLI); throw new Error('Version changée en route'); }
  if (!(await caches.keys()).some((k) => k.startsWith('braise-appli-') && k !== APPLI)) self.skipWaiting(); // première fois : rien à remplacer
})()));
self.addEventListener('message', (e) => { if (e.data === 'maj' || e.data === VERSION) self.skipWaiting(); }); // la page dit quand changer de version : jamais au milieu d'un montage
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('braise-') && k !== CACHE && k !== APPLI) await caches.delete(k);
  const c = await caches.open(CACHE); for (const q of await c.keys()) if (!FIXE.test(new URL(q.url).pathname)) await c.delete(q); // laissés là par les versions d'avant la 22
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), page = e.request.mode === 'navigate';
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range') || u.pathname.endsWith('/version.txt') || (page && u.searchParams.has('sanscache'))) return;
  e.respondWith((async () => {
    const c = await caches.open(FIXE.test(u.pathname) ? CACHE : APPLI), cle = page ? './' : e.request, garde = await c.match(cle, { ignoreSearch: true, ignoreVary: true }); if (garde) return garde;
    const r = await fetch(e.request); if (r.ok) c.put(cle, r.clone()).catch(() => {}); return r;
  })());
});
