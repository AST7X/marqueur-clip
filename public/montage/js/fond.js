// Analyses en arrière-plan : on continue à monter, ou on quitte le montage, pendant qu'elles avancent. Une pastille montre où elles en sont.
import { h, bouton, message, pile } from './ui.js';
import { Arret } from './parcours.js';
import { medias, chargerMedias, analysesCommencees, lirePartiels, oublierPartiels } from './medias.js';
import { mesurerRelief, reliefAFaire, fermerRelief, enAttente, attenteVisible, SOBRE } from './relief.js';

const file = []; let arret = null, tour = null, pastille = null, ecran = null, quandFini = () => {};
export const surFin = (f) => { quandFini = f; };
export const enCours = () => !!tour;
// Sur un téléphone, seuls les clips pour lesquels on l'a demandé sont calculés d'avance ; la demande survit à la fermeture de la page
const VOULUS = 'braise-voulus', lireVoulus = () => { try { return JSON.parse(localStorage.getItem(VOULUS) ?? '[]'); } catch { return []; } };
/** Vrai si ce fichier peut être calculé en arrière-plan. */
export const estVoulu = (id) => !SOBRE || lireVoulus().includes(id);
/** Note que la personne veut, ou ne veut plus, calculer ce fichier d'avance. */
export function vouloir(id, oui) { try { const l = lireVoulus().filter((x) => x !== id); if (oui) l.push(id); if (l.length) localStorage.setItem(VOULUS, JSON.stringify(l.slice(-30))); else localStorage.removeItem(VOULUS); } catch { /* stockage refusé */ } }
/** Vrai si ce fichier est en train d'être analysé, ou attend son tour. */
export const enAnalyse = (id) => file.some((t) => t.m.id === id);

// Quitter l'appli met l'analyse en pause : elle reprend au retour, au même point
const veiller = async () => { if (tour && !document.hidden) try { ecran = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', veiller);

const duree = (s) => (s < 50 ? 'bientôt finie' : `encore ${Math.round(s / 60) || 1} min`);
let etat = null;
function montrer(part, reste) {
  if (!pastille) { pastille = h('div.fond-tache', { role: 'status' }, h('i'), h('span', {}, h('b', {}, 'Analyse du clip'), h('small')), bouton('', stopper, { ic: 'fermer', 'aria-label': 'Arrêter l’analyse' })); pile().append(pastille); }
  etat = part === null ? null : [part, reste]; ecrire();
}
function ecrire() {
  if (!pastille) return; if (!etat) { pastille.querySelector('b').textContent = 'Analyse du clip'; pastille.querySelector('small').textContent = 'un instant'; return; }
  const [part, reste] = etat, attend = attenteVisible(); pastille.style.setProperty('--part', part); pastille.classList.toggle('pause', !!attend);
  pastille.querySelector('b').textContent = `Analyse ${Math.floor(part * 100)} %`; pastille.querySelector('small').textContent = attend ? 'attend la fin de la lecture' : reste ? duree(reste) : 'tu peux continuer';
}
async function tourner() {
  let actif = 0, vu = performance.now(), faits = 0; const reperes = []; veiller();
  // Le temps restant ne compte que les moments où l'analyse travaille, sur sa vitesse des 40 dernières secondes
  const horloge = setInterval(() => { const ici = performance.now(); if (!enAttente()) actif += Math.min(1000, ici - vu); vu = ici; ecrire(); }, 250);
  const estimer = (part) => { reperes.push([part, actif]); while (reperes.length > 2 && actif - reperes[1][1] > 40000) reperes.shift(); const [p0, t0] = reperes[0]; return actif - t0 > 5000 && part - p0 > 0.003 ? ((1 - part) * (actif - t0)) / (part - p0) / 1000 : 0; };
  while (file.length) {
    const t = file[0], total = faits + file.reduce((s, x) => s + x.d, 0); arret = new AbortController(); if (!etat) montrer(null);
    try {
      await mesurerRelief(t.m, t.de, t.a, (v) => { const part = (faits + v * t.d) / total; montrer(part, estimer(part)); }, arret.signal);
      faits += t.d; file.shift(); quandFini(t.m, true);
    } catch (e) { const voulu = e instanceof Arret || arret.signal.aborted; if (!voulu) { console.error(e); message('L’analyse n’a pas marché. Vérifie ta connexion et réessaie.', { erreur: true }); } const reste = file.splice(0); for (const x of reste) quandFini(x.m, false); }
  }
  clearInterval(horloge); fermerRelief(); pastille?.remove(); pastille = etat = null; ecran?.release?.().catch(() => {}); ecran = null; arret = null;
  if (faits && actif > 8000) message('Analyse finie.');
}
let retenu = false;
const demarrer = () => retenu ? null : (tour ??= tourner().finally(() => { tour = null; if (file.length) demarrer(); }));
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
