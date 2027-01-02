// Les effets posés tout seuls sur chaque kill : zoom, secousse, son, sticker, ralenti, compteur.
import * as P from './projet.js';
import { killsDe } from './kills-donnees.js';
import { courbeRalenti } from './plan-montage.js';

/** Chaque ambiance dit quoi poser au moment t du kill numéro i. d : début par rapport au kill, l : durée, en secondes. */
export const AMBIANCES = {
  discret: { nom: 'Discret', vue: 0.05, aide: 'Petit coup de zoom, son sourd', poser: () => [{ fx: { pulse: 0.55 }, nom: 'Coup de zoom', l: 0.48 }, { son: 'coup', v: 0.9 }] },
  nerveux: { nom: 'Nerveux', vue: 0.07, aide: 'Flash, secousse et gros tir', poser: (i) => [{ fx: { pulse: 0.85, flash: 0.42, rvb: 0.5 }, nom: 'Impact', l: 0.45 }, { fx: { secousse: 0.55 }, nom: 'Secousse', l: 0.28 }, { son: ['spas200', 'tete', 'pompe', 'impact'][i % 4], v: 0.8 }] },
  cinema: { nom: 'Cinéma', vue: 0.35, aide: 'Ralenti, onde de choc, basse', ralenti: { v: 0.32, avant: 0.03, apres: 0.42 }, poser: () => [{ son: 'inverse', d: -0.95, v: 0.45 }, { fx: { goutte: 0.6 }, nom: 'Onde de choc', l: 0.9 }, { fx: { flash: 0.3, radial: 0.16 }, nom: 'Flash', l: 0.22 }, { son: 'boum', v: 0.8 }] },
  choc: { nom: 'Image choc', vue: 0.1, aide: 'L’image se fige en noir et blanc', ralenti: { v: 0.14, avant: 0.01, apres: 0.02 }, poser: () => [{ fx: { choc: 0.95 }, nom: 'Image choc', l: 0.2 }, { fx: { pulse: 0.9, secousse: 0.5 }, nom: 'Impact', d: 0.2, l: 0.42 }, { son: 'impact', v: 0.95 }, { son: 'tete', v: 0.5 }] },
  eclair: { nom: 'Éclair', vue: 0.17, aide: 'La foudre tombe, tout devient bleu', poser: () => [{ fx: { eclair: 1, pulse: 0.5 }, nom: 'Éclair', l: 0.78 }, { fx: { rvb: 0.5 }, nom: 'Décalage', l: 0.24 }, { son: 'foudre', v: 0.85 }] },
  brise: { nom: 'Écran brisé', vue: 0.28, aide: 'L’image se casse comme une vitre', poser: () => [{ fx: { brise: 0.9 }, nom: 'Écran brisé', l: 1.05 }, { fx: { secousse: 0.5 }, nom: 'Secousse', l: 0.22 }, { son: 'coup', v: 1 }, { son: 'verre', d: 0.02, v: 0.9 }] },
  seisme: { nom: 'Séisme', vue: 0.22, aide: 'Grosse secousse, lignes de vitesse', poser: () => [{ fx: { secousse: 1, pulse: 0.8 }, nom: 'Séisme', l: 0.5 }, { fx: { alerte: 0.4, vitesse: 0.95 }, nom: 'Lignes de vitesse', l: 0.6 }, { son: 'explosion', v: 0.75 }] },
  gerbe: { nom: 'Étincelles', vue: 0.2, aide: 'Une gerbe de feu part du centre', poser: () => [{ fx: { gerbe: 1, pulse: 0.55 }, nom: 'Gerbe d’étincelles', l: 1.05 }, { fx: { flash: 0.25 }, nom: 'Flash', l: 0.2 }, { son: 'boum', v: 0.7 }, { son: 'pompe', v: 0.5 }] },
  mots: { nom: 'Texte animé', vue: 0.4, aide: 'Un mot énorme claque à l’écran', poser: (i) => { const [texte, couleur, anim] = MOTS_KILL[i % MOTS_KILL.length]; return [{ texte, l: 0.95, x: 0, y: -0.17, anim, sortie: 'zoom', boucle: 'tremble', style: { ...TEXTE_KILL, police: 'Anton', taille: 0.17, couleur, epaisseur: 0.12, espacement: 0.03, rot: i % 2 ? 4 : -4 } }, { fx: { pulse: 0.8 }, nom: 'Coup de zoom', l: 0.48 }, { fx: { secousse: 0.4 }, nom: 'Secousse', l: 0.2 }, { son: 'impact', v: 0.9 }] } },
  melange: { nom: 'Mélange', aide: 'Un effet différent à chaque kill', poser: (i) => AMBIANCES[['nerveux', 'eclair', 'brise', 'mots', 'gerbe', 'seisme'][i % 6]].poser(i) },
  drole: { nom: 'Drôle', vue: 0.5, aide: 'Stickers et bruits de dessin animé', poser: (i) => [{ fx: { pulse: 1 }, nom: 'Coup de zoom', l: 0.48 }, { sticker: ['e1f480', 'aie', 'e1f602', 'boom', 'ragequit', 'e1f921', 'skillissue', 'ez'][i % 8], l: 1.3, cote: i % 2 ? 1 : -1 }, { son: 'bass', v: 0.8 }, { son: 'pop', d: 0.05, v: 0.9 }] },
};
const SUITES = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'QUADRUPLE KILL', 5: 'PENTA KILL' };
const MOTS_KILL = [['ÉLIMINÉ', '#ffffff', 'impact'], ['BOOM', '#ffd23f', 'zoom'], ['AU SUIVANT', '#ffffff', 'impact'], ['TROP FACILE', '#ff5a3c', 'zoomflou'], ['DEHORS', '#ffffff', 'impact'], ['CIAO', '#7ce0ff', 'zoom']];
/** Un texte de jeu : gros, penché, bordé. */
export const TEXTE_KILL = { police: 'Black Ops One', taille: 0.085, couleur: '#ffffff', contour: '#120d14', epaisseur: 0.16, ombre: 0.35, majuscules: true, aligne: 'center', espacement: 0, interligne: 1.05 };

