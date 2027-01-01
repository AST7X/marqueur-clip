// Panneau « Rendu IA » : image ultra réaliste, lumière et matières refaites, images créées, agrandissement par réseau de neurones. Et le style TikTok.
import { h, bouton, curseur, interrupteur, message, TACTILE } from './ui.js';
import { RENDUS, RENDU_NEUTRE, reglagesRendu, veutRelief } from './rendu.js';
import { grille, vignetteRendu } from './vignettes.js';
import { comparer } from './panneau-couleur.js';
import { medias } from './medias.js';
import { reliefManquant, reliefAFaire, chercherAffichage, SOBRE } from './relief.js';
import { analyserEnFond, enAnalyse, estVoulu, vouloir } from './fond.js';
import { copiePour, enPreparation, redemander } from './prerendu.js';
import { cadrer } from './cadrage.js';
import { matieres, chargerMatieres } from './matieres.js';
import * as P from './projet.js';

const CURSEURS = [['fidele', 'Couleurs et profondeur du jeu'], ['ambiance', 'Coucher de soleil'], ['hdr', 'Force du 4K HDR'], ['reel', 'Réalisme'], ['photo', 'Couleurs de photo'], ['matiere', 'Arbres, herbe et matières'], ['brume', 'Brume au loin'], ['details', 'Détails'], ['contours', 'Effacer les contours noirs']], PLUS = [['lumiere', 'Lumière et ombres'], ['eclat', 'Éclat'], ['couleurs', 'Couleurs vives'], ['peinture', 'Textures lissées']];
const aMesurer = (c) => { const m = medias.get(c.media); return m && veutRelief(c.rendu) && reliefManquant(m, c.de, c.a).length > 0; };
/** Mesure en arrière-plan le relief des clips qui en ont besoin. Sur un téléphone, seulement les photos (un instant) et les clips demandés. À appeler dans l'appui. */
export const analyser = (clips) => analyserEnFond(clips.filter((c) => medias.get(c.media) && (c.genre === 'image' || estVoulu(c.media)) && veutRelief(c.rendu) && reliefAFaire(medias.get(c.media), c.de, c.a)).map((c) => ({ m: medias.get(c.media), de: c.de, a: c.a })));
export const renduia = {
  titre: 'Style DLSS 5', aide: 'Rend l’image réaliste : vraies feuilles sur les arbres, brins d’herbe, tissu, mèches de cheveux, roche. Le décor, le ciel et les couleurs du jeu restent les mêmes, en plus net et plus profond.', corps: (app) => {
    const c = app.clip; if (!c) return []; const film = medias.get(c.media); if (!matieres) chargerMatieres().catch((e) => console.warn(e)); if (film?.apercusFaits && !film.cadres) chercherAffichage(film).then((x) => x && app.rendreBientot()); const r = c.rendu, refaire = () => { app.change(); app.panneau('renduia'); }, fin = () => app.change(), vif = () => app.rendreBientot();
    const mesurer = (l = [c]) => { analyser(l); app.panneau('renduia'); };
    const pareil = r && Object.keys(RENDUS).find((k) => [...CURSEURS, ...PLUS].every(([n]) => (RENDUS[k][n] ?? 0) === (r[n] ?? 0))), reglette = ([n, nom]) => curseur(nom, { min: 0, max: 1, valeur: r[n] ?? 0, defaut: 0, change: (v) => { r[n] = v; vif(); }, fin });
    const partout = () => { for (const x of app.p.principale) if (x !== c) { x.rendu = structuredClone(c.rendu); if (x.genre === 'video') x.fluide = c.fluide; } app.change(); message('Le style DLSS 5 est réglé pareil sur tous les clips.', { action: ['Annuler', () => app.voyager(-1)] }); mesurer(app.p.principale); };
    return [interrupteur('Style DLSS 5', !!r, (v) => { c.rendu = v ? RENDU_NEUTRE() : null; refaire(); if (v) mesurer(); }),
      r && [grille(Object.entries(RENDUS).map(([k, x]) => [k, x.nom]), pareil, (k) => { Object.assign(r, reglagesRendu(k)); refaire(); mesurer(); }, vignetteRendu),
        SOBRE && c.genre === 'video' ? veutRelief(r) && lectureComplete(app, c) : aMesurer(c) && (enAnalyse(c.media) ? h('p.aide.encours', {}, 'Analyse en cours : continue ton montage, le réalisme apparaîtra tout seul. Si tu quittes Braise, l’analyse se met en pause et reprend au même endroit à ton retour.')
          : h('div.actions', {}, bouton('Analyser le clip', () => mesurer(), { classe: 'principal' }), h('p.aide', {}, 'Le réalisme apparaît après l’analyse. Sinon, elle se fera pendant l’export.'))),
        CURSEURS.map(reglette), h('details', {}, h('summary', {}, 'Autres réglages'), PLUS.map(reglette)),
        veutRelief(r) && interrupteur('Protéger l’affichage du jeu', r.cadres !== false, (v) => { r.cadres = v; fin(); }, 'La carte, la vie et les armes restent nettes et lisibles.'),
        TACTILE && c.genre === 'video' && interrupteur('Style complet pendant la lecture', app.styleComplet, (v) => { app.styleComplet = v; }, 'La lecture risque de ramer. Sans ce réglage, elle montre déjà les couleurs, l’herbe, les feuilles et le bois, en un peu moins fin qu’à l’arrêt.'),
        h('h3', {}, 'Dans la vidéo exportée'),
        interrupteur('Agrandissement par IA', r.agrandir, (v) => { r.agrandir = v; fin(); }, 'Un réseau de neurones recrée les détails quand l’image est agrandie, par exemple du 1080p vers la 4K. L’export est plus long.'),
        c.genre === 'video' && interrupteur('Images créées', c.fluide, (v) => { c.fluide = v; fin(); }, 'Ajoute les images manquantes pour aller jusqu’à 120 par seconde.')],
      h('div.actions', {}, r && comparer(app, c, { rendu: null }), app.p.principale.includes(c) && app.p.principale.length > 1 && bouton('Mettre partout', partout)),
      h('p.aide', {}, 'Le vrai DLSS appartient à NVIDIA et demande une carte graphique RTX. Ce mode-ci est fait pour marcher sur ton téléphone.')];
  },
};

