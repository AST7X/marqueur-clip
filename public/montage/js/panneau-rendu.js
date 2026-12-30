// Panneau « Rendu IA » : lumière, matières et détails refaits, images créées, agrandissement par réseau de neurones.
import { h, bouton, curseur, interrupteur, choix, message } from './ui.js';
import { RENDUS, RENDU_NEUTRE } from './rendu.js';
import { comparer } from './panneau-couleur.js';

export const renduia = {
  titre: 'Rendu IA', aide: 'Refait la lumière, les matières et les détails de l’image, dans l’esprit du DLSS 5.', corps: (app) => {
    const c = app.clip; if (!c) return []; const r = c.rendu, refaire = () => { app.change(); app.panneau('renduia'); }, fin = () => app.change(), vif = () => app.rendreBientot();
    const pareil = r && Object.keys(RENDUS).find((k) => RENDUS[k].details === r.details && RENDUS[k].lumiere === r.lumiere);
    const partout = () => { for (const x of app.p.principale) if (x !== c) { x.rendu = structuredClone(c.rendu); if (x.genre === 'video') x.fluide = c.fluide; } app.change(); message('Le rendu IA est réglé pareil sur tous les clips.', { action: ['Annuler', () => app.voyager(-1)] }); };
    return [interrupteur('Rendu IA', !!r, (v) => { c.rendu = v ? RENDU_NEUTRE() : null; refaire(); }),
      r && [choix(Object.entries(RENDUS).map(([k, x]) => [k, x.nom]), pareil, (k) => { Object.assign(r, { details: RENDUS[k].details, lumiere: RENDUS[k].lumiere }); refaire(); }, { classe: 'large' }),
        curseur('Détails et matières', { min: 0, max: 1, valeur: r.details, defaut: 0, change: (v) => { r.details = v; vif(); }, fin }),
        curseur('Lumière', { min: 0, max: 1, valeur: r.lumiere, defaut: 0, change: (v) => { r.lumiere = v; vif(); }, fin }),
        h('h3', {}, 'Dans la vidéo exportée'),
        interrupteur('Agrandissement par IA', r.agrandir, (v) => { r.agrandir = v; fin(); }, 'Un réseau de neurones recrée les détails quand l’image est agrandie, par exemple du 1080p vers la 4K. L’export est plus long.'),
        c.genre === 'video' && interrupteur('Images créées', c.fluide, (v) => { c.fluide = v; fin(); }, 'Ajoute les images manquantes pour aller jusqu’à 120 par seconde.')],
      h('div.actions', {}, r && comparer(app, c, { rendu: null }), app.p.principale.includes(c) && app.p.principale.length > 1 && bouton('Mettre partout', partout)),
      h('p.aide', {}, 'Le vrai DLSS appartient à NVIDIA et demande une carte graphique RTX. Ce mode-ci est fait pour marcher sur ton téléphone.')];
  },
};
