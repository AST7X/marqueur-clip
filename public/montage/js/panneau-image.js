// Panneaux de l'image : position, cadre, masque, animations, flou de mouvement, stabilisation, suivi, zooms, fond.
import * as P from './projet.js';
import { h, bouton, curseur, interrupteur, choix, couleur, message, progression } from './ui.js';
import { medias } from './medias.js';
import { chargerDetourage } from './detourage.js';
import { mesurerCamera, suivreObjet, suivrePersonne, Arret } from './analyse.js';
import { pipette } from './panneau-couleur.js';
import { grille, vignetteAnimation } from './vignettes.js';

const outilsDe = (app, id) => ({ vif: () => app.rendreBientot(), fin: () => app.change(), refaire: () => { app.change(); app.panneau(id); } });
export const secondes = (v) => `${v.toFixed(1).replace('.', ',')} s`;
const pourcent = (v) => `${Math.round(v * 100)} %`;
/** Lance un calcul long avec sa fenêtre d'avancement ; renvoie null si on l'arrête ou s'il échoue. */
async function calcul(titre, aide, fn) {
  const pr = progression(titre); pr.avance(null, aide);
  try { return await fn((v) => pr.avance(v, aide), pr.signal); } catch (e) { if (!(e instanceof Arret)) { console.error(e); message(e.message, { erreur: true }); } return null; } finally { pr.fermer(); }
}

// ---------- Position ----------
const MELANGES = [['normal', 'Normale'], ['ecran', 'Écran'], ['produit', 'Produit'], ['incrustation', 'Incrustation'], ['ajout', 'Ajout'], ['douce', 'Douce'], ['dure', 'Dure'], ['eclat', 'Éclat'], ['brulage', 'Brûlage'], ['clair', 'Plus clair'], ['sombre', 'Plus sombre'], ['difference', 'Différence'], ['exclusion', 'Exclusion'], ['retrait', 'Retrait'], ['teinte', 'Teinte']];
export const position = {
  titre: 'Position', aide: 'Tu peux aussi déplacer et agrandir directement dans l’image.', corps: (app) => {
    const c = app.clip, { vif, fin, refaire } = outilsDe(app, 'position'), e = P.etatA(c, app.local), mettre = (k) => (v) => { P.regler(c, { [k]: v }, app.local); vif(); }, m = medias.get(c.media);
    const ajuster = (nom, choisir) => m?.largeur && bouton(nom, () => { const [l, H] = app.dimensionsApercu(), r = c.recadrage, k = [l / (m.largeur * (1 - r.g - r.d)), H / (m.hauteur * (1 - r.h - r.b))], base = app.moteur.plein?.has(c.id) ? Math.max(...k) : Math.min(...k); P.regler(c, { x: 0, y: 0, echelle: choisir(...k) / base }, app.local); refaire(); });
    const cle = c.cles.findLast((q) => q.t <= app.local + 0.02) ?? c.cles[0];
    return [
      curseur('Taille', { min: 0.05, max: 4, valeur: e.echelle, defaut: 1, lire: pourcent, change: mettre('echelle'), fin }), curseur('Rotation', { min: -180, max: 180, pas: 1, valeur: ((e.rot + 540) % 360) - 180, defaut: 0, lire: (v) => `${Math.round(v)}°`, change: mettre('rot'), fin }),
      curseur('Gauche, droite', { min: -1, max: 1, valeur: e.x, defaut: 0, change: mettre('x'), fin }), curseur('Haut, bas', { min: -1, max: 1, valeur: e.y, defaut: 0, change: mettre('y'), fin }), curseur('Opacité', { min: 0, max: 1, valeur: e.opacite, defaut: 1, lire: pourcent, change: mettre('opacite'), fin }),
      h('div.actions', {}, ajuster('Remplir', Math.max), ajuster('Voir en entier', Math.min), bouton('Centrer', () => { P.regler(c, { x: 0, y: 0, rot: 0 }, app.local); refaire(); }), bouton('Quart de tour', () => { P.regler(c, { rot: P.etatA(c, app.local).rot + 90 }, app.local); refaire(); }, { ic: 'tourner' })),
      interrupteur('Miroir horizontal', c.miroirH, (v) => { c.miroirH = v; fin(); }), interrupteur('Miroir vertical', c.miroirV, (v) => { c.miroirV = v; fin(); }),
      h('h3', {}, 'Mouvement'), h('p.aide', {}, c.suivi ? 'Ce clip suit un objet : le déplacer ici décale tout le trajet.' : c.cles.length ? 'Ce clip est en mouvement : chaque réglage ci-dessus s’enregistre à l’endroit de la tête de lecture.' : 'Pour créer un mouvement : appuie sur le losange à côté de Lire, avance, puis change la position ou la taille.'),
      c.cles.length > 1 && !c.suivi && [h('h3', {}, 'Allure jusqu’au losange suivant'), choix(Object.entries(P.ALLURES), cle?.e ?? 'doux', (v) => { cle.e = v; fin(); }, { classe: 'large' }), bouton('Même allure partout', () => { for (const q of c.cles) q.e = cle.e; fin(); message('Allure appliquée à tout le mouvement.'); }, { classe: 'discret' })],
      c.cles.length > 0 && bouton('Effacer le mouvement', () => { Object.assign(c, P.etatA(c, app.local)); c.cles = []; c.suivi = false; refaire(); }, { classe: 'discret' }),
      h('h3', {}, 'Fusion avec l’image en dessous'), choix(MELANGES, c.melange, (v) => { c.melange = v; fin(); }, { classe: 'large' }),
    ];
  },
};
export const recadrer = {
  titre: 'Recadrer', corps: (app) => {
    const c = app.clip, r = c.recadrage, { vif, fin, refaire } = outilsDe(app, 'recadrer'), m = medias.get(c.media);
    const forme = (f) => { const a = m.largeur / m.hauteur, k = f / a, x = k < 1 ? (1 - k) / 2 : 0, y = k > 1 ? (1 - 1 / k) / 2 : 0; c.recadrage = { g: x, d: x, h: y, b: y }; refaire(); };
    return [h('h3', {}, 'Forme'), h('div.choix', {}, [['9:16', 9 / 16], ['16:9', 16 / 9], ['1:1', 1], ['4:5', 0.8], ['4:3', 4 / 3], ['3:4', 0.75], ['21:9', 21 / 9]].map(([n, f]) => h('button', { type: 'button', onclick: () => forme(f) }, h('span', {}, n)))),
      [['g', 'Gauche', 'd'], ['d', 'Droite', 'g'], ['h', 'Haut', 'b'], ['b', 'Bas', 'h']].map(([k, nom, o]) => curseur(nom, { min: 0, max: 0.9, valeur: r[k], defaut: 0, lire: pourcent, change: (v) => { r[k] = Math.min(v, 0.95 - r[o]); vif(); }, fin })), bouton('Annuler le recadrage', () => { c.recadrage = { g: 0, d: 0, h: 0, b: 0 }; refaire(); }, { classe: 'discret' })];
  },
};

