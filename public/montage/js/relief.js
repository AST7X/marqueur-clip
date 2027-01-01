// Relief d'un clip : distance de chaque point, mesurée plusieurs fois par seconde, et zones fixes de l'affichage du jeu (carte, vie, armes).
import { medias, garder, garderPartiel, lirePartiels, oublierPartiels } from './medias.js';
import { Arret } from './parcours.js';
import { borner } from './projet.js';
import { MORCEAU } from './releve.js';
import { TACTILE } from './ui.js';
import { Rythme, souffler } from './chaleur.js';

const COTE = 518, GARDE = 320, REPERE = 256; // image donnée au réseau, relief gardé, petite image qui sert à recaler le relief sur le mouvement
const dodo = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Ouvriers ----------
/** Ouvrier qui répond à des demandes numérotées. */
function ouvrir(fichier) {
  const w = new Worker(new URL(fichier, import.meta.url), { type: 'module' }), attentes = new Map(); let numero = 0, casse = null;
  const tomber = (e) => { casse = e; for (const x of attentes.values()) x.non(e); attentes.clear(); };
  w.onmessage = ({ data }) => { const x = attentes.get(data.n); if (!x) return; if (data.erreur) { attentes.delete(data.n); x.non(new Error(data.erreur)); } else if ('r' in data) { attentes.delete(data.n); x.oui(data.r); } else x.suite?.(data); };
  w.onerror = (e) => { e.preventDefault?.(); tomber(new Error(e.message || 'Un calcul n’a pas pu démarrer.')); };
  return { demander: (x, transferts = [], suite = null) => new Promise((oui, non) => { if (casse) return non(casse); attentes.set(++numero, { oui, non, suite }); w.postMessage({ n: numero, ...x }, transferts); }), pause: (v) => w.postMessage({ pause: v }), fermer: () => { w.terminate(); tomber(new Arret('Arrêté')); } };
}
// Plusieurs mesures côte à côte vont bien plus vite qu'une seule partagée entre tous les cœurs : deux sur un téléphone (la mémoire est comptée), jusqu'à quatre ailleurs
const COEURS = navigator.hardwareConcurrency || 2; let ensemble = (navigator.deviceMemory ?? 8) <= 2 || COEURS < 3 ? 1 : TACTILE ? 2 : Math.min(4, COEURS); const mesureurs = [];
/** Si la page s'est fermée d'un coup pendant un calcul à plusieurs (mémoire du téléphone), les prochains se font un par un sur cet appareil. */
const temoin = (v) => { try { if (v) localStorage.setItem('braise-double', 'en cours'); else if (localStorage.getItem('braise-double') === 'en cours') localStorage.removeItem('braise-double'); } catch { /* stockage refusé */ } };
try { const x = TACTILE && localStorage.getItem('braise-double'); if (x) { localStorage.setItem('braise-double', 'non'); ensemble = 1; } } catch { /* stockage refusé */ }
if (globalThis.document) { document.addEventListener('visibilitychange', () => { if (document.hidden) temoin(false); else if (mesureurs.some((x, w) => w && x)) temoin(true); }); addEventListener('pagehide', () => temoin(false)); }
const mesurer = (w, x, transferts = []) => (mesureurs[w] ??= (w && temoin(true), ouvrir('./relief-ouvrier.js'))).demander({ fils: borner(Math.floor(COEURS / ensemble), 1, ensemble > 1 ? 2 : 4), ...x }, transferts), fermerUn = (w) => { const x = mesureurs[w]; mesureurs[w] = null; x?.fermer(); };
/** Libère la mémoire du réseau : il pèse lourd sur un téléphone. */
export function fermerRelief() { for (let w = 0; w < mesureurs.length; w++) fermerUn(w); temoin(false); }

