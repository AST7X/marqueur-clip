// Chargement de la qualité finale : une seule pastille pour les deux étapes, l'analyse du clip puis sa lecture complète. Tant qu'elle est là, la vidéo ne montre qu'un aperçu rapide, et la pastille le dit.
import { h, bouton, message, pile, logoPlat } from './ui.js';

const PART = 'braise-part-analyse'; let e = null, suivra = () => false, vivant = () => false, lancer = () => {};
/** suite() : vrai si une lecture complète viendra après l'analyse en cours ; actif() : vrai tant qu'un calcul avance ou va commencer ; lire() : lance la lecture. */
export const surFinale = (x) => { ({ suite: suivra, actif: vivant, lire: lancer } = x); };
/** Part de l'analyse dans tout le chargement, apprise sur cet appareil. */
const partAnalyse = () => { let v = 0; try { v = Number(localStorage.getItem(PART)); } catch { /* stockage refusé */ } return v > 0.1 && v < 0.95 ? v : 0.65; };
const duree = (s) => (s < 50 ? 'bientôt prêt' : `encore ${Math.round(s / 60) || 1} min`);

/** Montre où en est une étape (0 : analyse, 1 : lecture complète). part : de 0 à 1, ou null si on ne sait pas encore ; reste : secondes, ou 0 ; attend : la lecture passe devant ; stop() : la personne n'en veut plus. */
export function charger(etape, part, reste, attend, stop) {
  if (!e) {
    const logo = logoPlat(), el = h('div.fond-tache.finale', { role: 'status' }, h('i'), logo, h('span', {}, h('b'), h('small')), bouton('', () => e?.stop(), { ic: 'fermer', 'aria-label': 'Arrêter le chargement de la qualité finale' }));
    e = { el, logo, k: partAnalyse(), totaux: [0, 0], premiere: etape, debut: performance.now(), garde: setInterval(() => { if (!vivant()) fermer(); }, 1500) }; pile().append(el);
  }
  e.etape = etape; e.stop = stop; const suite = etape === 0 && suivra(), a = etape ? (e.premiere ? 0 : e.k) : 0, b = etape || !suite ? 1 : e.k, v = a + (b - a) * (part ?? 0); if (reste && part < 0.97) e.totaux[etape] = reste / (1 - part);
  const s = reste ? reste + (suite ? (e.totaux[0] * (1 - e.k)) / e.k : 0) : 0, { el } = e; e.part = Math.max(e.etape === e.vue ? 0 : e.part ?? 0, v); e.vue = etape; e.logo.niveau(e.part); el.style.setProperty('--part', e.part); el.classList.toggle('pause', !!attend);
  el.querySelector('b').textContent = `Qualité finale ${Math.floor(e.part * 100)} %`; el.querySelector('small').textContent = attend ? 'En pause pendant la lecture' : `Aperçu rapide en attendant${s && e.part > 0.04 ? `, ${duree(s)}` : ''}`;
}
/** Vrai pendant le chargement. */
export const enChargement = () => !!e;
/** Enlève la pastille. prete : la lecture montre maintenant la qualité finale. */
export function fermer(prete = false) {
  if (!e) return; const { el, garde, totaux: [a, b], debut } = e; clearInterval(garde); el.remove(); e = null; if (!prete) return;
  if (a && b) try { localStorage.setItem(PART, (a / (a + b)).toFixed(3)); } catch { /* stockage refusé */ }
  if (performance.now() - debut > 4000) message('Qualité finale prête.', { action: ['Regarder', lancer], duree: 7000 });
}
