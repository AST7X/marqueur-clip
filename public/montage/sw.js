// Braise s'ouvre depuis l'appareil, sans attendre le réseau. Une nouvelle version est téléchargée d'un bloc à côté de l'ancienne, puis prend sa place en une fois : jamais un mélange des deux.
// À chaque version : le même numéro ici, dans js/app.js et dans version.txt, puis node tests/empreinte.cjs --ecrire.
const VERSION = 41, APPLI = `braise-appli-${VERSION}`;
// Empreinte de tous les fichiers ci-dessous réunis : pendant une publication, le serveur peut donner quelques secondes un mélange d'anciens et de nouveaux.
const EMPREINTE = '22aed5a7e2c9ddb0';
// Les grosses bibliothèques (vendor/), les polices et les images d'exemple ne changent pas d'une version à l'autre, et les navigateurs les gardent un an : pour en remplacer une, donne-lui un nouveau nom et mets l'ancien dans PERIMES.
const CACHE = 'braise-v10', PERIMES = ['vendor/mediabunny.js', 'vendor/mediabunny-1.66.8.js', 'polices/mona-sans.woff2'], FIXE = /\/(vendor|polices|exemples)\//;
const FICHIERS = ['./', 'style.css', 'manifest.webmanifest', 'icones/icone.svg',
  ...['adresse', 'affichage', 'allure', 'ambiance', 'fidele', 'apercu-vif', 'matieres-vives', 'relief-vite-ouvrier', 'prerendu', 'app', 'analyse', 'arbres', 'absents', 'cadrage', 'camera', 'chaleur', 'ciel', 'compte', 'decoupe', 'detourage', 'drive', 'ecriture', 'effets-kills', 'apercu-kill', 'description', 'elan', 'propre', 'etalonnage', 'export', 'favoris', 'finale', 'fond', 'frise', 'grilles', 'icones', 'identifiant', 'kills', 'kills-donnees', 'lecture', 'lecture-ouvrier', 'dire', 'marque', 'matieres', 'voix-off', 'voix-ouvrier', 'medias', 'mes-modeles', 'miniature', 'montage-auto', 'modeles', 'mots-kills', 'moteur', 'nette', 'panneau-couleur', 'panneau-facecam', 'panneau-fond', 'panneau-image', 'meilleurs-moments', 'moments', 'extraire', 'panneau-kills', 'panneau-modeles', 'panneau-recherche', 'panneau-rendu', 'panneau-rythme', 'rythme-montage', 'panneau-son', 'panneau-texte', 'panneaux', 'parcours', 'personnage', 'plan-montage', 'plaque', 'polices', 'preparation', 'projet', 'realisme', 'releve', 'releve-ouvrier', 'relief', 'relief-ouvrier', 'relief-vite', 'rendu', 'shaders', 'sol', 'son', 'soustitres', 'stabilisation', 'stickers', 'tache-export', 'texte', 'ui', 'vignettes'].map((n) => `js/${n}.js`)];
// vendor/aac.js et les modèles d'IA sont gardés dès qu'ils ont servi : tout le monde n'en a pas besoin
const FIXES = ['vendor/mediabunny-1.66.8-2.js', 'vendor/reconstruction/x2.bin',
  // Les autres polices sont gardées dès qu'elles ont servi une fois
  ...['mona-sans-2', 'gabarito', 'anton', 'bangers', 'bebas-neue', 'pacifico', 'permanent-marker', 'press-start-2p', 'poppins', 'playfair'].map((n) => `polices/${n}.woff2`),
  ...['avion', 'casquettes', 'cote', 'epave', 'fenetre', 'ferme', 'ile', 'maisons', 'motos', 'perroquets', 'phare', 'pierre', 'plage', 'porsche-1', 'regates', 'riviere', 'riviere-relief', 'statue', 'voiles', 'voilier'].map((n) => `exemples/${n}.webp`), 'exemples/porsche-1.mp4'];
const sha = async (x) => new Uint8Array(await crypto.subtle.digest('SHA-256', x));
/** Télécharge tous les fichiers de cette version. Ne garde rien s'il en manque un, ou si un seul vient d'une autre version. */
async function telecharger() {
  const l = await Promise.all(FICHIERS.map(async (f) => { const r = await fetch(new Request(f, { cache: 'no-cache' })); if (!r.ok) throw new Error(`${f} : ${r.status}`); return { f, r, s: await sha(await r.clone().arrayBuffer()) }; })), tout = new Uint8Array(l.length * 32); l.forEach((x, i) => tout.set(x.s, i * 32));
  const e = [...await sha(tout)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16); if (e !== EMPREINTE) throw new Error('Version en cours de publication'); // réessayé plus tard
  const c = await caches.open(APPLI); await Promise.all(l.map((x) => c.put(x.f, x.r)));
}
self.addEventListener('install', (e) => e.waitUntil((async () => {
  const c = await caches.open(CACHE), manque = []; for (const f of FIXES) if (!(await c.match(f))) manque.push(f); await c.addAll(manque); await telecharger();
  for (const k of await caches.keys()) if (k.startsWith('braise-appli-') && k !== APPLI && (await (await caches.open(k)).keys()).length) return; // une autre version sert peut-être en ce moment : la page dira quand changer
  self.skipWaiting(); // première fois, ou téléchargement raté d'avant : rien à remplacer
})()));
self.addEventListener('message', (e) => { if (e.data === 'maj' || e.data === VERSION) self.skipWaiting(); }); // la page dit quand changer de version : jamais au milieu d'un montage
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('braise-') && k !== CACHE && k !== APPLI) await caches.delete(k);
  const c = await caches.open(CACHE); for (const q of await c.keys()) if (!FIXE.test(new URL(q.url).pathname)) await c.delete(q); // laissés là par les versions d'avant la 22
  for (const f of PERIMES) await c.delete(f);
  await self.clients.claim();
})()));
/** Un modèle d'IA (.gz) est gardé décompressé, sous son nom sans .gz : il s'ouvre aussitôt, et ceux déjà téléchargés par les versions d'avant la 27 servent encore. */
async function modele(e, u) {
  const c = await caches.open(CACHE), cle = u.pathname.slice(0, -3), headers = { 'content-type': 'application/octet-stream', 'x-brut': '1' }, garde = await c.match(cle); if (garde) return new Response(garde.body, { headers });
  const r = await fetch(e.request); if (!r.ok) return r; const brut = new Response(r.body.pipeThrough(new DecompressionStream('gzip')), { headers }); e.waitUntil(c.put(cle, brut.clone()).catch(() => {})); return brut;
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), page = e.request.mode === 'navigate', accueil = new URL('./', location.href).pathname;
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range') || u.pathname.endsWith('/version.txt') || (page && (u.searchParams.has('sanscache') || ![accueil, `${accueil}index.html`].includes(u.pathname)))) return; // la connexion avec Google et la page de confidentialité passent toujours par le réseau
  if (u.pathname.endsWith('.gz')) return e.respondWith(modele(e, u));
  e.respondWith((async () => {
    const c = await caches.open(FIXE.test(u.pathname) ? CACHE : APPLI), cle = page ? './' : e.request, garde = await c.match(cle, { ignoreSearch: true, ignoreVary: true }); if (garde) return garde;
    const r = await fetch(e.request); if (r.ok) c.put(cle, r.clone()).catch(() => {}); return r;
  })());
});