// ---------- Bords et disposition ----------
export const bords = {
  titre: 'Bords', corps: (app) => { const c = app.clip, { vif, fin } = outilsDe(app, 'bords'), s = (nom, k, max) => curseur(nom, { min: 0, max, valeur: c[k] ?? 0, defaut: 0, change: (v) => { c[k] = v; vif(); }, fin });
    return [s('Coins ronds', 'coins', 0.5), s('Épaisseur du bord', 'bord', 0.12), couleur('Couleur du bord', c.bordCouleur ?? '#ffffff', (v) => { c.bordCouleur = v; c.bord ||= 0.02; vif(); }, fin)]; },
};
const ZONES = [['Plein écran', 0, 0, 1, 1], ['En haut', 0, 0, 1, 0.5], ['En bas', 0, 0.5, 1, 0.5], ['À gauche', 0, 0, 0.5, 1], ['À droite', 0.5, 0, 0.5, 1], ['Tiers gauche', 0, 0, 1 / 3, 1], ['Tiers milieu', 1 / 3, 0, 1 / 3, 1], ['Tiers droite', 2 / 3, 0, 1 / 3, 1], ['Coin haut gauche', 0.04, 0.04, 0.32, 0.32], ['Coin haut droite', 0.64, 0.04, 0.32, 0.32], ['Coin bas gauche', 0.04, 0.64, 0.32, 0.32], ['Coin bas droite', 0.64, 0.64, 0.32, 0.32]];
/** Place un clip dans une zone de l'image (fractions), en recadrant ce qui dépasse. */
export function disposer(app, c, [x, y, l, H]) {
  const m = medias.get(c.media), [W, T] = app.dimensionsApercu(), a = m.largeur / m.hauteur, z = (l * W) / (H * T), k = z / a, gx = k < 1 ? (1 - k) / 2 : 0, gy = k > 1 ? (1 - 1 / k) / 2 : 0; c.recadrage = { g: gx, d: gx, h: gy, b: gy };
  const cl = m.largeur * (1 - 2 * gx), ch = m.hauteur * (1 - 2 * gy), e = app.moteur.plein?.has(c.id) ? Math.max(W / cl, T / ch) : Math.min(W / cl, T / ch); c.cles = []; c.suivi = false; Object.assign(c, { x: x + l / 2 - 0.5, y: y + H / 2 - 0.5, rot: 0, echelle: (l * W) / (cl * e) });
}
const EN_FACE = { 1: 2, 2: 1, 3: 4, 4: 3 };
export const disposition = {
  titre: 'Disposition', aide: 'Place ce clip dans une partie de l’image, pour un écran partagé ou une incrustation.', corps: (app) => {
    const c = app.clip, [W, T] = app.dimensionsApercu(), dessous = !app.p.principale.includes(c) && P.principaleA(app.p, app.t)?.a, dessin = (i) => { const [, x, y, l, H] = ZONES[i], k = 58 / Math.max(W, T), w = W * k, t = T * k; return h('span.zone', {}, h('i', { style: `width:${w}px;height:${t}px` }, h('b', { style: `left:${x * 100}%;top:${y * 100}%;width:${l * 100}%;height:${H * 100}%` }))); };
    return [grille(ZONES.map(([n], i) => [i, n]), undefined, (i) => { disposer(app, c, ZONES[i].slice(1)); app.change(); if (dessous && EN_FACE[i]) message('Clip placé.', { action: ['Mettre l’autre vidéo en face', () => { disposer(app, dessous, ZONES[EN_FACE[i]].slice(1)); app.change(); }] }); }, dessin)];
  },
};

