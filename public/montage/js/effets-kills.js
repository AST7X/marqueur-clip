// Les effets posés tout seuls sur chaque kill : zoom, secousse, son, sticker, ralenti, compteur.
import * as P from './projet.js';
import { killsDe } from './kills-donnees.js';
import { courbeRalenti } from './plan-montage.js';

/** Chaque ambiance dit quoi poser au moment t du kill numéro i. d : début par rapport au kill, l : durée, en secondes. */
export const AMBIANCES = {
  discret: { nom: 'Discret', aide: 'Petit coup de zoom, son sourd', poser: () => [{ fx: { pulse: 0.55 }, nom: 'Coup de zoom', l: 0.48 }, { son: 'coup', v: 0.9 }] },
  nerveux: { nom: 'Nerveux', aide: 'Flash, secousse et gros tir', poser: (i) => [{ fx: { pulse: 0.85, flash: 0.42, rvb: 0.5 }, nom: 'Impact', l: 0.45 }, { fx: { secousse: 0.55 }, nom: 'Secousse', l: 0.28 }, { son: ['spas200', 'tete', 'pompe', 'impact'][i % 4], v: 0.8 }] },
  cinema: { nom: 'Cinéma', aide: 'Ralenti, onde de choc, basse', ralenti: { v: 0.32, avant: 0.03, apres: 0.42 }, poser: () => [{ son: 'inverse', d: -0.95, v: 0.45 }, { fx: { goutte: 0.6 }, nom: 'Onde de choc', l: 0.9 }, { fx: { flash: 0.3, radial: 0.16 }, nom: 'Flash', l: 0.22 }, { son: 'boum', v: 0.8 }] },
  drole: { nom: 'Drôle', aide: 'Stickers et bruits de dessin animé', poser: (i) => [{ fx: { pulse: 1 }, nom: 'Coup de zoom', l: 0.48 }, { sticker: ['e1f480', 'aie', 'e1f602', 'boom', 'ragequit', 'e1f921', 'skillissue', 'ez'][i % 8], l: 1.3, cote: i % 2 ? 1 : -1 }, { son: 'bass', v: 0.8 }, { son: 'pop', d: 0.05, v: 0.9 }] },
};
const SUITES = { 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 4: 'QUADRUPLE KILL', 5: 'PENTA KILL' };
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
const reperes = (p) => { const l = p.principale.map((c) => ({ c, debut: c.debut, fin: P.finClip(c), s: (t) => P.tempsSource(c, t - c.debut) })); return [...p.calques, ...p.sons].map((x) => { const o = l.find((q) => x.debut >= q.debut - 1e-6 && x.debut < q.fin); return o && { x, c: o.c, s: o.s(x.debut) }; }).filter(Boolean); };
const recaler = (p, l) => { for (const { x, c, s } of l) if (p.principale.includes(c)) x.debut = Math.max(0, c.debut + P.tempsFrise(c, s)); };
/** Ralentit chaque kill, dans les clips dont la vitesse n'a pas été changée à la main. */
export function ralentir(p, donnees, r) {
  const avant = reperes(p); let n = 0; for (const c of p.principale) { if (c.genre !== 'video' || c.courbe || c.vitesse !== 1) continue; const k = killsDe(donnees(c.media), c.de, c.a).map((x) => x.t).filter((t) => t > c.de + 0.12 && t < c.a - 0.15); if (!k.length) continue; c.courbe = courbeRalenti(c.de, c.a, k, r); c.courbeKill = true; n++; }
  if (n) { P.enchainer(p); recaler(p, avant); } return n;
}