/** Les kills visibles dans le montage : [{ t, c, k }], t en secondes sur la frise. donnees(media) donne le fichier. */
export function killsDuMontage(p, donnees) {
  const l = []; for (const c of p.principale) { if (c.genre !== 'video') continue; for (const k of killsDe(donnees(c.media), c.de, c.a)) l.push({ t: c.debut + P.tempsFrise(c, k.t), c, k }); }
  return l.sort((a, b) => a.t - b.t).filter((x, i, tous) => !i || x.t - tous[i - 1].t > 0.12);
}
/** Ce qu'il faut ajouter pour ces instants : une liste d'éléments simples, sans page ni fichier. */
export function elements(instants, ambiance, { compteur = false, fin = Infinity } = {}) {
  const l = []; instants.forEach((t, i) => {
    for (const { d = 0, l: long, ...x } of AMBIANCES[ambiance]?.poser(i) ?? []) { const debut = Math.max(0, t + d); l.push({ ...x, debut, ...(long && { duree: Math.max(0.1, Math.min(long, fin - debut)) }), ...(x.son && { fin }) }); }
    if (!compteur) return; const bout = Math.min(fin, instants[i + 1] ?? Math.max(t + 2.5, fin === Infinity ? 0 : fin)); if (bout - t > 0.12) l.push({ texte: i ? `${i + 1} kills` : '1 kill', debut: t, duree: bout - t, x: 0, y: -0.37, anim: 'rebond', style: TEXTE_KILL });
    let n = 1; while (n < 5 && i - n >= 0 && t - instants[i - n] < 6 * n) n++; if (n > 1) l.push({ texte: SUITES[n], debut: t, duree: Math.min(1.2, fin - t), x: 0, y: -0.27, anim: 'impact', style: { ...TEXTE_KILL, taille: 0.105, couleur: '#ffd23f' } });
  });
  return l.filter((x) => !(x.duree <= 0.1) && x.debut < fin - 0.05);
}
/** Enlève tout ce qui a été posé automatiquement sur les kills. */
export function retirer(p) {
  const avant = reperes(p); p.calques = p.calques.filter((c) => !c.kill); p.sons = p.sons.filter((c) => !c.kill); let change = false; for (const c of p.principale) if (c.courbeKill) { c.courbe = null; delete c.courbeKill; change = true; }
  if (change) { P.enchainer(p); recaler(p, avant); } return p;
}
// Quand un ralenti allonge un clip, ce qui était posé dessus reste sur la même image
export const reperes = (p) => { const l = p.principale.map((c) => ({ c, debut: c.debut, fin: P.finClip(c), s: (t) => P.tempsSource(c, t - c.debut) })); return [...p.calques, ...p.sons].map((x) => { const o = l.find((q) => x.debut >= q.debut - 1e-6 && x.debut < q.fin); return o && { x, c: o.c, s: o.s(x.debut) }; }).filter(Boolean); };
export const recaler = (p, l) => { for (const { x, c, s } of l) if (p.principale.includes(c)) x.debut = Math.max(0, c.debut + P.tempsFrise(c, s)); };
/** Ralentit chaque kill, dans les clips dont la vitesse n'a pas été changée à la main. */
export function ralentir(p, donnees, r) {
  const avant = reperes(p); let n = 0; for (const c of p.principale) { if (c.genre !== 'video' || (c.courbe && !c.courbeRythme) || c.vitesse !== 1) continue; const k = killsDe(donnees(c.media), c.de, c.a).map((x) => x.t).filter((t) => t > c.de + 0.12 && t < c.a - 0.15); if (!k.length) continue; c.courbe = courbeRalenti(c.de, c.a, k, r); c.courbeKill = true; delete c.courbeRythme; n++; }
  if (n) { P.enchainer(p); recaler(p, avant); } return n;
}