// ---------- Animations ----------
let moment = 'animE'; const NOMS = { ...P.ANIMATIONS_TEXTE, ...P.BOUCLES, ...P.BOUCLES_LETTRES };
const MOMENTS = [['animE', 'À l’arrivée'], ['animS', 'Au départ'], ['animB', 'En boucle']];
export const animations = {
  titre: 'Animation', corps: (app) => {
    const c = app.clip, texte = c.genre === 'texte', d = P.dureeClip(c), k = moment, liste = k === 'animB' ? P.BOUCLES : P.ANIMATIONS, lettres = texte && (k === 'animB' ? P.BOUCLES_LETTRES : P.ANIMATIONS_LETTRES), fin = () => { app.change(); app.panneau('animations'); };
    const choisir = (v) => { c[k] = v && { nom: v, duree: c[k]?.duree ?? (k === 'animB' ? 1.2 : Math.min(lettres && v in lettres ? 0.8 : 0.5, d / 2)) }; if (c.auto) for (const x of app.p.calques) if (x.auto) x[k] = c[k] && { ...c[k], duree: Math.min(c[k].duree, P.dureeClip(x) / 2) }; app.change(); app.panneau('animations'); if (v) app.montrer(c, k); };
    const tuiles = (l) => grille(Object.entries(l), c[k]?.nom ?? null, choisir, (v) => vignetteAnimation(k, v, c), 'anims');
    return [choix(MOMENTS.map(([m, n]) => [m, n, c[m] ? NOMS[c[m].nom] : 'aucune']), k, (v) => { moment = v; app.panneau('animations'); }),
      c[k] && [curseur('Durée', { min: 0.1, max: Math.max(0.2, k === 'animB' ? 4 : Math.min(3, d)), pas: 0.05, valeur: c[k].duree, lire: secondes, change: (v) => { c[k].duree = v; app.rendreBientot(); }, fin: () => app.change() }), h('div.actions', {}, bouton('Revoir', () => app.montrer(c, k), { ic: 'jouer' }), bouton('Retirer', () => { c[k] = null; fin(); }, { classe: 'discret' }))],
      lettres && [h('h3', {}, 'Lettre par lettre'), tuiles(lettres), h('h3', {}, 'Tout le texte')], tuiles(liste)];
  },
};