/** Passages du clip dont le relief n'a pas encore été mesuré. */
export function reliefManquant(m, de, a) {
  if (m.genre === 'image') return m.reliefs?.length ? [] : [[0, 0]];
  let l = [[Math.max(0, de), Math.min(m.duree, a)]]; for (const z of m.reliefs ?? []) l = l.flatMap(([x, y]) => (z.a <= x || z.de >= y ? [[x, y]] : [[x, z.de], [z.a, y]])); const vu = (m.reliefs ?? []).some((z) => z.a > de && z.de < a); return l.filter(([x, y]) => y - x > (vu ? 0.12 : 0)); // un bout de moins de 0,12 s se passe de mesure s'il touche un passage déjà mesuré
}
let occupe = () => null;
/** Le calcul laisse la place à la lecture : f() dit ce qui occupe le montage, 'lecture' ou 'main', ou rien. */
export const laisserPasser = (f) => { occupe = f; };
/** Vrai quand l'analyse doit attendre : le montage joue, la main est sur l'écran, ou l'appli est quittée. */
export const enAttente = () => (TACTILE && document.hidden ? 'quitte' : occupe() || null);
let lit = 0;
/** Attente à montrer à l'écran : seulement quand une lecture dure. Un doigt sur la frise ne met rien en pause aux yeux de la personne : le calcul reprend dès qu'il se lève. */
export const attenteVisible = () => { if (enAttente() !== 'lecture') { lit = 0; return false; } lit ||= performance.now(); return performance.now() - lit > 1500; };
const libre = async (signal) => { while (enAttente() && !signal?.aborted) await dodo(200); if (signal?.aborted) throw new Arret('Arrêté'); };
/** Rejette si, au retour dans l'appli, le calcul n'avance plus : le téléphone a pu fermer le lecteur vidéo. fait() compte les étapes finies. */
const bloqueAuRetour = (fait, signal) => new Promise((_, non) => { document.addEventListener('visibilitychange', async () => { if (document.hidden) return; const n = fait(); let calme = 0; while (calme < 3500 && fait() === n && !document.hidden && !signal.aborted) { await dodo(250); if (!enAttente()) calme += 250; } if (calme >= 3500 && fait() === n) non(new Error('Lecture arrêtée')); }, { signal }); });
/** Fait f() dès que l'appli est quittée : c'est le dernier moment pour enregistrer. */
const auDepart = (f, signal) => { document.addEventListener('visibilitychange', () => { if (document.hidden) f(); }, { signal }); addEventListener('pagehide', f, { signal }); };

