// Braise s'ouvre depuis l'appareil, sans attendre le réseau. Une nouvelle version est téléchargée d'un bloc à côté de l'ancienne, puis prend sa place en une fois : jamais un mélange des deux.
// À chaque version : le même numéro ici, dans js/app.js et dans version.txt, puis node tests/empreinte.cjs --ecrire.
const VERSION = 26, APPLI = `braise-appli-${VERSION}`;
// Empreinte de tous les fichiers ci-dessous réunis : pendant une publication, le serveur peut donner quelques secondes un mélange d'anciens et de nouveaux.
const EMPREINTE = '4470b65b1c08b251';
// Les grosses bibliothèques (vendor/), les polices et les images d'exemple ne changent pas d'une version à l'autre. Change CACHE si tu en remplaces une.
const CACHE = 'braise-v10', FIXE = /\/(vendor|polices|exemples)\//;
const FICHIERS = ['./', 'style.css', 'manifest.webmanifest', 'icones/icone.svg',
  ...['affichage', 'allure', 'apercu-vif', 'prerendu', 'app', 'analyse', 'arbres', 'absents', 'cadrage', 'chaleur', 'ciel', 'compte', 'decoupe', 'detourage', 'drive', 'ecriture', 'effets-kills', 'etalonnage', 'export', 'favoris', 'fond', 'frise', 'grilles', 'icones', 'identifiant', 'kills', 'kills-donnees', 'lecture', 'lecture-ouvrier', 'dire', 'marque', 'matieres', 'voix-off', 'voix-ouvrier', 'medias', 'miniature', 'montage-auto', 'mots-kills', 'moteur', 'nette', 'panneau-couleur', 'panneau-fond', 'panneau-image', 'panneau-kills', 'panneau-recherche', 'panneau-rendu', 'panneau-son', 'panneau-texte', 'panneaux', 'parcours', 'personnage', 'plan-montage', 'plaque', 'polices', 'preparation', 'projet', 'realisme', 'releve', 'releve-ouvrier', 'relief', 'relief-ouvrier', 'rendu', 'shaders', 'sol', 'son', 'soustitres', 'stabilisation', 'stickers', 'tache-export', 'texte', 'ui', 'vignettes'].map((n) => `js/${n}.js`)];
const FIXES = ['vendor/mediabunny.js', 'vendor/aac.js', 'vendor/reconstruction/x2.bin',
  // Les autres polices sont gardées dès qu'elles ont servi une fois
  ...['mona-sans', 'gabarito', 'anton', 'bangers', 'bebas-neue', 'pacifico', 'permanent-marker', 'press-start-2p', 'poppins', 'playfair'].map((n) => `polices/${n}.woff2`),
  ...['avion', 'casquettes', 'cote', 'epave', 'fenetre', 'ferme', 'ile', 'maisons', 'motos', 'perroquets', 'phare', 'pierre', 'plage', 'regates', 'riviere', 'riviere-relief', 'statue', 'voiles', 'voilier'].map((n) => `exemples/${n}.webp`)];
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
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), page = e.request.mode === 'navigate', accueil = new URL('./', location.href).pathname;
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range') || u.pathname.endsWith('/version.txt') || (page && (u.searchParams.has('sanscache') || ![accueil, `${accueil}index.html`].includes(u.pathname)))) return; // la connexion avec Google et la page de confidentialité passent toujours par le réseau
  e.respondWith((async () => {
    const c = await caches.open(FIXE.test(u.pathname) ? CACHE : APPLI), cle = page ? './' : e.request, garde = await c.match(cle, { ignoreSearch: true, ignoreVary: true }); if (garde) return garde;
    const r = await fetch(e.request); if (r.ok) c.put(cle, r.clone()).catch(() => {}); return r;
  })());
});