// ---------- Flou de mouvement ----------
export const floumouv = {
  titre: 'Flou de mouvement', aide: 'Donne du flou à ce qui va vite, comme une vraie caméra. Parfait avec les accélérations, les zooms et les transitions.', corps: (app) => {
    const c = app.clip, f = c.flouMouv, { vif, fin, refaire } = outilsDe(app, 'floumouv'), video = c.genre === 'video';
    return [interrupteur('Flou de mouvement', !!f, (v) => { c.flouMouv = v ? { force: 0.45, trainee: 0, image: true, gestes: true } : null; refaire(); }),
      f && [choix([[0.25, 'Léger'], [0.45, 'Naturel'], [0.75, 'Fort'], [1, 'Extrême']], f.force, (v) => { f.force = v; refaire(); }), curseur('Force', { min: 0, max: 1, valeur: f.force, defaut: 0.45, change: (v) => { f.force = v; vif(); }, fin }),
        curseur('Traînée', { min: 0, max: 1, valeur: f.trainee, defaut: 0, change: (v) => { f.trainee = v; vif(); }, fin }),
        video && interrupteur('Sur ce qui bouge dans la vidéo', f.image !== false, (v) => { f.image = v; fin(); }), interrupteur('Sur les zooms, déplacements et animations', f.gestes !== false, (v) => { f.gestes = v; fin(); }),
        bouton('Mettre sur tous les clips', () => { for (const x of [...app.p.principale, ...app.p.calques]) if (x !== c && x.genre !== 'effet') x.flouMouv = { ...f }; fin(); message('Flou de mouvement mis partout.', { action: ['Annuler', () => app.voyager(-1)] }); }),
        h('p.aide', {}, 'Dans l’aperçu, le flou est calculé plus vite et un peu moins finement que dans la vidéo exportée.')]];
  },
};

// ---------- Stabilisation ----------
export const stabiliser = {
  titre: 'Stabiliser', aide: 'Enlève les tremblements d’une vidéo filmée à la main. L’image est un peu agrandie pour cacher les bords.', corps: (app) => {
    const c = app.clip, m = medias.get(c.media), { vif, fin, refaire } = outilsDe(app, 'stabiliser');
    return [interrupteur('Stabiliser ce clip', c.stab > 0, async (v) => { if (v && !m.stab && !await calcul('Analyse des mouvements', 'Mesure des tremblements', (s, a) => mesurerCamera(m, s, a))) return app.panneau('stabiliser'); c.stab = v ? 0.5 : 0; refaire(); }),
      c.stab > 0 && [choix([[0.2, 'Léger'], [0.5, 'Normal'], [0.9, 'Très stable']], c.stab, (v) => { c.stab = v; refaire(); }), curseur('Force', { min: 0.05, max: 1, valeur: c.stab, defaut: 0.5, change: (v) => { c.stab = v; vif(); }, fin })]];
  },
};

