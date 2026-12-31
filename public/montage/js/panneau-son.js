// Panneaux du son : musiques, bruitages, volume, égaliseur et voix.
import * as P from './projet.js';
import { h, bouton, curseur, interrupteur, choix, message, progression } from './ui.js';
import { importer } from './medias.js';
import { VOIX, BANDES, EGALISEURS, FAMILLES_BRUITS, bruitage, volumeIdeal, baisserSousLaVoix, wav } from './son.js';
import { familles, favorisParmi, chercher, tuile, RIEN, VIDE } from './favoris.js';
import { secondes } from './panneau-image.js';

let famille = 'Passages', ecoute;
export const LISTE_BRUITS = Object.entries(FAMILLES_BRUITS).flatMap(([f, l]) => Object.entries(l).map(([k, nom]) => [k, nom, f]));
/** Joue un bruitage tout de suite, pour l'entendre avant de l'ajouter. */
async function ecouter(fichier) { const son = new Audio(URL.createObjectURL(fichier)); setTimeout(() => URL.revokeObjectURL(son.src), 30000); ecoute?.pause(); ecoute = son; try { await son.play(); } catch { /* lecture refusée : le son est quand même ajouté */ } }
/** Boutons des bruitages : un toucher les joue et les pose à la tête de lecture. */
export const boutonsBruits = (app, l) => h('div.bruitages', {}, l.map(([k, nom]) => tuile(h('button', { type: 'button', onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { const f = await bruitage(k); ecouter(f); app.ajouter([await importer(f, { nom })], 'son', { garder: true }); message(`« ${nom} » ajouté à la tête de lecture.`); } finally { b.disabled = false; } } }, h('span', {}, nom)), 'bruits', k, nom)));
export const audio = {
  titre: 'Ajouter un son', corps: (app) => {
    const z = h('div'), poser = (l, vide) => z.replaceChildren(l.length ? boutonsBruits(app, l) : h('p.aide', {}, vide)), montrer = (f) => { famille = f; poser(f === 'Favoris' ? favorisParmi('bruits', LISTE_BRUITS) : LISTE_BRUITS.filter((x) => x[2] === f), VIDE); }; montrer(famille);
    return [bouton('Importer une musique', () => app.importer('son'), { ic: 'musique', classe: 'plein' }), boutonMicro(app), bouton('Voix off : j’écris, une voix lit', () => app.panneau('voixoff'), { ic: 'voixoff', classe: 'plein' }), h('h3', {}, 'Bruitages'), familles(Object.keys(FAMILLES_BRUITS), famille, montrer, (q) => poser(chercher(q, LISTE_BRUITS), RIEN)), z, h('p.aide', {}, 'Ces bruitages sont fabriqués par l’appli : utilise-les librement, même dans une vidéo monétisée.')];
  },
};
const attendre = async (titre, fn) => { const pr = progression(titre, { annulable: false }); pr.avance(null); try { return await fn(); } catch (e) { console.error(e); message('Ce son n’a pas pu être analysé.', { erreur: true }); return undefined; } finally { pr.fermer(); } };
export const volume = {
  titre: 'Volume', corps: (app) => {
    const c = app.clip, fin = () => app.change(), refaire = () => { app.change(); app.panneau('volume'); }, d = P.dureeClip(c), pts = c.volumes ?? [], ici = pts.find((q) => Math.abs(q.t - app.local) < 0.08);
    return [curseur('Volume', { min: 0, max: 3, valeur: c.volume, defaut: 1, lire: (v) => `${Math.round(v * 100)} %`, change: (v) => { c.volume = v; }, fin }),
      h('div.actions', {}, bouton('Volume idéal', async () => { const v = await attendre('Mesure du volume', () => volumeIdeal(c)); if (v === undefined) return; if (v === null) return message('Ce clip est silencieux.'); c.volume = v; refaire(); message(`Volume réglé à ${Math.round(v * 100)} %.`); }, { ic: 'ideal' }),
        c.genre === 'son' && !c.parole && bouton('Baisser quand ça parle', async () => { const l = await attendre('Écoute des voix', () => baisserSousLaVoix(app.p, c)); if (l === undefined) return; if (!l) return message('Aucune voix trouvée sous cette musique.'); c.volumes = l; refaire(); message('La musique baisse quand quelqu’un parle.'); }, { ic: 'baisser' }),
        c.volume > 0 ? bouton('Couper le son', () => { c.volume = 0; refaire(); }) : bouton('Remettre le son', () => { c.volume = 1; refaire(); })),
      curseur('Apparition', { min: 0, max: Math.min(5, d), pas: 0.1, valeur: c.fonduE, defaut: 0, lire: secondes, change: (v) => { c.fonduE = v; }, fin }), curseur('Disparition', { min: 0, max: Math.min(5, d), pas: 0.1, valeur: c.fonduS, defaut: 0, lire: secondes, change: (v) => { c.fonduS = v; }, fin }),
      curseur('Gauche, droite', { min: -1, max: 1, valeur: c.pano ?? 0, defaut: 0, lire: (v) => (Math.abs(v) < 0.02 ? 'centre' : `${Math.round(Math.abs(v) * 100)} % ${v < 0 ? 'gauche' : 'droite'}`), change: (v) => { c.pano = Math.abs(v) < 0.04 ? 0 : v; }, fin }),
      h('h3', {}, 'Volume qui change pendant le clip'), h('p.aide', {}, 'Pose un point, avance, pose-en un autre et règle son volume. La ligne se voit sur la frise.'),
      ici ? [curseur('Volume à cet endroit', { min: 0, max: 2, valeur: ici.v, defaut: 1, lire: (v) => `${Math.round(v * 100)} %`, change: (v) => { ici.v = v; }, fin }), bouton('Enlever ce point', () => { c.volumes = pts.filter((q) => q !== ici); refaire(); }, { classe: 'discret' })]
        : bouton('Poser un point ici', () => { const v = P.volumeA({ ...c, volume: 1 }, app.local); c.volumes = [...pts, { t: app.local, v }].sort((a, b) => a.t - b.t); refaire(); }, { ic: 'cle' }),
      pts.length > 0 && bouton(`Effacer les ${pts.length} points`, () => { c.volumes = []; refaire(); }, { classe: 'discret' })];
  },
};
export const egaliseur = {
  titre: 'Égaliseur', corps: (app) => {
    const c = app.clip, eq = c.eq ? [...c.eq] : [0, 0, 0, 0, 0], fin = () => app.change(), refaire = () => { app.change(); app.panneau('egaliseur'); }, actuel = Object.entries(EGALISEURS).find(([, [, v]]) => v.every((x, i) => x === eq[i]))?.[0], db = (v) => `${v > 0 ? '+' : ''}${Math.round(v)} dB`;
    return [choix(Object.entries(EGALISEURS).map(([k, [n]]) => [k, n]), actuel, (k) => { c.eq = k === 'neutre' ? null : [...EGALISEURS[k][1]]; refaire(); }, { classe: 'large' }), BANDES.map(([nom], i) => curseur(nom, { min: -18, max: 18, pas: 1, valeur: eq[i], defaut: 0, lire: db, change: (v) => { eq[i] = v; c.eq = eq; }, fin })),
      curseur('Égaliser les écarts de volume', { min: 0, max: 1, valeur: c.compresseur ?? 0, defaut: 0, change: (v) => { c.compresseur = v; }, fin })];
  },
};
export const voix = {
  titre: 'Voix', corps: (app) => { const c = app.clip; return [
    interrupteur('Réduire le bruit de fond', c.debruiter, (v) => { c.debruiter = v; app.change(); }, 'Souffle, ventilateur, grésillement.'), interrupteur('Rendre la voix plus claire', c.clarifier, (v) => { c.clarifier = v; app.change(); }, 'Voix plus présente et volume plus régulier.'),
    curseur('Hauteur de la voix', { min: -12, max: 12, pas: 1, valeur: c.ton ?? 0, defaut: 0, lire: (v) => (v ? `${v > 0 ? '+' : ''}${v} demi-tons` : 'normale'), change: (v) => { c.ton = v; }, fin: () => app.change() }),
    h('h3', {}, 'Changer la voix'), choix(Object.entries(VOIX), c.voix, (v) => { c.voix = v; app.change(); }, { classe: 'large' })]; },
};

