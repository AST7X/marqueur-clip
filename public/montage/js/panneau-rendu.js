// Panneau « Rendu IA » : image ultra réaliste, lumière et matières refaites, images créées, agrandissement par réseau de neurones. Et le style TikTok.
import { h, bouton, curseur, interrupteur, message } from './ui.js';
import { RENDUS, RENDU_NEUTRE, reglagesRendu, veutRelief } from './rendu.js';
import { grille, vignetteRendu } from './vignettes.js';
import { comparer } from './panneau-couleur.js';
import { calcul } from './panneau-image.js';
import { medias } from './medias.js';
import { mesurerRelief, reliefManquant } from './relief.js';
import { cadrer } from './cadrage.js';

const CURSEURS = [['reel', 'Réalisme'], ['photo', 'Couleurs de photo'], ['matiere', 'Herbe et matières'], ['brume', 'Brume au loin'], ['details', 'Détails'], ['contours', 'Effacer les contours noirs']], PLUS = [['lumiere', 'Lumière et ombres'], ['eclat', 'Éclat'], ['couleurs', 'Couleurs vives'], ['peinture', 'Textures lissées']];
const aMesurer = (c) => { const m = medias.get(c.media); return m && veutRelief(c.rendu) && reliefManquant(m, c.de, c.a).length > 0; };
/** Mesure le relief des clips qui en ont besoin, avec une fenêtre d'avancement. Renvoie false si on l'arrête. */
export async function analyser(app, clips) {
  const l = clips.filter(aMesurer), total = l.reduce((s, c) => s + Math.max(0.5, c.a - c.de), 0); let fait = 0; if (!l.length) return true; app.pause();
  const ok = await calcul(l.length > 1 ? 'Analyse de tes clips' : 'Analyse de ton clip', 'L’IA mesure la distance de chaque point de l’image pour refaire la lumière. À faire une seule fois par clip.', async (suivi, signal) => {
    for (const c of l) { const n = Math.max(0.5, c.a - c.de); await mesurerRelief(medias.get(c.media), c.de, c.a, (v) => suivi((fait + v * n) / total), signal); fait += n; } return true; });
  app.rendreBientot(); return !!ok;
}
export const renduia = {
  titre: 'Style DLSS 5', aide: 'Rend l’image beaucoup plus réaliste, dans l’esprit du DLSS 5 : vraie lumière, relief, herbe et matières.', corps: (app) => {
    const c = app.clip; if (!c) return []; const r = c.rendu, refaire = () => { app.change(); app.panneau('renduia'); }, fin = () => app.change(), vif = () => app.rendreBientot();
    const mesurer = async (l = [c]) => { await analyser(app, l); if (app.clip === c && app.ouvert === 'renduia') app.panneau('renduia'); };
    const pareil = r && Object.keys(RENDUS).find((k) => [...CURSEURS, ...PLUS].every(([n]) => (RENDUS[k][n] ?? 0) === (r[n] ?? 0))), reglette = ([n, nom]) => curseur(nom, { min: 0, max: 1, valeur: r[n] ?? 0, defaut: 0, change: (v) => { r[n] = v; vif(); }, fin });
    const partout = () => { for (const x of app.p.principale) if (x !== c) { x.rendu = structuredClone(c.rendu); if (x.genre === 'video') x.fluide = c.fluide; } app.change(); message('Le style DLSS 5 est réglé pareil sur tous les clips.', { action: ['Annuler', () => app.voyager(-1)] }); mesurer(app.p.principale); };
    return [interrupteur('Style DLSS 5', !!r, (v) => { c.rendu = v ? RENDU_NEUTRE() : null; refaire(); if (v) mesurer(); }),
      r && [grille(Object.entries(RENDUS).map(([k, x]) => [k, x.nom]), pareil, (k) => { Object.assign(r, reglagesRendu(k)); refaire(); mesurer(); }, vignetteRendu),
        aMesurer(c) && h('div.actions', {}, bouton('Analyser le clip', () => mesurer(), { classe: 'principal' }), h('p.aide', {}, 'Le réalisme apparaît après l’analyse. Sinon, elle se fera pendant l’export.')),
        CURSEURS.map(reglette), h('details', {}, h('summary', {}, 'Autres réglages'), PLUS.map(reglette)),
        veutRelief(r) && interrupteur('Protéger l’affichage du jeu', r.cadres !== false, (v) => { r.cadres = v; fin(); }, 'La carte, la vie et les armes restent nettes et lisibles.'),
        h('h3', {}, 'Dans la vidéo exportée'),
        interrupteur('Agrandissement par IA', r.agrandir, (v) => { r.agrandir = v; fin(); }, 'Un réseau de neurones recrée les détails quand l’image est agrandie, par exemple du 1080p vers la 4K. L’export est plus long.'),
        c.genre === 'video' && interrupteur('Images créées', c.fluide, (v) => { c.fluide = v; fin(); }, 'Ajoute les images manquantes pour aller jusqu’à 120 par seconde.')],
      h('div.actions', {}, r && comparer(app, c, { rendu: null }), app.p.principale.includes(c) && app.p.principale.length > 1 && bouton('Mettre partout', partout)),
      h('p.aide', {}, 'Le vrai DLSS appartient à NVIDIA et demande une carte graphique RTX. Ce mode-ci est fait pour marcher sur ton téléphone.')];
  },
};

/** Style des vidéos TikTok : vertical, couleurs fortes, lueur douce, netteté, puis export en 4K 120. */
export const styletiktok = {
  titre: 'Style TikTok', aide: 'Vidéo verticale, couleurs fortes, lueur douce et netteté, prête pour la 4K à 120 images par seconde.', corps: (app) => {
    const p = app.p, oui = p.finition > 0, refaire = () => { app.change(); app.panneau('styletiktok'); };
    const mettre = async (v) => { p.finition = v ? 1 : 0; if (v) { p.format = '9:16'; if (!p.fond.choisi) p.fond.type = 'remplir'; await cadrer(p); } if (app.p === p) refaire(); };
    return [interrupteur('Style TikTok', oui, mettre, 'Passe le montage en 9:16 et applique le style à toute la vidéo.'),
      oui && [curseur('Force', { min: 0.05, max: 1, valeur: p.finition, defaut: 1, change: (v) => { p.finition = v; app.rendreBientot(); }, fin: () => app.change() }),
        h('p.aide', {}, 'À l’export, quand l’action est trop rapide, la vraie image est gardée à la place d’une image créée.'),
        h('div.actions', {}, bouton('Exporter en 4K 120', () => app.exporter({ petit: 2160, ips: 120 }), { classe: 'principal' }), bouton('Version galerie 1080p 60', () => app.exporter({ petit: 1080, ips: 60 })))]];
  },
};