// ---------- Suivi ----------
/** Point de la scène (fractions) → point de l'image du clip (fractions du fichier), et l'inverse. */
function versImage(app, c, local, [X, Y]) { const m = medias.get(c.media), b = app.moteur.boite(c, local, m.largeur, m.hauteur), [W, T] = app.dimensionsApercu(), dx = X * W - b.cx, dy = Y * T - b.cy, co = Math.cos(b.rot), si = Math.sin(b.rot); let u = (co * dx + si * dy) / b.l + 0.5, v = (-si * dx + co * dy) / b.h + 0.5; if (c.miroirH) u = 1 - u; if (c.miroirV) v = 1 - v; const r = c.recadrage; return [r.g + u * (1 - r.g - r.d), r.h + v * (1 - r.h - r.b), b]; }
function versScene(app, c, local, [x, y]) { const m = medias.get(c.media), r = c.recadrage, b = app.moteur.boite(c, local, m.largeur, m.hauteur), [W, T] = app.dimensionsApercu(); let u = (x - r.g) / (1 - r.g - r.d), v = (y - r.h) / (1 - r.h - r.b); if (c.miroirH) u = 1 - u; if (c.miroirV) v = 1 - v; const dx = (u - 0.5) * b.l, dy = (v - 0.5) * b.h, co = Math.cos(b.rot), si = Math.sin(b.rot); return [(b.cx + co * dx - si * dy) / W, (b.cy + si * dx + co * dy) / T, b]; }
const lire = (l, s) => { let i = l.findIndex((q) => q.t > s); if (i === 0) return l[0]; if (i < 0) return l.at(-1); const a = l[i - 1], b = l[i], u = (s - a.t) / (b.t - a.t || 1), r = {}; for (const k of ['x', 'y', 'echelle', 'rot']) r[k] = a[k] + (b[k] - a[k]) * u; return r; };
/** Suit la zone visée dans la vidéo principale. Renvoie [{ t: seconde du montage, x, y, echelle, rot }] dans la scène. */
async function trajet(app, c, zone) {
  const v = P.principaleA(app.p, app.t)?.a; if (v?.genre !== 'video') { message('Le suivi a besoin d’une vidéo sur la piste principale, sous la tête de lecture.', { erreur: true }); return null; }
  const t0 = app.t, l0 = t0 - v.debut, fin = Math.min(P.finClip(c), P.finClip(v)), [W, T] = app.dimensionsApercu(), m = medias.get(v.media), r = v.recadrage;
  const [x, y, b] = versImage(app, v, l0, [zone.x, zone.y]), l = Math.min(1, (zone.l * W) / b.l * (1 - r.g - r.d)), H = Math.min(1, (zone.h * T) / b.h * (1 - r.h - r.b)); if (x < 0 || x > 1 || y < 0 || y > 1) { message('Place le cadre sur la vidéo.', { erreur: true }); return null; }
  const pts = await calcul('Suivi en cours', 'L’appli suit ce que tu as visé', (s, a) => suivreObjet(m, P.tempsSource(v, l0), P.tempsSource(v, fin - v.debut), { x, y, l, h: H }, s, a)); if (!pts) return null;
  if (pts.length < 3) { message('Impossible de suivre cet endroit. Vise un détail bien net, avec du contraste.', { erreur: true }); return null; }
  const sortie = []; for (let t = t0; t <= fin + 1e-6; t += 1 / 30) { const s = P.tempsSource(v, t - v.debut); if (s > pts.at(-1).t + 0.06) break; const q = lire(pts, s), [X, Y, bt] = versScene(app, v, t - v.debut, [q.x, q.y]); sortie.push({ t, x: X, y: Y, echelle: (q.echelle * bt.l) / b.l, rot: (v.miroirH !== v.miroirV ? -1 : 1) * q.rot + ((bt.rot - b.rot) * 180) / Math.PI }); }
  if (sortie.length > 1 && sortie.at(-1).t < fin - 0.4) message(`Objet perdu à ${P.duree(sortie.at(-1).t)} : le suivi s’arrête là.`); else message('Suivi terminé.'); return sortie;
}
const memoire = { taille: true, rotation: false };
export const suivre = {
  titre: 'Suivre un objet', aide: 'Place le cadre sur ce qu’il faut suivre dans la vidéo, puis lance le suivi. Il part de la tête de lecture.', corps: (app) => {
    const c = app.clip, { refaire } = outilsDe(app, 'suivre'), effet = c.genre === 'effet', dedans = effet ? !!c.masque?.cles : c.suivi, [W0, T0] = app.dimensionsApercu(), k0 = 2 * Math.min(W0, T0), m0 = effet && c.masque && P.masqueA(c.masque, app.local);
    const v = app.viser(m0 ? { x: 0.5 + m0.x, y: 0.5 + m0.y, l: (m0.l * k0) / W0, h: (m0.h * k0) / T0 } : { x: 0.5, y: 0.5, l: 0.2, h: 0.2 });
    return [bouton('Lancer le suivi', async () => {
      const zone = { ...v.zone }, e0 = P.etatA(c, app.local), l = await trajet(app, c, zone); if (!l) return; const a = l[0];
      if (effet) { const [W, T] = app.dimensionsApercu(), petit = Math.min(W, T); c.masque = { rot: 0, douceur: 0.25, inverse: false, forme: 'cercle', ...c.masque, x: zone.x - 0.5, y: zone.y - 0.5, l: (zone.l * W) / 2 / petit, h: (zone.h * T) / 2 / petit }; c.masque.cles = l.map((q) => ({ t: q.t - c.debut, x: q.x - a.x, y: q.y - a.y, echelle: memoire.taille ? q.echelle / a.echelle : 1 })); }
      else { c.suivi = true; c.cles = l.map((q) => { const k = memoire.taille ? q.echelle / a.echelle : 1, r = memoire.rotation ? q.rot - a.rot : 0, [W, T] = app.dimensionsApercu(), dx = (e0.x + 0.5 - a.x) * W * k, dy = (e0.y + 0.5 - a.y) * T * k, w = (r * Math.PI) / 180; return { t: q.t - c.debut, x: q.x - 0.5 + (Math.cos(w) * dx - Math.sin(w) * dy) / W, y: q.y - 0.5 + (Math.sin(w) * dx + Math.cos(w) * dy) / T, echelle: e0.echelle * k, rot: e0.rot + r, opacite: e0.opacite, e: 'lineaire' }; }); }
      refaire();
    }, { ic: 'suivre', classe: 'plein' }),
    interrupteur('Suivre aussi la taille', memoire.taille, (x) => { memoire.taille = x; }), !effet && interrupteur('Suivre aussi la rotation', memoire.rotation, (x) => { memoire.rotation = x; }),
    dedans && bouton('Arrêter de suivre', () => { if (effet) delete c.masque.cles; else { Object.assign(c, P.etatA(c, app.local)); c.cles = []; c.suivi = false; } refaire(); }, { classe: 'discret' })];
  },
};
export const cacher = {
  titre: 'Cacher quelque chose', aide: 'Floute un visage, une plaque ou un écran, et suis-le dans la vidéo.', corps: (app) => {
    const v = app.viser({ x: 0.5, y: 0.45, l: 0.24, h: 0.24 }), poser = (nom, force) => { const [W, T] = app.dimensionsApercu(), petit = Math.min(W, T), z = v.zone, bout = P.principaleA(app.p, app.t)?.a, fin = bout ? P.finClip(bout) : app.t + 3; app.ajouterCalque('effet', { nom: 'Zone cachée', debut: app.t, effets: [{ nom, force }], masque: { forme: 'cercle', x: z.x - 0.5, y: z.y - 0.5, l: (z.l * W) / 2 / petit, h: (z.h * T) / 2 / petit, rot: 0, douceur: 0.25, inverse: false } }, Math.max(0.5, fin - app.t)); app.panneau('suivre'); };
    return [h('p.aide', {}, 'Place le cadre sur la zone à cacher, puis choisis.'), h('div.actions', {}, bouton('Flouter', () => poser('flougauss', 1), { classe: 'principal' }), bouton('Pixeliser', () => poser('pixels', 0.9)))];
  },
};
export const suivrepersonne = {
  titre: 'Garder la personne au centre', aide: 'Pour passer une vidéo en largeur au format vertical : l’image se déplace toute seule pour garder la personne visible.', corps: (app) => {
    const c = app.clip, m = medias.get(c.media), { refaire } = outilsDe(app, 'suivrepersonne');
    return [bouton('Suivre la personne', async () => {
      const l = await calcul('Recherche de la personne', 'La première fois, un petit outil est téléchargé', (s, a) => suivrePersonne(m, c.de, c.a, s, a)); if (!l) return; if (l.length < 2) return message('Aucune personne trouvée dans ce clip.', { erreur: true });
      const [W, T] = app.dimensionsApercu(), d = P.dureeClip(c), cles = []; c.cles = []; c.suivi = false; Object.assign(c, { x: 0, y: 0, rot: 0 }); let b = app.moteur.boite(c, 0, m.largeur, m.hauteur); if (b.l < W * 1.02 && b.h < T * 1.02) { c.echelle *= 1.35 / Math.min(b.l / W, b.h / T); b = app.moteur.boite(c, 0, m.largeur, m.hauteur); } else if (b.l < W || b.h < T) { c.echelle *= Math.max(W / b.l, T / b.h); b = app.moteur.boite(c, 0, m.largeur, m.hauteur); }
      const mx = Math.max(0, (b.l / W - 1) / 2), my = Math.max(0, (b.h / T - 1) / 2);
      for (let t = 0; t <= d + 0.001; t += 0.25) { const q = lire(l.map((x) => ({ echelle: 1, rot: 0, ...x })), P.tempsSource(c, Math.min(d, t))); cles.push({ t: Math.min(d, t), x: P.borner(((c.miroirH ? q.x : 1 - q.x) - 0.5) * (b.l / W), -mx, mx), y: P.borner((0.46 - q.y) * (b.h / T), -my, my), echelle: c.echelle, rot: 0, opacite: c.opacite, e: 'lineaire' }); }
      c.cles = cles; c.suivi = true; refaire(); message('L’image suit la personne.');
    }, { ic: 'recadrageauto', classe: 'plein' }), h('p.aide', {}, 'Astuce : choisis d’abord le format 9:16 et « Remplir » dans Format.'),
    c.suivi && bouton('Arrêter de suivre', () => { Object.assign(c, P.etatA(c, app.local)); c.cles = []; c.suivi = false; refaire(); }, { classe: 'discret' })];
  },
};

