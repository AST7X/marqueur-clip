// Analyses en arrière-plan : on continue à monter, ou on quitte le montage, pendant qu'elles avancent. Une pastille montre où elles en sont.
import { h, bouton, message } from './ui.js';
import { Arret } from './analyse.js';
import { medias, chargerMedias, analysesCommencees, lirePartiels, oublierPartiels } from './medias.js';
import { mesurerRelief, reliefManquant, fermerRelief } from './relief.js';
import { wav } from './son.js';

const file = []; let arret = null, tour = null, pastille = null, souffle = null, ecran = null, quandFini = () => {};
export const surFin = (f) => { quandFini = f; };
export const enCours = () => !!tour;
/** Vrai si ce fichier est en train d'être analysé, ou attend son tour. */
export const enAnalyse = (id) => file.some((t) => t.m.id === id);

/** Un souffle inaudible : tant qu'une page joue un son, l'iPhone la laisse en général travailler quand on passe à une autre appli. À appeler dans l'appui. */
function rester() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    if (!souffle) { const b = new AudioBuffer({ length: 96000, numberOfChannels: 1, sampleRate: 48000 }), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() - 0.5) * 1e-4; souffle = new Audio(URL.createObjectURL(new Blob([wav(b)], { type: 'audio/wav' }))); souffle.loop = true; }
    souffle.play().catch(() => {});
  } catch (e) { console.warn('Arrière-plan', e); }
}
const titre = (t) => { try { if (navigator.mediaSession && !souffle?.paused) navigator.mediaSession.metadata = t ? new MediaMetadata({ title: t, artist: 'Braise' }) : null; } catch {} };
const veiller = async () => { if (tour && !document.hidden) try { ecran = await navigator.wakeLock?.request('screen'); } catch {} };
document.addEventListener('visibilitychange', veiller);
document.addEventListener('pointerup', () => { if (tour && (!souffle || souffle.paused)) rester(); }); // analyse reprise toute seule : le son attend le premier appui

const duree = (s) => (s < 50 ? 'bientôt finie' : `encore ${Math.round(s / 60) || 1} min`);
function montrer(part, reste) {
  if (!pastille) { pastille = h('div.fond-tache', { role: 'status' }, h('i'), h('span', {}, h('b', {}, 'Analyse du clip'), h('small')), bouton('', stopper, { ic: 'fermer', 'aria-label': 'Arrêter l’analyse' })); document.body.append(pastille); }
  const p = Math.floor(part * 100); pastille.style.setProperty('--part', part); pastille.querySelector('b').textContent = `Analyse ${p} %`; pastille.querySelector('small').textContent = reste ? duree(reste) : 'tu peux continuer'; titre(`Analyse du clip, ${p} %`);
}
async function tourner() {
  const debut = performance.now(); let faits = 0, base = null; veiller();
  while (file.length) {
    const t = file[0], total = faits + file.reduce((s, x) => s + x.d, 0); arret = new AbortController(); montrer(faits / total);
    try {
      await mesurerRelief(t.m, t.de, t.a, (v) => { const part = (faits + v * t.d) / total, ici = performance.now(); base ??= [part, ici]; montrer(part, part - base[0] > 0.04 ? ((1 - part) * (ici - base[1])) / (part - base[0]) / 1000 : 0); }, arret.signal);
      faits += t.d; file.shift(); quandFini(t.m, true);
    } catch (e) { const voulu = e instanceof Arret || arret.signal.aborted; if (!voulu) { console.error(e); message('L’analyse n’a pas marché. Vérifie ta connexion et réessaie.', { erreur: true }); } const reste = file.splice(0); for (const x of reste) quandFini(x.m, false); }
  }
  fermerRelief(); pastille?.remove(); pastille = null; titre(''); souffle?.pause(); ecran?.release?.().catch(() => {}); ecran = null; arret = null;
  if (faits && performance.now() - debut > 8000) message('Analyse finie.');
}
const demarrer = () => (tour ??= tourner().finally(() => { tour = null; if (file.length) demarrer(); }));
/** Ajoute un passage à analyser. */
export function analyserEnFond(l) {
  for (const { m, de, a } of l) if (!file.some((t) => t.m === m && t.de <= de && t.a >= a)) file.push({ m, de, a, d: Math.max(0.5, a - de) });
  if (file.length) { rester(); demarrer(); }
}
/** Arrête tout et oublie ce qui était commencé. */
async function stopper() { const l = file.map((t) => t.m); await suspendre(); for (const m of l) await oublierPartiels(m); }
/** Arrête en gardant ce qui est fait : l'export prend la suite. */
export async function suspendre() { file.splice(1); arret?.abort(); await tour; }
/** Au démarrage : reprend les analyses coupées par la fermeture de la page. */
export async function reprendre() {
  for (const id of await analysesCommencees()) {
    await chargerMedias([id]); const m = medias.get(id); if (!m) continue; const l = (await lirePartiels(m)).filter((p) => p.J && reliefManquant(m, p.de, p.a).length);
    if (!l.length) { await oublierPartiels(m); continue; } for (const p of l) file.push({ m, de: p.de, a: p.a, d: Math.max(0.5, p.a - p.de) });
  }
  if (file.length) demarrer();
}