/** Passages mesurés par une ancienne version de Braise : il leur manque le mouvement des arbres. */
const aCompleter = (m, de, a) => (m.genre === 'video' && !m.temporaire ? (m.reliefs ?? []).filter((z) => Number.isFinite(z.a) && !z.sol?.C && z.de < a && z.a > de) : []);
/** Vrai si l'analyse a quelque chose à faire sur ce passage. */
export const reliefAFaire = (m, de, a) => reliefManquant(m, de, a).length > 0 || aCompleter(m, de, a).length > 0;
const cleDe = (de, a) => `${de.toFixed(2)}_${a.toFixed(2)}`;
/** Mesure le relief d'un passage et le garde avec le fichier. suivi(0 à 1). Une analyse arrêtée en route reprend où elle en était. */
export async function mesurerRelief(m, de, a, suivi, signal) {
  const manque = reliefManquant(m, de, a), vieux = aCompleter(m, de, a), poids = (x, y) => Math.max(0.5, y - x), total = manque.reduce((s, [x, y]) => s + poids(x, y), 0) + vieux.reduce((s, z) => s + poids(z.de, z.a) * RELEVE, 0), commences = manque.length || vieux.length ? await lirePartiels(m) : []; let fait = 0; m.reliefs ??= [];
  for (const [x, y] of manque) {
    const debut = commences.find((p) => p.J && p.de <= x + 0.01 && p.a >= y - 0.01), [u, v] = debut ? [debut.de, debut.a] : m.genre === 'image' ? [0, 0] : [Math.max(0, x - 0.15), Math.min(m.duree, y + 0.15)], base = `${m.id}~${cleDe(u, v)}`;
    const z = await passage(m, u, v, commences.filter((p) => p.id === base || p.id.startsWith(`${base}~`)), (q) => suivi?.((fait + q * poids(x, y)) / total), signal); m.reliefs.push(z); fait += poids(x, y);
  }
  for (const z of vieux) { // le relief d'avant reste bon : seul le mouvement est relevé à nouveau
    const base = `${m.id}~v${cleDe(z.de, z.a)}`, r = await relever(m, z.de, z.a, `v${cleDe(z.de, z.a)}`, commences.filter((p) => p.id.startsWith(base)), (q) => suivi?.((fait + q * poids(z.de, z.a) * RELEVE) / total), signal, z);
    z.sol = { ...r.sol, C: await arbres({ ...z, sol: r.sol }, r.P) }; z.id += '-c'; fait += poids(z.de, z.a) * RELEVE;
  }
  if (manque.length || vieux.length) { await garder(m); await oublierPartiels(m); } return m.reliefs;
}
const RELEVE = 0.2; // part de la première étape dans la durée d'une analyse
const arbres = async (z, P) => { const w = ouvrir('./releve-ouvrier.js'); try { return await w.demander({ tache: 'arbres', z, P }); } finally { w.fermer(); } };
/** Première partie, courte : les images utiles du passage, le mouvement du sol et l'affichage du jeu. Le reste du calcul n'a plus besoin de la vidéo. ancien : relief déjà mesuré, dont il ne manque que le mouvement. */
async function relever(m, de, a, cle, gardes, suivi, signal, ancien = null) {
  const asp = m.largeur / m.hauteur, [L, H] = taillesDe(m), ips = borner(360 / Math.max(0.1, a - de), 3, 8), n = Math.max(1, Math.ceil((a - de) / MORCEAU - 1e-6)), U = Array.from({ length: n }, (_, k) => gardes.find((p) => p.U === k) ?? null), source = { fichier: m.fichier, legere: m.legere, largeur: m.largeur, hauteur: m.hauteur };
  const cours = new Map(); let pas = 0; const dire = () => { pas++; let s = U.filter(Boolean).length; for (const v of cours.values()) s += v; suivi(Math.min(1, s / n) * 0.92); };
  let equipe = []; dire(); // au retour, on repart du même pourcentage
  for (let essai = 0; ; essai++) { // quitter l'appli peut couper la lecture de la vidéo : les morceaux finis restent, les autres recommencent au retour
    await libre(signal); const reste = U.flatMap((u, k) => (u ? [] : [k])); if (!reste.length && equipe.length) break; const N = Math.max(1, Math.min(TACTILE ? 2 : 3, (navigator.hardwareConcurrency || 2) - 1, reste.length)), veille = new AbortController(); equipe = Array.from({ length: N }, () => ouvrir('./releve-ouvrier.js'));
    let etat = false; const guet = setInterval(() => { const v = !!enAttente(); if (v !== etat) { etat = v; for (const w of equipe) w.pause(v); } }, 100), stop = () => { for (const w of equipe) w.fermer(); }; signal?.addEventListener('abort', stop, { once: true });
    try {
      // Chaque ouvrier prend une suite de morceaux voisins, pour lire la vidéo d'un trait
      const parts = equipe.map((_, i) => reste.slice(Math.round((i * reste.length) / N), Math.round(((i + 1) * reste.length) / N)));
      await Promise.race([Promise.all(parts.map(async (l, i) => {
        while (l.length) {
          let f = 1; while (f < l.length && l[f] === l[f - 1] + 1) f++; const suite = l.splice(0, f); let k = suite[0];
          await equipe[i].demander({ tache: 'relever', source, de, a, ips, k0: k, k1: suite.at(-1), cote: COTE, L, H, sansImages: !!ancien }, [], ({ morceau, t }) => {
            if (morceau) { U[morceau.U] = morceau; cours.delete(i); k = morceau.U + 1; garderPartiel(m, `${cle}~u${String(morceau.U).padStart(4, '0')}`, morceau); } else cours.set(i, borner((t - de) / MORCEAU - k, 0, 1)); dire();
          });
        }
      })), bloqueAuRetour(() => pas, veille.signal)]); break;
    } catch (e) { if (signal?.aborted) throw new Arret('Arrêté'); stop(); if (essai > 3 && !document.hidden) throw e; console.warn('Analyse reprise', e); await dodo(300); } finally { veille.abort(); clearInterval(guet); signal?.removeEventListener('abort', stop); cours.clear(); }
  }
  const T = U.flatMap((u) => u.T), J = U.flatMap((u) => u.J), TS = U.flatMap((u) => u.TS), PS = U.flatMap((u) => u.PS), stop = () => { for (const w of equipe) w.fermer(); }; signal?.addEventListener('abort', stop, { once: true });
  try {
    if (!T.length) throw new Error('Aucune image lisible dans ce clip.'); let r = gardes.find((p) => p.fini);
    if (!r) {
      const saut = Math.max(1, Math.floor(T.length / 20)), court = !ancien && a - de < Math.min(6, m.duree * 0.8) && await chercherAffichage(m), hud = ancien ? ancien.hud : court || await equipe[0].demander({ tache: 'affichage', J: J.filter((_, i) => i % saut === 0), vl: asp >= 1 ? 480 : Math.round(480 * asp), vh: asp >= 1 ? Math.round(480 / asp) : 480 }); suivi(0.94);
      const N = equipe.length, S = await Promise.all(equipe.map((w, i) => w.demander({ tache: 'sols', PS: PS.slice(Math.round((i * PS.length) / N), Math.round(((i + 1) * PS.length) / N)), hud }))); r = { de, a, fini: true, hud, H: S.flat() }; garderPartiel(m, cle, r);
    }
    suivi(1); return { T, J, hud: r.hud, sol: { T: TS, H: r.H }, P: PS };
  } catch (e) { if (signal?.aborted) throw new Arret('Arrêté'); throw e; } finally { stop(); signal?.removeEventListener('abort', stop); }
}
const pair = (v) => Math.max(14, Math.round(v / 14) * 14), taillesDe = (m) => { const asp = m.largeur / m.hauteur; return [pair(asp >= 1 ? COTE : COTE * asp), pair(asp >= 1 ? COTE / asp : COTE)]; };
let passages = 0;
async function passage(...x) { passages++; try { return await mesurerPassage(...x); } finally { passages--; } }
async function mesurerPassage(m, de, a, gardes, suivi, signal) {
  const photo = m.genre === 'image', [L, H] = taillesDe(m), k = GARDE / COTE, l = Math.round(L * k), h = Math.round(H * k), q = REPERE / COTE, rl = Math.round(L * q), rh = Math.round(H * q), cle = cleDe(de, a), part = photo ? 0 : RELEVE, D = [], I = [], E = [], bas = [], haut = [];
  for (const p of gardes.filter((x) => x.D).sort((x, y) => x.i - y.i)) if (p.i === D.length) { D.push(...p.D); E.push(...p.E); bas.push(...p.bas); haut.push(...p.haut); }
  const r = photo ? { T: [0], J: [null], hud: null, sol: { T: [], H: [] } } : gardes.find((p) => p.J && p.U === undefined) ?? await relever(m, de, a, cle, gardes, (v) => suivi(v * part), signal), n = r.T.length;
  let range = D.length, dernier = performance.now(); const veille = new AbortController();
  const ranger = () => { if (photo || D.length === range) return; const i0 = range; range = D.length; dernier = performance.now(); return garderPartiel(m, `${cle}~${String(i0).padStart(5, '0')}`, { i: i0, D: D.slice(i0), E: E.slice(i0), bas: bas.slice(i0), haut: haut.slice(i0) }); }; auDepart(ranger, veille.signal);
  const stop = () => fermerRelief(); signal?.addEventListener('abort', stop, { once: true }); if (n) suivi(part + ((1 - part) * D.length) / n);
  try {
    const vus = D.length, pretes = new Map(), rendues = []; let suivante = 0, casse = false; // les images finies sont rangées dans l'ordre du clip
    const poser = () => { for (let x; (x = pretes.get(I.length)); ) { const i = I.length; pretes.delete(i); I.push(x.I); if (i >= vus) { D.push(x.D); E.push(x.E); bas.push(x.bas); haut.push(x.haut); suivi(part + (1 - part) * ((i + 1) / n)); } } if (D.length - range >= 12 || (D.length > range && performance.now() - dernier > 4000)) ranger(); };
    let partir; const lance = new Promise((ok) => { partir = ok; }); // les autres attendent que le premier ait chargé le réseau : il n'est téléchargé qu'une fois
    const travail = async (w) => {
      const rythme = new Rythme(0.15); if (w) await lance; try { while (!casse && (rendues.length || suivante < n)) {
        const i = rendues.shift() ?? suivante++, mesure = i >= vus; let x, duree = 0;
        for (let essai = 0; !x; essai++) try { if (mesure) await libre(signal); const t0 = performance.now(); x = await mesurer(w, { j: photo ? await createImageBitmap(m.image) : r.J[i], mesure, L, H, l, h, rl, rh }); duree = performance.now() - t0; }
        catch (e) {
          if (signal?.aborted) { casse = true; throw new Arret('Arrêté'); } const ferme = e instanceof Arret; console.warn('Mesure reprise', e); fermerUn(w); // fermé par un export, qui avait besoin de la mémoire : on recommence
          if (w && !ferme) { ensemble = 1; rendues.push(i); return; } // pas assez de mémoire pour deux : le premier finit seul
          if (essai > (ferme ? 8 : 1)) { casse = true; throw e; } await dodo(300);
        }
        pretes.set(i, x); poser(); if (mesure) { partir(); if (suivante < n) await souffler(rythme.repos(duree), signal); }
      } } finally { partir(); }
    };
    while (I.length < n) await Promise.all(Array.from({ length: Math.min(ensemble, n) }, (_, w) => travail(w)));
  } finally { veille.abort(); signal?.removeEventListener('abort', stop); }
  // Changements de plan : l'image n'a plus rien à voir avec celle d'avant
  const coupes = I.map((v, i) => { if (!i) return 0; const w = I[i - 1]; let e = 0; for (let o = 0; o < v.length; o += 16) e += Math.abs(v[o + 1] - w[o + 1]); return e / (v.length / 16) > 62 ? 1 : 0; });
  // L'échelle des distances varie un peu d'une image à l'autre : on l'adoucit, sauf d'un plan à l'autre
  const plan = []; let c = 0; for (const x of coupes) plan.push(c += x); const doux = (v) => v.map((_, i) => { let s = 0, w = 0; for (let j = Math.max(0, i - 8); j <= Math.min(v.length - 1, i + 8); j++) if (plan[j] === plan[i]) { const p = Math.exp(-((i - j) ** 2) / 18); s += v[j] * p; w += p; } return s / w; });
  const b = doux(bas), z = doux(haut);
  const fini = { de: photo ? 0 : de, a: photo ? Infinity : a, T: r.T, D, I, E, bas: b, haut: z.map((v, i) => Math.max(v, b[i] + 1e-3)), coupes, l, h, rl, rh, hud: r.hud, sol: r.sol, id: `${m.id}-${de.toFixed(2)}-${a.toFixed(2)}` };
  if (r.P) fini.sol = { ...r.sol, C: await arbres(fini, r.P) }; return fini;
}
// ---------- Relief d'une seule image ----------
/** Sur un téléphone, rien n'est calculé d'avance pendant qu'on monte : ça le ferait chauffer. Le style se voit tout de suite, d'après un relief estimé (relief-vite.js) ; seule une image qui reste longtemps à l'écran est vraiment mesurée. Le clip entier l'est pendant l'export, ou quand on le demande. */
export const SOBRE = TACTILE;
const SEULS = 8, OUBLI = 40000; let minuterie = 0;
/** Cherche l'affichage du jeu (carte, vie, armes) d'un clip, une seule fois : m.affichage. Deux dixièmes de seconde, sans réseau de neurones. */
export const chercherAffichage = (m) => (m.cadres ??= cadresDe(m).catch((e) => { console.warn('Affichage du jeu', e); return null; }).then((x) => (m.affichage = x)));
/** D'après les vignettes du clip, ou des images prises exprès s'il est trop court. */
async function cadresDe(m) {
  const l = m.vignettes?.liste ?? [], asp = m.largeur / m.hauteur, vl = asp >= 1 ? 480 : Math.round(480 * asp), vh = asp >= 1 ? Math.round(480 / asp) : 480, w = ouvrir('./releve-ouvrier.js'), n = l.length < 8 ? 16 : Math.min(16, l.length);
  try { if (l.length < 8) return await w.demander({ tache: 'affichage', source: { fichier: m.fichier, legere: m.legere, largeur: m.largeur, hauteur: m.hauteur }, instants: Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * m.duree), vl, vh }); const J = await Promise.all(Array.from({ length: n }, (_, i) => createImageBitmap(l[Math.floor(((i + 0.5) / n) * l.length)]))); return await w.demander({ tache: 'affichage', J, vl, vh }, J); } finally { w.fermer(); }
}
/** Mesure une seule image (toile, vignette ou points) du clip, prise à l'instant t. Renvoie un relief d'une image, comme pour une photo. */
export async function mesurerImage(m, t, image, cle = t.toFixed(3)) {
  const [L, H] = taillesDe(m), k = GARDE / COTE, q = REPERE / COTE, l = Math.round(L * k), h = Math.round(H * k), rl = Math.round(L * q), rh = Math.round(H * q); clearTimeout(minuterie);
  try {
    const j = await createImageBitmap(image), [x, hud] = await Promise.all([mesurer(0, { j, mesure: true, L, H, l, h, rl, rh }, [j]), chercherAffichage(m)]);
    return { id: `${m.id}-i${cle}`, de: t, a: t, T: [t], D: [x.D], I: [x.I], E: [x.E], bas: [x.bas], haut: [Math.max(x.haut, x.bas + 1e-3)], coupes: [0], l, h, rl, rh, hud, sol: { T: [], H: [] } };
  } finally { clearTimeout(minuterie); minuterie = setTimeout(() => { if (!passages) fermerRelief(); }, OUBLI); } // le réseau pèse lourd : il ne reste pas en mémoire si on ne s'en sert plus
}
export const tailleMesure = (m) => taillesDe(m);
export const garderSeul = (m, z) => { m.seuls = [z, ...(m.seuls ?? []).filter((x) => x.id !== z.id)].slice(0, SEULS); };
/** Relief utile à l'instant source s : { z, k, u } — entre la mesure k et la suivante, à la fraction u — ou null. */
export function reliefA(id, s) {
  const m = medias.get(id), z = m?.reliefs?.find((x) => s >= x.de - 0.05 && s <= x.a + 0.05); if (!z) { const seul = m?.seuls?.find((x) => Math.abs(x.de - s) < 0.008); return seul ? { z: seul, s, k: 0, u: 0 } : null; } const { T } = z; let a = 0, b = T.length - 1;
  while (a < b) { const c = (a + b + 1) >> 1; if (T[c] <= s + 1e-6) a = c; else b = c - 1; }
  if (a >= T.length - 1) return { z, s, k: a, u: 0 }; if (z.coupes[a + 1]) return { z, s, k: a, u: 0 }; return { z, s, k: a, u: borner((s - T[a]) / (T[a + 1] - T[a]), 0, 1) };
}