// ---------- Zooms tout prêts ----------
const ZOOMS = { avant: ['Avance lente', (d) => [[0, 1], [d, 1.25]], 'lineaire'], arriere: ['Recul lent', (d) => [[0, 1.25], [d, 1]], 'lineaire'], coup: ['Coup de zoom', (d, t) => [[0, 1], [t, 1], [t + 0.12, 1.35], [d, 1.35]], 'sortie'], allerretour: ['Aller-retour', (d, t) => [[0, 1], [t, 1], [t + 0.15, 1.4], [t + 0.75, 1]], 'vive'], impact: ['Impact', (d, t) => [[0, 1], [t, 1], [t + 0.06, 1.5], [t + 0.35, 1.12], [d, 1.12]], 'sortie'], gauche: ['Balayage gauche', (d) => [[0, 1.25, 0.1], [d, 1.25, -0.1]], 'lineaire'], droite: ['Balayage droite', (d) => [[0, 1.25, -0.1], [d, 1.25, 0.1]], 'lineaire'], haut: ['Montée', (d) => [[0, 1.25, 0, -0.1], [d, 1.25, 0, 0.1]], 'lineaire'], secoue: ['Secousse', (d, t) => [[0, 1.08], [t, 1.08], ...Array.from({ length: 9 }, (_, i) => [t + 0.045 * (i + 1), 1.08, (i % 2 ? 1 : -1) * 0.03 * (1 - i / 9), ((i >> 1) % 2 ? 1 : -1) * 0.025 * (1 - i / 9)]), [t + 0.5, 1.08]], 'lineaire'] };
export const zooms = {
  titre: 'Zooms tout prêts', aide: 'Les coups de zoom et les secousses partent de la tête de lecture.', corps: (app) => {
    const c = app.clip, d = P.dureeClip(c), { refaire } = outilsDe(app, 'zooms'), poser = (nom, liste, allure) => { const b = { ...P.etatA(c, 0), x: c.cles.length ? 0 : c.x, y: c.cles.length ? 0 : c.y, echelle: c.cles.length ? 1 : c.echelle }, l = liste.filter(([t]) => t <= d + 0.001); Object.assign(c, b); c.suivi = false; c.cles = l.map(([t, z, x = 0, y = 0]) => ({ t, x: b.x + x, y: b.y + y, echelle: b.echelle * z, rot: b.rot, opacite: b.opacite, e: allure })).filter((q, i, a) => !i || q.t > a[i - 1].t + 0.001); app.change(); message(`${nom} : fait.`, { action: ['Voir', () => { app.aller(c.debut + Math.max(0, (l[1]?.[0] ?? 0) - 0.6)); app.jouer(); }] }); };
    const sons = app.p.sons.filter((s) => s.rythme?.length), temps = sons.flatMap((s) => s.rythme.filter((x) => x >= s.de && x <= s.a).map((x) => s.debut + (x - s.de) / s.vitesse - c.debut)).filter((t) => t > 0.05 && t < d - 0.1).sort((a, b) => a - b);
    return [h('div.choix.large', {}, Object.values(ZOOMS).map(([nom, f, al]) => h('button', { type: 'button', onclick: () => poser(nom, f(d, P.borner(app.local, 0.01, Math.max(0.01, d - 0.3))), al) }, h('span', {}, nom)))),
      bouton('Zoomer à chaque temps de la musique', () => { if (!temps.length) return message('Choisis d’abord ta musique, puis « Trouver le rythme ».'); const l = [[0, 1]]; for (const t of temps) { if (t - l.at(-1)[0] < 0.22) continue; l.push([t - 0.03, 1], [t + 0.03, 1.12], [Math.min(d, t + 0.2), 1]); } poser('Zooms sur la musique', l, 'sortie'); }, { ic: 'rythme' }),
      c.cles.length > 0 && bouton('Effacer le mouvement', () => { Object.assign(c, { x: 0, y: 0, echelle: 1, rot: 0 }); c.cles = []; c.suivi = false; refaire(); }, { classe: 'discret' })];
  },
};

