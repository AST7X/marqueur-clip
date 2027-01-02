// Les kills d'un clip : trouvés en lisant l'écran du jeu, corrigés à la main, gardés avec le fichier.
import { garder } from './medias.js';
import { Arret } from './parcours.js';
import { killsDe } from './kills-donnees.js';

/** Version de la recherche : change quand elle s'améliore, pour refaire les anciennes. */
const VERSION = 1;
let ouvrier = null, numero = 0, repos; const attentes = new Map();
function demander(x, suivi, signal) {
  clearTimeout(repos); ouvrier ??= Object.assign(new Worker(new URL('./lecture-ouvrier.js', import.meta.url), { type: 'module' }), {
    onmessage: ({ data }) => { const t = attentes.get(data.n); if (!t) return; if (data.part !== undefined) return t.suivi?.(data.part); attentes.delete(data.n); if (data.erreur) t.non(data.erreur === 'Arrêté' ? new Arret('Arrêté') : new Error(data.erreur)); else t.oui(data.r); if (!attentes.size) repos = setTimeout(fermerLecture, 20000); },
    onerror: (e) => { for (const t of attentes.values()) t.non(new Error(e.message || 'La lecture de l’écran s’est arrêtée')); attentes.clear(); fermerLecture(); },
  });
  const n = ++numero; signal?.addEventListener('abort', () => ouvrier?.postMessage({ n, arret: true }), { once: true }); return new Promise((oui, non) => { attentes.set(n, { oui, non, suivi }); ouvrier.postMessage({ n, ...x }); });
}
/** Rend la mémoire de l'outil de lecture. */
export function fermerLecture() { clearTimeout(repos); ouvrier?.terminate(); ouvrier = null; }

const couvre = (m, de, a) => m.kills?.v === VERSION && m.kills.vus.some(([x, y]) => x <= de + 0.3 && y >= a - 0.3);
/** Vrai si ce passage a déjà été regardé. */
export const killsConnus = (m, de = 0, a = m.duree) => couvre(m, de, a);
/** Cherche les kills d'un passage. Ce qui a été corrigé à la main est gardé. refaire : même s'il a déjà été regardé, plus vite. */
export async function trouverKills(m, de = 0, a = m.duree, { suivi, signal, pas, repos, refaire } = {}) {
  if (refaire || !couvre(m, de, a)) {
    const l = await demander({ source: { fichier: m.fichier, legere: m.legere, duree: m.duree }, de, a, pas, repos }, suivi, signal), k = m.kills?.v === VERSION ? m.kills : { v: VERSION, vus: [], l: (m.kills?.l ?? []).filter((x) => x.main), non: m.kills?.non ?? [] };
    k.l = [...k.l.filter((x) => x.main || x.t < de || x.t > a), ...l.filter((x) => !k.non.some((t) => Math.abs(t - x.t) < 0.8) && !k.l.some((y) => y.main && Math.abs(y.t - x.t) < 0.8))].sort((x, y) => x.t - y.t); k.vus.push([de, a]); m.kills = k; await garder(m);
  }
  return killsDe(m, de, a);
}
/** Note des kills déjà connus sur un fichier qui vient d'être découpé dans un autre. */
export function poserKills(m, l) { m.kills = { v: VERSION, vus: [[0, m.duree]], l, non: [] }; return garder(m); }
const ouvrir = (m) => (m.kills ??= { v: VERSION, vus: [], l: [], non: [] });
/** Ajoute un kill à la main. */
export function ajouterKill(m, t) { const k = ouvrir(m); if (k.l.some((x) => Math.abs(x.t - t) < 0.25)) return false; k.l.push({ t, genre: 'elim', nom: '', main: true }); k.l.sort((a, b) => a.t - b.t); garder(m); return true; }
/** Enlève un kill : il ne reviendra pas à la prochaine recherche. */
export function enleverKill(m, kill) { const k = ouvrir(m); k.l = k.l.filter((x) => x !== kill); if (!kill.main) k.non.push(kill.t); garder(m); }
