// Analyses en arrière-plan : on continue à monter, ou on quitte le montage, pendant qu'elles avancent. La pastille de finale.js montre où elles en sont.
import { message } from './ui.js';
import { charger, fermer } from './finale.js';
import { Arret } from './parcours.js';
import { medias, chargerMedias, analysesCommencees, lirePartiels, oublierPartiels } from './medias.js';
import { mesurerRelief, reliefAFaire, fermerRelief, enAttente, attenteVisible, SOBRE } from './relief.js';

const file = []; let arret = null, tour = null, ecran = null, quandFini = () => {}, suite = () => false;
/** f(m, panne) : l'analyse de ce fichier est finie, ou s'est arrêtée ; lecture() : vrai si une lecture complète vient ensuite. */
export const surFin = (f, lecture) => { quandFini = f; suite = lecture; };
export const enCours = () => !!tour;
// Sur un téléphone, la qualité finale se charge toute seule, sauf pour les clips où on a arrêté le chargement ; ce refus survit à la fermeture de la page
const REFUS = 'braise-refus', lireRefus = () => { try { return JSON.parse(localStorage.getItem(REFUS) ?? '[]'); } catch { return []; } };
/** Vrai si ce fichier peut être calculé en arrière-plan. */
export const estVoulu = (id) => !SOBRE || !lireRefus().includes(id);
/** Note que la personne ne veut plus, ou veut à nouveau, charger la qualité finale de ce fichier. */
export function vouloir(id, oui) { try { const l = lireRefus().filter((x) => x !== id); if (!oui) l.push(id); if (l.length) localStorage.setItem(REFUS, JSON.stringify(l.slice(-60))); else localStorage.removeItem(REFUS); } catch { /* stockage refusé */ } }
/** Vrai si ce fichier est en train d'être analysé, ou attend son tour. */
export const enAnalyse = (id) => file.some((t) => t.m.id === id);

// Quitter l'appli met l'analyse en pause : elle reprend au retour, au même point
const veiller = async () => { if (tour && !document.hidden) try { ecran = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', veiller);

let etat = [null, 0]; const ecrire = () => charger(0, ...etat, attenteVisible(), stopper);
async function tourner() {
  let actif = 0, vu = performance.now(), faits = 0; const reperes = []; veiller();
  // Le temps restant ne compte que les moments où l'analyse travaille, sur sa vitesse des 40 dernières secondes
  const horloge = setInterval(() => { const ici = performance.now(); if (!enAttente()) actif += Math.min(1000, ici - vu); vu = ici; ecrire(); }, 250);
  const estimer = (part) => { reperes.push([part, actif]); while (reperes.length > 2 && actif - reperes[1][1] > 40000) reperes.shift(); const [p0, t0] = reperes[0]; return actif - t0 > 5000 && part - p0 > 0.003 ? ((1 - part) * (actif - t0)) / (part - p0) / 1000 : 0; };
  while (file.length) {
    const t = file[0], total = faits + file.reduce((s, x) => s + x.d, 0); arret = new AbortController(); ecrire();
    try {
      await mesurerRelief(t.m, t.de, t.a, (v) => { const part = (faits + v * t.d) / total; etat = [part, estimer(part)]; ecrire(); }, arret.signal);
      faits += t.d; file.shift(); quandFini(t.m);
    } catch (e) { const voulu = e instanceof Arret || arret.signal.aborted; if (!voulu) { console.error(e); message('L’analyse n’a pas marché. Vérifie ta connexion et réessaie.', { erreur: true }); } const reste = file.splice(0); for (const x of reste) quandFini(x.m, !voulu); }
  }
  if (faits && actif > 8000 && !suite()) message('Analyse finie.');
  clearInterval(horloge); fermerRelief(); etat = [null, 0]; ecran?.release?.().catch(() => {}); ecran = null; arret = null;
}
let retenu = false;
const demarrer = () => retenu ? null : (tour ??= tourner().finally(() => { tour = null; if (file.length) demarrer(); else if (!suite()) fermer(); }));
/** Ajoute un passage à analyser. */
export function analyserEnFond(l) {
  for (const { m, de, a } of l) if (!file.some((t) => t.m === m && t.de <= de && t.a >= a)) file.push({ m, de, a, d: Math.max(0.5, a - de) });
  if (file.length) demarrer(); if (retenu && file.length) message('L’analyse commencera quand ta vidéo sera créée.');
}
/** Arrête tout et oublie ce qui était commencé. */
async function stopper() { const l = file.map((t) => t.m); for (const m of l) vouloir(m.id, false); await suspendre(); for (const m of l) await oublierPartiels(m); }
async function suspendre() { file.splice(1); arret?.abort(); await tour; }
/** Pendant un export, les analyses attendent : ce qui est fait est gardé, et la suite reprend quand on les relâche. */
export async function retenir(v) { if (v === retenu) return; retenu = v; if (v) { const l = [...file]; arret?.abort(); await tour; for (const t of l) if (!file.includes(t)) file.push(t); } else if (file.length) demarrer(); }
/** Au démarrage : reprend les analyses coupées par la fermeture de la page. */
export async function reprendre() {
  for (const id of await analysesCommencees()) {
    if (!estVoulu(id)) continue; // ce qui est fait reste gardé : l'export s'en servira
    await chargerMedias([id]); const m = medias.get(id); if (!m) continue; const l = new Map((await lirePartiels(m)).filter((p) => p.J && reliefAFaire(m, p.de, p.a)).map((p) => [`${p.de}_${p.a}`, p]));
    if (!l.size) { await oublierPartiels(m); continue; } for (const p of l.values()) file.push({ m, de: p.de, a: p.a, d: Math.max(0.5, p.a - p.de) });
  }
  if (file.length) demarrer();
}
