// « Rechercher » : tout ce que Braise propose au même endroit. Sans rien taper, on y retrouve ses favoris.
import * as P from './projet.js';
import { h, icone, message } from './ui.js';
import { EFFETS, TRANSITIONS } from './shaders.js';
import { CATEGORIES, chargerPolice } from './polices.js';
import { grille, vignetteFiltre, vignetteEffet, vignetteTransition, vignetteAnimation, quandVu } from './vignettes.js';
import { LISTE_FILTRES, poserFiltre } from './panneau-couleur.js';
import { LISTE_BRUITS, boutonsBruits } from './panneau-son.js';
import { LISTE_MODELES, LISTE_STYLES, LISTE_STICKERS, LISTE_FORMES, vignetteModele, vignetteStyle, poserModele, styleDe, grilleStickers, boutonsFormes, boutonsEmojis, emojisTrouves } from './panneau-texte.js';
import { chercher, favorisParmi, tuile, plat, RIEN } from './favoris.js';

const LISTE_POLICES = Object.entries(CATEGORIES).flatMap(([f, l]) => l.map((n) => [n, n, f])), LISTE_ANIMATIONS = Object.entries(P.ANIMATIONS).map(([k, nom]) => [k, nom, 'Animation']);
/** Ce qu'on voit à la tête de lecture, le plus devant d'abord : c'est lui qui reçoit l'animation ou le réglage. */
const visible = (app) => app.p.calques.findLast((c) => c.genre !== 'effet' && app.t >= c.debut && app.t < P.finClip(c)) ?? P.principaleA(app.p, app.t)?.a ?? app.p.principale[0];
const polices = (app, l) => h('div.liste-polices', {}, l.map(([n]) => tuile(quandVu(h('button', { type: 'button', onclick: () => { chargerPolice(n); app.ajouterTexte({ police: n }); } }, h('span', { style: `font-family:"${n}"` }, 'Abc été 123'), h('small', {}, n)), () => chargerPolice(n)), 'polices', n, n)));
// [titre, groupe des favoris, liste, ce qu'on affiche]
const RAYONS = [
  ['Filtres', 'filtres', LISTE_FILTRES, (app, l) => grille(l, undefined, (v) => poserFiltre(app, v), vignetteFiltre, '', 'filtres')],
  ['Effets', 'effets', EFFETS, (app, l) => grille(l, undefined, (v) => app.poserEffet(v), vignetteEffet, '', 'effets')],
  ['Transitions', 'transitions', TRANSITIONS, (app, l) => grille(l, undefined, (v) => app.transitionIci(v), vignetteTransition, '', 'transitions')],
  ['Sons', 'bruits', LISTE_BRUITS, boutonsBruits],
  ['Stickers', 'stickers', LISTE_STICKERS, (app, l) => grilleStickers(app, l.map(([k]) => k))],
  ['Flèches et formes', 'formes', LISTE_FORMES, boutonsFormes],
  ['Textes animés', 'modeles', LISTE_MODELES, (app, l) => grille(l, undefined, (v) => poserModele(app, v), vignetteModele, 'larges', 'modeles')],
  ['Styles de texte', 'styles', LISTE_STYLES, (app, l) => grille(l, undefined, (k) => app.ajouterTexte(styleDe(k)), vignetteStyle, 'larges', 'styles')],
  ['Polices', 'polices', LISTE_POLICES, polices],
  ['Animations', 'animE', LISTE_ANIMATIONS, (app, l) => grille(l, undefined, (v) => { const c = visible(app); if (!c) return message('Ajoute d’abord une vidéo.'); app.selectionner(c.id); c.animE = { nom: v, duree: Math.min(0.5, P.dureeClip(c) / 2) }; app.change(); app.panneau('animations'); app.montrer(c, 'animE'); }, (v) => vignetteAnimation('animE', v, { genre: 'image' }), 'anims', 'animE')],
];
let tape = '';
/** Les outils eux-mêmes : « vitesse », « détourer »… Ceux d'un clip s'ouvrent sur celui qu'on voit. */
function outilsTrouves(app, q, outils) {
  const c = visible(app), seul = outils(app).filter((o) => o.id !== 'recherche').map((o) => [o.id, o.nom, '', o.titre, null, o.ic]), clip = c ? outils(Object.create(app, { clip: { value: c } })).filter((o) => !o.non && !seul.some((x) => x[0] === o.id || x[1] === o.nom)).map((o) => [o.id, o.nom, '', o.titre, c, o.ic]) : [];
  const l = chercher(q, [...seul, ...clip]).slice(0, 6); if (!l.length) return null;
  return h('div.outils-trouves', {}, l.map(([id, nom, , , x, ic]) => h('button', { type: 'button', onclick: () => { if (x) app.selectionner(x.id); const o = outils(app).find((o) => o.id === id); if (o?.fait) o.fait(); else if (o) app.panneau(id); } }, icone(ic), h('span', {}, nom))));
}
export const recherche = (outils) => ({
  titre: 'Rechercher', corps: (app) => {
    const z = h('div.resultats'), section = (titre, e) => h('section', {}, h('h3', {}, titre), e);
    const montrer = () => {
      const q = plat(tape), l = [];
      if (q) { const o = outilsTrouves(app, q, outils); if (o) l.push([99, section('Outils', o)]); }
      for (const [titre, groupe, liste, dessiner] of RAYONS) { const r = q ? chercher(q, liste) : favorisParmi(groupe, liste); if (r.length) l.push([q ? (plat(titre).startsWith(q) ? 98 : r.note) : 0, // les rayons où le nom correspond le mieux passent devant
        section(titre, dessiner(app, r.slice(0, 36)))]); }
      if (q) { const e = emojisTrouves(q); if (e.length) l.push([-1, section('Émojis', boutonsEmojis(app, e.slice(0, 24)))]); }
      z.replaceChildren(...(l.length ? l.sort((a, b) => b[0] - a[0]).map((x) => x[1]) : [h('p.aide', {}, q ? RIEN : 'Écris ce que tu cherches : « neige », « tir », « glitch », « ralenti »… Ce que tu marques d’une étoile est gardé ici.')])); if (!q && l.length) z.prepend(h('p.aide', {}, 'Tes favoris'));
    };
    let attente; const champ = h('input', { type: 'search', placeholder: 'Filtre, effet, son, sticker, police…', 'aria-label': 'Rechercher', enterkeyhint: 'search', oninput: () => { tape = champ.value; clearTimeout(attente); attente = setTimeout(montrer, 120); }, onkeydown: (e) => { if (e.key === 'Enter') champ.blur(); } }); champ.value = tape; montrer();
    return [h('div.rang', {}, champ), z];
  },
});