export function boutonMicro(app) {
  let r;
  const b = bouton('Enregistrer ma voix', async () => {
    if (r) { r.stop(); return; }
    const session = (type) => { if (navigator.audioSession) navigator.audioSession.type = type; }; session('play-and-record');
    let flux; try { flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { session('playback'); return message('Le micro est bloqué. Autorise-le dans les réglages de ton navigateur pour ce site.', { erreur: true }); }
    const bouts = [], debut = app.t; r = new MediaRecorder(flux); r.ondataavailable = (e) => bouts.push(e.data);
    r.onstop = async () => {
      flux.getTracks().forEach((t) => t.stop()); session('playback'); const type = r.mimeType; r = null; b.classList.remove('enregistre'); b.lastChild.textContent = 'Enregistrer ma voix';
      try { // Repasse en WAV : les enregistrements du navigateur n'indiquent pas toujours leur durée
        const x = new OfflineAudioContext(1, 1, 48000), s = await x.decodeAudioData(await new Blob(bouts, { type }).arrayBuffer()), m = await importer(new File([wav(s)], 'Ma voix.wav', { type: 'audio/wav' }), { nom: 'Ma voix' });
        app.p.sons.push(P.nouveauClip('son', { media: m.id, a: m.duree, debut, parole: true })); app.change(); message('Ta voix est ajoutée sur la frise.');
      } catch (e) { console.error(e); message('L’enregistrement n’a pas pu être lu. Réessaie.', { erreur: true }); }
    };
    r.start(500); b.classList.add('enregistre'); b.lastChild.textContent = 'Arrêter l’enregistrement';
  }, { ic: 'micro', classe: 'plein' });
  return b;
}
