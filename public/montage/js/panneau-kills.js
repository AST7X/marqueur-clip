// Panneau « Kills » : les trouver, les corriger, et poser des effets sur chacun.
import * as P from './projet.js';
import { h, icone, bouton, interrupteur, message, progression } from './ui.js';
import { medias } from './medias.js';
import { trouverKills, ajouterKill, enleverKill, fermerLecture } from './kills.js';
import { AMBIANCES, killsDuMontage, elements, retirer, ralentir } from './effets-kills.js';
import { poserElements, preparerSons } from './montage-auto.js';
import { cartesAmbiances } from './apercu-kill.js';
import { chargerPolicesDe } from './polices.js';

const donnees = (id) => medias.get(id), o = { compteur: false };
const passages = (p) => { const l = new Map(); for (const c of p.principale) { const m = medias.get(c.media); if (c.genre !== 'video' || !m) continue; const x = l.get(m.id); if (x) { x.de = Math.min(x.de, c.de); x.a = Math.max(x.a, c.a); } else l.set(m.id, { m, de: Math.max(0, c.de), a: Math.min(m.duree, c.a) }); } return [...l.values()]; };
async function chercher(app) {
  const l = passages(app.p); if (!l.length) return message('Ajoute d’abord une vidéo.'); app.pause(); const total = l.reduce((s, x) => s + x.a - x.de, 0), pr = progression('Recherche de tes kills'); let fait = 0;
  try { for (const { m, de, a } of l) { await trouverKills(m, de, a, { signal: pr.signal, suivi: (v) => pr.avance((fait + v * (a - de)) / total, 'Braise lit ce que le jeu écrit à l’écran.') }); fait += a - de; } }
  catch (e) { if (!pr.signal.aborted) { console.error(e); message(e.message, { erreur: true }); } return; } finally { pr.fermer(); fermerLecture(); }
  const n = killsDuMontage(app.p, donnees).length, k = !app.p.kills && app.p.styles?.kills; app.change({ histoire: false }); app.panneau('kills'); if (n && AMBIANCES[k?.ambiance]) { o.compteur = !!k.compteur; await poserAmbiance(app, k.ambiance); return message(`${n > 1 ? `${n} kills trouvés` : '1 kill trouvé'}, avec les effets « ${AMBIANCES[k.ambiance].nom} » de ton modèle.`, { duree: 6000 }); } message(n ? `${n > 1 ? `${n} kills trouvés` : '1 kill trouvé'}. Choisis une ambiance pour les effets.` : 'Aucun kill écrit à l’écran. Place la ligne blanche sur le tien, puis « Ajouter un kill ici ».', { duree: 6000 });
}
let numero = 0;
/** Pose une ambiance sur les kills connus du montage p, à la place de la précédente. taille : [largeur, hauteur] de l'image. */
export async function mettreAmbiance(p, nom, taille, compteur) {
  retirer(p); const r = AMBIANCES[nom].ralenti; if (r) ralentir(p, donnees, r); await poserElements(p, elements(killsDuMontage(p, donnees).map((x) => x.t), nom, { compteur, fin: Math.max(...p.principale.map(P.finClip)) }), taille, { kill: true }); chargerPolicesDe(p).catch(() => {}); p.kills = { ambiance: nom, compteur };
}
export async function poserAmbiance(app, nom) {
  const p = app.p, avant = killsDuMontage(p, donnees), n = ++numero, premier = () => killsDuMontage(p, donnees)[0].t; if (!avant.length) return message('Trouve d’abord tes kills, ou ajoute-les à la main.'); await preparerSons(elements(avant.map((x) => x.t), nom)); if (n !== numero || app.p !== p) return; await mettreAmbiance(p, nom, app.dimensionsApercu(), o.compteur);
  app.change(); app.panneau('kills'); app.jouerDe(Math.max(0, premier() - 0.8), 2.4);
}
export const kills = {
  titre: 'Kills', aide: 'Braise lit l’écran du jeu, trouve tes kills et pose des effets dessus.', corps: (app) => {
    const p = app.p, l = killsDuMontage(p, donnees), pose = p.kills?.ambiance; if (p.kills) o.compteur = !!p.kills.compteur; const refaire = () => { app.change({ histoire: false }); app.panneau('kills'); };
    const ajouter = bouton('Ajouter un kill ici', () => { const c = P.principaleA(p, app.t)?.a, m = c && medias.get(c.media); if (c?.genre !== 'video') return message('Place la ligne blanche sur ta vidéo.'); if (!ajouterKill(m, P.tempsSource(c, app.t - c.debut))) return message('Il y a déjà un kill ici.'); navigator.vibrate?.(12); refaire(); }, { ic: 'plus' });
    return [bouton(l.length ? 'Chercher encore' : 'Trouver mes kills', () => chercher(app), { ic: 'kills', classe: l.length ? '' : 'plein' }), ajouter,
      l.length > 0 && h('ul.liste-kills', {}, l.map(({ t, c, k }) => h('li', {}, h('button', { type: 'button', onclick: () => app.jouerDe(Math.max(0, t - 0.8), 2) }, icone('jouer'), h('strong', {}, P.duree(t)), h('span', {}, k.nom || (k.main ? 'Ajouté par toi' : k.genre === 'terre' ? 'Mis à terre' : 'Éliminé'))), h('button.rond', { type: 'button', 'aria-label': `Enlever le kill à ${P.duree(t)}`, onclick: () => { enleverKill(medias.get(c.media), k); refaire(); } }, icone('supprimer'))))),
      l.length > 0 && h('h3', {}, 'Effets sur chaque kill'), l.length > 0 && cartesAmbiances(medias.get(l[0].c.media), l[0].k.t, pose, (n) => poserAmbiance(app, n), () => app.lecture),
      l.length > 0 && interrupteur('Compter les kills à l’écran', o.compteur, (v) => { o.compteur = v; if (pose) { p.kills.compteur = v; poserAmbiance(app, pose); } }),
      pose && bouton('Enlever les effets des kills', () => { retirer(p); delete p.kills; app.change(); app.panneau('kills'); }, { classe: 'discret' })];
  },
};