/** Sur un téléphone : ce que montre la lecture, et le bouton pour la calculer en entier d'avance. */
function lectureComplete(app, c) {
  const m = medias.get(c.media), rel = 'À l’arrêt, tu vois le vrai résultat tout de suite. La vidéo exportée l’a du début à la fin.';
  if (copiePour(c, m, app.p)) return h('p.aide', {}, 'La lecture montre déjà le vrai résultat.');
  if (estVoulu(c.media) && (enAnalyse(c.media) || enPreparation(c.media) || !aMesurer(c))) return h('p.aide.encours', {}, 'La lecture complète se prépare : continue ton montage. Si tu quittes Braise, elle reprendra au même endroit à ton retour.');
  const demander = () => { redemander(c.media); vouloir(c.media, true); analyser([c]); app.rendreBientot(); app.panneau('renduia'); };
  return [h('p.aide', {}, rel), h('details', {}, h('summary', {}, 'Voir aussi le vrai résultat pendant la lecture'), h('p.aide', {}, 'Pour ne pas faire chauffer ton téléphone, la lecture montre le style en un peu moins fin qu’à l’arrêt. Tu peux la faire calculer en entier : ça prend quelques minutes, et le téléphone chauffe pendant ce temps.'), h('div.actions', {}, bouton('Préparer la lecture complète', demander)))];
}
/** Style des vidéos TikTok : vertical, couleurs fortes, lueur douce, netteté, puis export en 4K 120. */
export const styletiktok = {
  titre: 'Style TikTok', aide: 'Vidéo verticale, couleurs fortes, lueur douce et netteté, prête pour la 4K à 120 images par seconde.', corps: (app) => {
    const p = app.p, oui = p.finition > 0, refaire = () => { app.change(); app.panneau('styletiktok'); };
    const mettre = async (v) => { p.finition = v ? 1 : 0; if (v) { P.changerFormat(p, '9:16'); await cadrer(p); } if (app.p === p) refaire(); };
    return [interrupteur('Style TikTok', oui, mettre, 'Passe le montage en 9:16 et applique le style à toute la vidéo.'),
      oui && [curseur('Force', { min: 0.05, max: 1, valeur: p.finition, defaut: 1, change: (v) => { p.finition = v; app.rendreBientot(); }, fin: () => app.change() }),
        h('p.aide', {}, 'À l’export, quand l’action est trop rapide, la vraie image est gardée à la place d’une image créée.'),
        h('div.actions', {}, bouton('Exporter en 4K 120', () => app.exporter({ petit: 2160, ips: 120 }), { classe: 'principal' }), bouton('Version galerie 1080p 60', () => app.exporter({ petit: 1080, ips: 60 })))]];
  },
};