// ---------- Masque ----------
export const masque = {
  titre: 'Masque', aide: 'Ne montre qu’une partie du clip.', corps: (app) => {
    const c = app.clip, { vif, fin, refaire } = outilsDe(app, 'masque'), m = c.masque, s = (nom, k, min, max, defaut) => curseur(nom, { min, max, valeur: m[k], defaut, change: (v) => { m[k] = v; vif(); }, fin }), effet = c.genre === 'effet';
    return [effet && h('p.aide', {}, 'Ici, le masque limite l’endroit où l’effet et les couleurs s’appliquent.'),
      choix([[null, 'Aucun'], ['cercle', 'Cercle'], ['rectangle', 'Rectangle'], ['lineaire', 'Moitié'], ['bande', 'Bande'], ['coeur', 'Cœur'], ['etoile', 'Étoile'], ['triangle', 'Triangle'], ['losange', 'Losange'], ['hexagone', 'Hexagone']], m?.forme ?? null, (v) => { c.masque = v && { x: 0, y: 0, l: 0.35, h: 0.35, rot: 0, douceur: 0.02, inverse: false, ...m, forme: v }; refaire(); }, { classe: 'large' }),
      m && [!['lineaire', 'bande'].includes(m.forme) && s('Largeur', 'l', 0.02, 1, 0.35), m.forme !== 'lineaire' && s('Hauteur', 'h', 0.02, 1, 0.35), s('Gauche, droite', 'x', -0.5, 0.5, 0), s('Haut, bas', 'y', -0.5, 0.5, 0), curseur('Rotation', { min: -180, max: 180, pas: 1, valeur: m.rot, defaut: 0, lire: (v) => `${v}°`, change: (v) => { m.rot = v; vif(); }, fin }), s('Bords doux', 'douceur', 0, 1, 0.02), interrupteur('Inverser', m.inverse, (v) => { m.inverse = v; fin(); }), m.cles && h('p.aide', {}, 'Ce masque suit un objet.')]];
  },
};

// ---------- Fond vert et détourage ----------
export const fondvert = {
  titre: 'Fond vert', aide: 'Rend une couleur transparente pour voir ce qu’il y a derrière.', corps: (app) => {
    const c = app.clip, f = c.fondVert, { vif, fin, refaire } = outilsDe(app, 'fondvert');
    return [interrupteur('Enlever une couleur', !!f, (v) => { c.fondVert = v ? { couleur: '#00d03a', tolerance: 0.4, douceur: 0.25 } : null; refaire(); }),
      f && [bouton('Prendre la couleur dans l’image', () => pipette(app, c, (hex) => { f.couleur = hex; c.fondVert = f; refaire(); }), { ic: 'pipette' }), couleur('Couleur à enlever', f.couleur, (v) => { f.couleur = v; vif(); }, fin),
        curseur('Force', { min: 0.05, max: 1, valeur: f.tolerance, defaut: 0.4, change: (v) => { f.tolerance = v; vif(); }, fin }), curseur('Bords doux', { min: 0, max: 1, valeur: f.douceur, defaut: 0.25, change: (v) => { f.douceur = v; vif(); }, fin })]];
  },
};
export const detourer = {
  titre: 'Détourer', aide: 'Sépare la personne du décor, sans fond vert.', corps: (app) => {
    const c = app.clip, { vif, fin, refaire } = outilsDe(app, 'detourer'), f = { mode: 'enlever', force: 0.5, contour: 0, contourCouleur: '#ffffff', couleur: '#ffb26b', ...c.fondPers }, regler = (v, tout) => { c.fondPers = Object.assign(f, v); if (tout) refaire(); else vif(); };
    return [interrupteur('Détourer la personne', c.detourage, async (v) => { if (v) { const pr = progression('Préparation du détourage', { annulable: false }); pr.avance(null); try { await chargerDetourage(); c.detourage = true; } catch (e) { console.error(e); message('Le détourage n’a pas pu se charger. Vérifie ta connexion et réessaie.', { erreur: true }); } pr.fermer(); } else c.detourage = false; refaire(); }),
      c.detourage && [h('h3', {}, 'Le décor derrière'), choix([['enlever', 'Enlever'], ['flou', 'Flouter'], ['sombre', 'Assombrir'], ['couleur', 'Couleur']], f.mode, (v) => regler({ mode: v }, true), { classe: 'large' }),
        ['flou', 'sombre'].includes(f.mode) && curseur('Force', { min: 0.05, max: 1, valeur: f.force, defaut: 0.5, change: (v) => regler({ force: v }), fin }), f.mode === 'couleur' && couleur('Couleur du décor', f.couleur, (v) => regler({ couleur: v }), fin),
        curseur('Contour autour de la personne', { min: 0, max: 1, valeur: f.contour, defaut: 0, change: (v) => regler({ contour: v }), fin }), couleur('Couleur du contour', f.contourCouleur, (v) => regler({ contourCouleur: v, contour: f.contour || 0.4 }), fin)],
      h('p.aide', {}, 'Pour changer de décor : enlève-le ici, puis mets cette vidéo « par-dessus » une autre.')];
  },
};
