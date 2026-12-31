// Dessin des textes, titres, sous-titres, autocollants et formes. Tout est tracé dans une toile 2D, puis envoyé au moteur.
import { etatLettres, borner, dureeClip } from './projet.js';
import { chargerPolice, prete } from './polices.js';
import { dessinerSticker, etatSticker } from './stickers.js';

export const TEXTE_BASE = {
  texte: 'Ton texte', police: 'Poppins', taille: 0.11, couleur: '#ffffff', contour: '#000000', epaisseur: 0, ombre: 0.4,
  boite: null, aligne: 'center', espacement: 0, interligne: 1.15, majuscules: false, surligne: '#ffc247',
};
/** Tout ce qui décore un texte : appliquer un effet remet d'abord ceci. */
export const DECOR_NEUTRE = {
  couleur: '#ffffff', degrade: null, contour: '#000000', epaisseur: 0, contour2: '#ffffff', epaisseur2: 0, ombre: 0, ombreCouleur: null, ombreDist: null, ombreAngle: 90, ombreOp: 0.75,
  lueur: 0, lueurCouleur: '#ff3fb4', relief: 0, reliefCouleur: '#7a1f1f', reliefAngle: 60, boite: null, boiteOp: 1, boiteRond: 0.2, boiteMarge: 0.26, boiteBloc: false,
};
export const STYLES_TEXTE = {
  simple: { nom: 'Simple', s: {} },
  contour: { nom: 'Contour', s: { police: 'Anton', epaisseur: 0.14, ombre: 0 } },
  tiktok: { nom: 'Étiquette', s: { couleur: '#1b1016', boite: '#ffffff', ombre: 0 } },
  jaune: { nom: 'Impact jaune', s: { police: 'Anton', couleur: '#ffd83d', epaisseur: 0.14, majuscules: true } },
  bd: { nom: 'BD', s: { police: 'Bangers', couleur: '#ff5a4f', contour: '#ffffff', epaisseur: 0.16, espacement: 0.03 } },
  neon: { nom: 'Néon', s: { police: 'Pacifico', couleur: '#fff0fb', contour: '#ff3fb4', epaisseur: 0.03, ombre: 0, lueur: 0.9, lueurCouleur: '#ff3fb4' } },
  elegant: { nom: 'Élégant', s: { police: 'Playfair', ombre: 0.3 } },
  affiche: { nom: 'Affiche', s: { police: 'Bebas Neue', taille: 0.18, espacement: 0.06, majuscules: true } },
  jeu: { nom: 'Jeu vidéo', s: { police: 'Press Start', taille: 0.065, couleur: '#7dffb2', contour: '#123324', epaisseur: 0.2, ombre: 0 } },
  feutre: { nom: 'Feutre', s: { police: 'Permanent Marker', couleur: '#ffffff' } },
};
const dg = (angle, ...couleurs) => ({ angle, couleurs });
const OR = dg(90, '#fff6c8', '#f3c74a', '#9a5b10', '#ffe58a', '#b97a1c'), ACIER = dg(90, '#ffffff', '#b9c4cf', '#4c5865', '#e8eef4', '#7d8a97');
// Effets de texte : [nom, décor]. Ils ne changent ni la police, ni la taille.
export const EFFETS_TEXTE = [
  ['Blanc net', { epaisseur: 0.12 }], ['Noir sur blanc', { couleur: '#000000', contour: '#ffffff', epaisseur: 0.14 }], ['Double contour', { couleur: '#ffffff', contour: '#e0263c', epaisseur: 0.1, contour2: '#ffffff', epaisseur2: 0.1 }],
  ['Jaune vif', { couleur: '#ffe135', epaisseur: 0.13 }], ['Rouge alerte', { couleur: '#ff2b2b', contour: '#ffffff', epaisseur: 0.12, ombre: 0.6 }], ['Vert menthe', { couleur: '#6ff7b8', contour: '#0c3b2a', epaisseur: 0.12 }],
  ['Or', { degrade: OR, contour: '#4a2500', epaisseur: 0.06, ombre: 0.7 }], ['Acier', { degrade: ACIER, contour: '#1c232b', epaisseur: 0.06, ombre: 0.7 }], ['Cuivre', { degrade: dg(90, '#ffe3cf', '#d98452', '#6d2f12', '#f3b088'), contour: '#2d1006', epaisseur: 0.05, ombre: 0.6 }],
  ['Coucher de soleil', { degrade: dg(90, '#ffe259', '#ff7b3a', '#d6246e'), ombre: 0.5 }], ['Océan', { degrade: dg(90, '#b8fff4', '#27a6ff', '#1b3fd6'), ombre: 0.5 }], ['Bonbon', { degrade: dg(0, '#ff7ac6', '#ffb86c', '#fff27a'), contour: '#ffffff', epaisseur: 0.1, contour2: '#c2267f', epaisseur2: 0.06 }],
  ['Holographique', { degrade: dg(20, '#9dfcff', '#d7a6ff', '#ffb3e6', '#fff3a8', '#a4ffcf'), contour: '#2a2350', epaisseur: 0.05, lueur: 0.35, lueurCouleur: '#b69cff' }], ['Arc-en-ciel', { degrade: dg(0, '#ff3b3b', '#ff9f1a', '#ffe93b', '#37d67a', '#2d9cff', '#a24bff'), contour: '#ffffff', epaisseur: 0.08 }],
  ['Flammes', { degrade: dg(90, '#fff7a8', '#ffb01f', '#ff4b12', '#9c0d00'), contour: '#3c0400', epaisseur: 0.08, lueur: 0.6, lueurCouleur: '#ff5a10' }], ['Glace', { degrade: dg(90, '#ffffff', '#bfeaff', '#5bb8f0'), contour: '#1a5e94', epaisseur: 0.07, lueur: 0.4, lueurCouleur: '#8fdcff' }],
  ['Néon rose', { couleur: '#fff0fa', contour: '#ff3fb4', epaisseur: 0.03, lueur: 1, lueurCouleur: '#ff2fa8' }], ['Néon bleu', { couleur: '#effbff', contour: '#33b8ff', epaisseur: 0.03, lueur: 1, lueurCouleur: '#1a9dff' }], ['Néon vert', { couleur: '#f3fff0', contour: '#4dff6a', epaisseur: 0.03, lueur: 1, lueurCouleur: '#22ff4b' }], ['Néon vide', { couleur: '#00000000', contour: '#ffcf5a', epaisseur: 0.07, lueur: 1, lueurCouleur: '#ff9d1f' }],
  ['Contour seul', { couleur: '#00000000', contour: '#ffffff', epaisseur: 0.07 }], ['Relief rouge', { couleur: '#ffffff', relief: 0.16, reliefCouleur: '#d3232f', epaisseur: 0 }], ['Relief bleu', { couleur: '#ffe94a', relief: 0.18, reliefCouleur: '#1b46c9', contour: '#0b1f63', epaisseur: 0.05 }], ['Relief or', { degrade: OR, relief: 0.14, reliefCouleur: '#6b3c08' }],
  ['Jeu', { degrade: dg(90, '#fff48a', '#ffb400'), contour: '#5a2400', epaisseur: 0.1, relief: 0.12, reliefCouleur: '#8a3a00' }], ['Bande dessinée', { couleur: '#ffe000', contour: '#000000', epaisseur: 0.12, relief: 0.1, reliefCouleur: '#000000' }], ['Rétro 80', { degrade: dg(90, '#38e8ff', '#ffffff', '#ff3fb4', '#6a1fd0'), contour: '#14043a', epaisseur: 0.07, lueur: 0.5, lueurCouleur: '#ff3fb4' }],
  ['Ombre dure', { couleur: '#ffffff', ombre: 0.01, ombreCouleur: '#000000', ombreDist: 0.09, ombreAngle: 45, ombreOp: 1 }], ['Ombre rose', { couleur: '#ffffff', ombre: 0.01, ombreCouleur: '#ff4f9a', ombreDist: 0.08, ombreAngle: 45, ombreOp: 1 }], ['Ombre douce', { couleur: '#ffffff', ombre: 1.6, ombreDist: 0.06 }],
  ['Étiquette noire', { couleur: '#ffffff', boite: '#000000' }], ['Étiquette blanche', { couleur: '#111111', boite: '#ffffff' }], ['Étiquette jaune', { couleur: '#111111', boite: '#ffe135', boiteRond: 0.05 }], ['Étiquette rouge', { couleur: '#ffffff', boite: '#e3202e', boiteRond: 0.05 }], ['Verre fumé', { couleur: '#ffffff', boite: '#000000', boiteOp: 0.45, boiteBloc: true, boiteMarge: 0.4 }], ['Pastille', { couleur: '#ffffff', boite: '#6b4bff', boiteRond: 0.55, boiteMarge: 0.45 }],
];

// ---------- Bulles et cadres derrière le texte ----------
// f(x, l, h, k) trace la forme autour d'un texte de l × h, centré en (0, 0) ; k est la hauteur des lettres.
const queue = (x, l, h, k, r) => { x.beginPath(); x.moveTo(-l / 2 + r, -h / 2); x.arcTo(l / 2, -h / 2, l / 2, h / 2, r); x.arcTo(l / 2, h / 2, -l / 2, h / 2, r); x.lineTo(-l / 2 + r + k * 0.9, h / 2); x.lineTo(-l / 2 + k * 0.2, h / 2 + k * 0.6); x.lineTo(-l / 2 + r + k * 0.1, h / 2); x.arcTo(-l / 2, h / 2, -l / 2, -h / 2, r); x.arcTo(-l / 2, -h / 2, l / 2, -h / 2, r); x.closePath(); };
const peindre = (x, b, k, plein = true) => { if (plein) { x.fillStyle = b.couleur; x.fill(); } if (b.bord) { x.strokeStyle = b.bord; x.lineWidth = k * 0.09; x.stroke(); } };
const irregulier = (n) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
export const BULLES = {
  ronde: { nom: 'Bulle', c: '#ffffff', t: '#111111', f(x, l, h, k, b) { l += k * 0.9; h += k * 0.6; queue(x, l, h, k, Math.min(h / 2, k * 0.55)); peindre(x, b, k); } },
  bd: { nom: 'BD', c: '#ffffff', t: '#111111', o: '#111111', f(x, l, h, k, b) { l = l * 1.25 + k; h = h * 1.25 + k * 0.7; x.beginPath(); x.ellipse(0, 0, l / 2, h / 2, 0, 0.62 * Math.PI, 2.52 * Math.PI); x.lineTo(-l * 0.28, h / 2 + k * 0.75); x.closePath(); peindre(x, b, k); } },
  pensee: { nom: 'Pensée', c: '#ffffff', t: '#111111', f(x, l, h, k, b) { l += k * 0.8; h += k * 0.6; const n = Math.max(8, Math.round((l + h) / k / 0.55)); x.beginPath(); for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, px = (Math.cos(a) * l) / 2, py = (Math.sin(a) * h) / 2; x.moveTo(px + k * 0.42, py); x.arc(px, py, k * 0.42, 0, 7); } x.ellipse(0, 0, l / 2, h / 2, 0, 0, 7); x.moveTo(-l * 0.3 + k * 0.2, h / 2 + k * 0.75); x.arc(-l * 0.3, h / 2 + k * 0.75, k * 0.2, 0, 7); x.moveTo(-l * 0.36 + k * 0.11, h / 2 + k * 1.1); x.arc(-l * 0.36, h / 2 + k * 1.1, k * 0.11, 0, 7); peindre(x, { couleur: b.couleur }, k); } },
  cri: { nom: 'Cri', c: '#ffe135', t: '#111111', o: '#111111', f(x, l, h, k, b) { const n = 18; x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / n) * Math.PI, r = i % 2 ? 0.66 : 0.92 + irregulier(i) * 0.18; x.lineTo(Math.cos(a) * (l + k * 0.9) * r, Math.sin(a) * (h + k * 0.9) * r); } x.closePath(); peindre(x, b, k); } },
  sms: { nom: 'Message', c: '#1f8bff', t: '#ffffff', f(x, l, h, k, b) { l += k * 0.9; h += k * 0.55; const r = Math.min(h / 2, k * 0.62); x.beginPath(); x.moveTo(l / 2 - r * 0.9, h / 2); x.quadraticCurveTo(l / 2, h / 2, l / 2 + k * 0.32, h / 2 + k * 0.08); x.quadraticCurveTo(l / 2, h / 2 - k * 0.15, l / 2, h / 2 - r); x.lineTo(l / 2 - r, h / 2 - r); x.fillStyle = b.couleur; x.fill(); x.beginPath(); x.roundRect(-l / 2, -h / 2, l, h, r); peindre(x, { couleur: b.couleur }, k); } },
  carte: { nom: 'Carte', c: '#ffffff', t: '#111111', f(x, l, h, k, b) { x.save(); x.shadowColor = '#0006'; x.shadowBlur = k * 0.4; x.shadowOffsetY = k * 0.12; x.beginPath(); x.roundRect(-l / 2 - k * 0.5, -h / 2 - k * 0.35, l + k, h + k * 0.7, k * 0.3); peindre(x, b, k); x.restore(); } },
  pilule: { nom: 'Pilule', c: '#ffb26b', t: '#111111', f(x, l, h, k, b) { x.beginPath(); x.roundRect(-l / 2 - k * 0.6, -h / 2 - k * 0.15, l + k * 1.2, h + k * 0.3, (h + k * 0.3) / 2); peindre(x, b, k); } },
  barre: { nom: 'Bandeau', c: '#000000', t: '#ffffff', o: '#ffb26b', f(x, l, h, k, b) { x.beginPath(); x.rect(-l / 2 - k * 0.45, -h / 2 - k * 0.18, l + k * 0.9, h + k * 0.36); x.fillStyle = b.couleur; x.fill(); x.fillStyle = b.bord ?? '#ffb26b'; x.fillRect(-l / 2 - k * 0.63, -h / 2 - k * 0.18, k * 0.18, h + k * 0.36); } },
  biais: { nom: 'Biseau', c: '#e3202e', t: '#ffffff', f(x, l, h, k, b) { const L = l / 2 + k * 0.5, H = h / 2 + k * 0.12, d = k * 0.35; x.beginPath(); x.moveTo(-L + d, -H); x.lineTo(L + d, -H); x.lineTo(L - d, H); x.lineTo(-L - d, H); x.closePath(); peindre(x, b, k); } },
  ruban: { nom: 'Ruban', c: '#d2283c', t: '#ffffff', f(x, l, h, k, b) { const L = l / 2 + k * 0.45, H = h / 2 + k * 0.1, e = k * 0.7, d = k * 0.24; x.fillStyle = b.couleur; x.globalAlpha *= 0.99; for (const s of [-1, 1]) { x.save(); x.scale(s, 1); x.beginPath(); x.moveTo(L - d, -H + d); x.lineTo(L + e, -H + d); x.lineTo(L + e - H * 0.6, d); x.lineTo(L + e, H + d); x.lineTo(L - d, H + d); x.closePath(); x.fill(); x.fillStyle = '#0005'; x.fill(); x.fillStyle = b.couleur; x.restore(); } x.beginPath(); x.rect(-L, -H, L * 2, H * 2); peindre(x, b, k); } },
  etiquette: { nom: 'Prix', c: '#ffd23d', t: '#111111', f(x, l, h, k, b) { const L = l / 2 + k * 0.35, H = h / 2 + k * 0.15, p = H * 0.9; x.beginPath(); x.moveTo(-L, -H); x.lineTo(L, -H); x.lineTo(L, H); x.lineTo(-L, H); x.lineTo(-L - p, 0); x.closePath(); x.moveTo(-L - p * 0.25 + k * 0.1, 0); x.arc(-L - p * 0.25, 0, k * 0.1, 0, 7, true); peindre(x, b, k); } },
  ticket: { nom: 'Ticket', c: '#fff4dc', t: '#3a2413', f(x, l, h, k, b) { const L = l / 2 + k * 0.6, H = h / 2 + k * 0.3, r = k * 0.22; x.beginPath(); x.moveTo(-L, -H); x.lineTo(L, -H); x.lineTo(L, -r); x.arc(L, 0, r, -Math.PI / 2, Math.PI / 2, true); x.lineTo(L, H); x.lineTo(-L, H); x.lineTo(-L, r); x.arc(-L, 0, r, Math.PI / 2, -Math.PI / 2, true); x.closePath(); peindre(x, b, k); } },
  postit: { nom: 'Post-it', c: '#ffe873', t: '#2b2410', f(x, l, h, k, b) { const L = l / 2 + k * 0.5, H = h / 2 + k * 0.45, p = k * 0.5; x.save(); x.shadowColor = '#0007'; x.shadowBlur = k * 0.3; x.shadowOffsetY = k * 0.12; x.beginPath(); x.moveTo(-L, -H); x.lineTo(L, -H); x.lineTo(L, H - p); x.lineTo(L - p, H); x.lineTo(-L, H); x.closePath(); x.fillStyle = b.couleur; x.fill(); x.restore(); x.beginPath(); x.moveTo(L, H - p); x.lineTo(L - p, H); x.lineTo(L - p, H - p); x.closePath(); x.fillStyle = '#0003'; x.fill(); } },
  papier: { nom: 'Papier déchiré', c: '#f6f1e7', t: '#1c1712', f(x, l, h, k, b) { const L = l / 2 + k * 0.45, H = h / 2 + k * 0.25, n = Math.max(6, Math.round((L * 2) / k / 0.28)); x.save(); x.shadowColor = '#0008'; x.shadowBlur = k * 0.25; x.shadowOffsetY = k * 0.08; x.beginPath(); for (let i = 0; i <= n; i++) x.lineTo(-L + (i / n) * 2 * L, -H + irregulier(i) * k * 0.16); for (let i = 0; i <= n; i++) x.lineTo(L - (i / n) * 2 * L, H - irregulier(i + 50) * k * 0.16); x.closePath(); x.fillStyle = b.couleur; x.fill(); x.restore(); } },
  pinceau: { nom: 'Pinceau', c: '#ff4f6d', t: '#ffffff', f(x, l, h, k, b) { const L = l / 2 + k * 0.5, H = h / 2 + k * 0.06, n = 9; x.fillStyle = b.couleur; for (let i = 0; i < n; i++) { const y = -H + ((i + 0.5) / n) * 2 * H; x.beginPath(); x.roundRect(-L - irregulier(i) * k * 0.5, y - H / n - 1, 2 * L + irregulier(i) * k * 0.5 + irregulier(i + 9) * k * 0.6, (2 * H) / n + 2, H / n); x.fill(); } } },
  marqueur: { nom: 'Surligneur', c: '#fff04a', t: '#111111', f(x, l, h, k, b) { x.save(); x.rotate(-0.012); x.globalAlpha *= 0.92; x.fillStyle = b.couleur; x.beginPath(); x.moveTo(-l / 2 - k * 0.25, -h * 0.28); x.lineTo(l / 2 + k * 0.3, -h * 0.36); x.lineTo(l / 2 + k * 0.18, h * 0.42); x.lineTo(-l / 2 - k * 0.32, h * 0.46); x.closePath(); x.fill(); x.restore(); } },
  cadre: { nom: 'Cadre', c: '#ffffff', f(x, l, h, k, b) { x.strokeStyle = b.couleur; x.lineWidth = k * 0.08; x.strokeRect(-l / 2 - k * 0.5, -h / 2 - k * 0.3, l + k, h + k * 0.6); } },
  coins: { nom: 'Coins', c: '#ffffff', f(x, l, h, k, b) { const L = l / 2 + k * 0.5, H = h / 2 + k * 0.3, e = k * 0.6; x.strokeStyle = b.couleur; x.lineWidth = k * 0.1; x.beginPath(); for (const [a, o] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { x.moveTo(a * L, o * (H - e)); x.lineTo(a * L, o * H); x.lineTo(a * (L - e), o * H); } x.stroke(); } },
  neon: { nom: 'Enseigne', c: '#ff3fb4', f(x, l, h, k, b) { x.save(); x.strokeStyle = '#fff'; x.lineWidth = k * 0.07; x.shadowColor = b.couleur; x.beginPath(); x.roundRect(-l / 2 - k * 0.5, -h / 2 - k * 0.3, l + k, h + k * 0.6, k * 0.35); for (const f of [0.7, 0.4, 0.2]) { x.shadowBlur = k * f; x.stroke(); } x.restore(); } },
  guillemets: { nom: 'Citation', c: '#ffb26b', f(x, l, h, k, b) { x.fillStyle = b.couleur; x.font = `${k * 2}px Georgia, serif`; x.textBaseline = 'alphabetic'; x.textAlign = 'center'; x.fillText('“', -l / 2 - k * 0.2, -h / 2 + k * 0.95); x.fillText('”', l / 2 + k * 0.2, h / 2 + k * 1.15); } },
};

// ---------- Formes à poser sur la vidéo ----------
// Tracées dans un carré de côté 1 centré en (0, 0). plein : remplie ; sinon c'est un trait, qui peut se dessiner tout seul.
const T = (d) => new Path2D(d);
export const FORMES_LIBRES = {
  fleche: { nom: 'Flèche', d: 'M-.42 0H.38M.1 -.26L.4 0L.1 .26', e: 0.12 }, flecheCourbe: { nom: 'Flèche courbe', d: 'M-.4 .3C-.35 -.25 .1 -.4 .34 -.02M.08 -.06L.36 .02L.42 -.27', e: 0.09 }, flecheBoucle: { nom: 'Flèche à boucle', d: 'M-.44 .1C-.2 -.3 .12 -.3 .08 -.04C.04 .16 -.18 .1 -.1 -.08C0 -.3 .24 -.18 .38 .14M.16 .16L.4 .2L.44 -.06', e: 0.07 },
  cercle: { nom: 'Entourer', d: 'M.12 -.36C-.3 -.44 -.5 -.12 -.42 .12C-.32 .42 .3 .42 .42 .1C.52 -.2 .16 -.42 -.2 -.33', e: 0.05 }, souligne: { nom: 'Souligner', d: 'M-.46 -.04C-.2 -.1 .2 -.1 .46 -.06C.2 -.04 -.1 .02 -.26 .08C0 .04 .2 .04 .34 .07', e: 0.05 }, gribouille: { nom: 'Gribouillis', d: 'M-.44 .1L-.3 -.16L-.2 .14L-.06 -.18L.04 .14L.18 -.18L.26 .14L.42 -.14', e: 0.06 },
  croix: { nom: 'Croix', d: 'M-.32 -.32L.32 .32M.32 -.32L-.32 .32', e: 0.13 }, coche: { nom: 'Validé', d: 'M-.38 .04L-.12 .3L.38 -.28', e: 0.13 }, cadre: { nom: 'Cadre', d: 'M-.44 -.3H.44V.3H-.44Z', e: 0.05 }, rond: { nom: 'Anneau', d: 'M0 -.42A.42 .42 0 1 1 -.001 -.42', e: 0.07 }, spirale: { nom: 'Spirale', d: 'M0 0C.08 -.08 .16 .06 .04 .12C-.12 .18 -.22 0 -.14 -.14C0 -.32 .3 -.2 .32 .04C.32 .34 -.04 .44 -.26 .3', e: 0.05 }, rayons: { nom: 'Rayons', d: 'M-.4 -.02L-.2 0M-.3 -.32L-.15 -.17M0 -.44V-.23M.3 -.32L.15 -.17M.4 -.02L.2 0', e: 0.06 },
  etoile: { nom: 'Étoile', d: 'M0 -.45L.13 -.14L.46 -.12L.2 .09L.29 .42L0 .23L-.29 .42L-.2 .09L-.46 -.12L-.13 -.14Z', plein: true }, coeur: { nom: 'Cœur', d: 'M0 .4C-.62 -.02 -.44 -.42 -.2 -.4C-.08 -.39 0 -.28 0 -.22C0 -.28 .08 -.39 .2 -.4C.44 -.42 .62 -.02 0 .4Z', plein: true }, eclair: { nom: 'Éclair', d: 'M.08 -.46L-.28 .06H-.02L-.1 .46L.28 -.1H.02Z', plein: true }, bulle: { nom: 'Goutte', d: 'M0 -.44C.1 -.2 .3 0 .3 .16A.3 .3 0 0 1 -.3 .16C-.3 0 -.1 -.2 0 -.44Z', plein: true },
  carre: { nom: 'Carré', d: 'M-.42 -.42H.42V.42H-.42Z', plein: true }, disque: { nom: 'Disque', d: 'M0 -.44A.44 .44 0 1 1 -.001 -.44Z', plein: true }, triangle: { nom: 'Triangle', d: 'M0 -.42L.46 .38H-.46Z', plein: true }, bandeau: { nom: 'Bandeau', d: 'M-.48 -.1H.48V.1H-.48Z', plein: true },
};
function dessinerForme(c, petit, etat, toile) {
  const f = FORMES_LIBRES[c.forme] ?? FORMES_LIBRES.fleche, k = Math.max(8, c.taille * petit), m = k * (0.1 + (c.lueur ?? 0) * 0.35), n = Math.ceil(k / 2 + m) * 2, x = toile.getContext('2d'), u = etat?.e?.[1] ?? etat?.s?.[1] ?? 1;
  toile.width = toile.height = Math.min(8192, n); x.translate(n / 2, n / 2); x.scale(k, k); x.lineCap = x.lineJoin = 'round';
  if (c.lueur) { x.shadowColor = c.lueurCouleur ?? c.couleur; x.shadowBlur = k * 0.12 * c.lueur; } else if (c.ombre) { x.shadowColor = '#000a'; x.shadowBlur = k * 0.05 * c.ombre; x.shadowOffsetY = k * 0.015; }
  const p = T(f.d), contour = c.epaisseur ?? 0;
  if (f.plein) { if (contour) { x.strokeStyle = c.contour; x.lineWidth = contour * 0.5; x.stroke(p); } x.fillStyle = c.couleur; x.fill(p); }
  else { const e = f.e * (c.trait ?? 1); if (u < 1) { if (u <= 0) return toile; x.setLineDash([u * 3.2, 9]); } if (contour) { x.strokeStyle = c.contour; x.lineWidth = e + contour * 0.35; x.stroke(p); x.shadowColor = 'transparent'; } x.strokeStyle = c.couleur; x.lineWidth = e; x.stroke(p); }
  toile.utile = [k, k]; return toile;
}

// ---------- Mise en page ----------
const LIEES = /[\u0590-\u08ff\u0900-\u0dff\u1000-\u109f\ufb1d-\ufeff]/; // écritures dont les lettres se touchent : jamais découpées
const decoupe = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('fr', { granularity: 'grapheme' }) : null;
const lettresDe = (s) => (decoupe ? Array.from(decoupe.segment(s), (x) => x.segment) : [...s]);
const casse = (c) => { const t = c.texte; if (c.majuscules) return t.toLocaleUpperCase('fr'); if (c.casse === 'min') return t.toLocaleLowerCase('fr'); if (c.casse === 'cap') return t.toLocaleLowerCase('fr').replace(/(^|[\s'’-])(\p{L})/gu, (m, a, b) => a + b.toLocaleUpperCase('fr')); return t; };

const dynamique = new Set(['id', 'debut', 'x', 'y', 'echelle', 'rot', 'opacite', 'cles', 'de', 'a', 'vitesse', 'reglages', 'effets', 'filtre', 'mots', 'masque', 'animE', 'animS', 'animB', 'etalon', 'flouMouv', 'volumes']);
/** Ce qui change dans un texte à l'instant t : mot prononcé et animation des lettres. */
export function etatTexte(c, t) {
  const l = etatLettres(c, t);
  return { actif: c.mots ? c.mots.findLastIndex((m) => t >= m.t0) : -1, l, s: c.sticker ? etatSticker(c, t, dureeClip(c)) : null };
}
export const cleTexte = (c, petit, large, { actif, l, s }) => `${JSON.stringify(c, (k, v) => (dynamique.has(k) ? undefined : v))}|${petit}|${large}|${actif}|${l ? JSON.stringify(l) : ''}|${s ? `${s.t}|${s.d}|${s.pret}` : ''}|${prete(c.police)}`;

const PAR_MOT = new Set(['motparmot', 'impact']), etagement = (u, k, n, d = 0.4) => borner((u - ((1 - d) * k) / Math.max(1, n - 1)) / d, 0, 1), ressort = (u) => (u >= 1 ? 1 : 1 - Math.cos(u * 12) * Math.exp(-u * 5.5));
const CODE = 'ABCDEFGHKLMNPRSTUVXYZ0123456789#%&@$?';
/** Déplace une lettre pendant l'arrivée ou le départ. e : { dx, dy, s, ex, ey, rot, a, txt } en hauteurs de lettre. */
function bouger(nom, u, g, N, e) {
  const parMot = PAR_MOT.has(nom), k = nom === 'lignes' ? g.ligne : parMot ? g.nm : g.i, n = nom === 'lignes' ? N.lignes : parMot ? N.mots : N.lettres, r = irregulier(g.i + 1), r2 = irregulier(g.i + 77);
  const p = etagement(u, k, n, nom === 'lignes' ? 0.55 : 0.4), o = 1 - (1 - p) ** 3, m = 1 - o, vite = Math.min(1, p * 2.5);
  switch (nom) {
    case 'machine': e.a *= g.i < Math.round(u * N.lettres) ? 1 : 0; break;
    case 'motparmot': e.a *= vite; e.dy += m * 0.25; break;
    case 'lignes': e.a *= vite; e.dy += m * 0.7; break;
    case 'leve': e.a *= vite; e.dy += m * 0.9; break;
    case 'tombe': e.a *= Math.min(1, p * 5); e.dy -= (1 - ressort(p)) * 1.3; break;
    case 'bond': e.a *= Math.min(1, p * 5); e.s *= Math.max(0, ressort(p)); break;
    case 'glisse': e.a *= vite; e.dx += m * 1.6; break;
    case 'tournel': e.a *= vite; e.rot -= m * 180; e.s *= 0.3 + 0.7 * o; break;
    case 'eclate': { const q = 1 - (1 - u) ** 3; e.a *= Math.min(1, u * 2); e.dx += (r - 0.5) * 7 * (1 - q); e.dy += (r2 - 0.5) * 5 * (1 - q); e.rot += (r - 0.5) * 420 * (1 - q); break; }
    case 'etirel': e.a *= Math.min(1, p * 5); e.ey *= Math.max(0.02, ressort(p)); break;
    case 'pivote': e.a *= Math.min(1, p * 4); e.ex *= Math.max(0.01, Math.sin((o * Math.PI) / 2)); break;
    case 'code': e.a *= p > 0 ? 1 : 0; if (p > 0 && p < 1 && g.s.trim()) e.txt = CODE[Math.floor(irregulier(g.i * 13 + Math.floor(u * 40)) * CODE.length)]; break;
    case 'impact': e.a *= vite; e.s *= 1 + m * 2.4; break;
    case 'neon': { const q = borner((u - r * 0.5) / 0.5, 0, 1); e.a *= q <= 0 ? 0.06 : q >= 1 ? 1 : irregulier(Math.floor(q * 9) + g.i * 3) > 0.45 ? 1 : 0.15; break; }
    case 'ecarte': { const q = 1 - (1 - u) ** 3; e.a *= Math.min(1, u * 1.8); e.dx += (g.cx / N.corps) * (1 - q) * 0.9; break; }
    case 'vaguel': e.a *= vite; e.dy += Math.sin(m * Math.PI * 2) * m * 0.9 + m * 0.3; break;
    case 'hasard': e.a *= borner((u - r * 0.7) / 0.3, 0, 1); break;
  }
}
function boucler([nom, f, g01], g, N, e, c) {
  const tour = f * 2 * Math.PI;
  switch (nom) {
    case 'ondule': e.dy += Math.sin(tour - g.i * 0.5) * 0.14; break;
    case 'saute': { const q = (((f - (g.i / Math.max(1, N.lettres)) * 0.6) % 1) + 1) % 1; if (q < 0.35) e.dy -= Math.sin((q / 0.35) * Math.PI) * 0.38; break; }
    case 'arcenciel': e.couleur = `hsl(${(((g.i * 26 - f * 360) % 360) + 360) % 360} 95% 66%)`; break;
    case 'tremble': { const s = Math.floor(f * 14); e.dx += (irregulier(g.i + s * 7) - 0.5) * 0.07; e.dy += (irregulier(g.i + s * 13 + 5) - 0.5) * 0.09; e.rot += (irregulier(g.i + s * 3) - 0.5) * 8; break; }
    case 'dandine': e.rot += Math.sin(tour + (g.i % 2) * Math.PI) * 9; break;
    case 'scintille': e.a *= 0.3 + 0.7 * Math.abs(Math.sin(tour / 2 + irregulier(g.i) * 6.28)); break;
    case 'karaoke': if ((g.i + 0.5) / N.lettres < Math.min(1, g01 * 1.15)) e.couleur = c.surligne ?? '#ffc247'; break;
  }
}

/** Dessine un texte ; renvoie la toile, avec toile.utile = [largeur, hauteur] du texte sans ses marges. */
export function dessinerTexte(c, petit, large, haut, { actif = -1, l: etat = null, s = null } = {}, toile = document.createElement('canvas')) {
  if (c.sticker) return dessinerSticker(c, petit, { ...(s ?? { t: 1.6, d: 3 }), r: large / haut }, toile);
  if (c.forme) return dessinerForme(c, petit, etat, toile);
  const x = toile.getContext('2d'), corps = Math.max(4, c.taille * petit), mode = c.mots ? c.modeMots ?? 'couleur' : null;
  const police = `${c.italique ? 'italic ' : ''}${c.gras ? 'bold ' : ''}${corps}px "${c.police}", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  const preparer = () => { x.font = police; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.lineJoin = 'round'; x.lineCap = 'round'; };
  preparer();
  const brut = mode === 'un' ? (c.majuscules ? (c.mots[Math.max(0, actif)]?.m ?? '').toLocaleUpperCase('fr') : c.mots[Math.max(0, actif)]?.m ?? '') : casse(c), max = large * 0.92 / (Math.abs(c.courbure ?? 0) > 0.05 ? 0.8 : 1), esp = corps * (c.espacement ?? 0), pas = corps * c.interligne, base = x.measureText('H').actualBoundingBoxAscent / 2 || corps * 0.35;
  const lettre = !LIEES.test(brut) && !!(esp || c.courbure || etat), mesure = (s) => x.measureText(s).width + (esp ? esp * lettresDe(s).length : 0), blanc = mesure(' ');
  // Retour à la ligne automatique ; chaque mot garde son numéro pour les sous-titres
  const lignes = []; let numero = 0;
  for (const para of brut.split('\n')) {
    let l = [], w = 0;
    for (const mot of para.split(' ')) {
      const lm = mesure(mot);
      if (l.length && w + blanc + lm > max) { lignes.push({ mots: l, w }); l = []; w = 0; }
      const xm = l.length ? w + blanc : 0; l.push({ mot, x: xm, w: lm, n: mot ? numero++ : -1 }); w = xm + lm;
    }
    lignes.push({ mots: l, w });
  }
  const W = Math.max(1, ...lignes.map((l) => l.w)), H = pas * lignes.length, dec = (l) => (c.aligne === 'left' ? -W / 2 : c.aligne === 'right' ? W / 2 - l.w : -l.w / 2);
  // Glyphes : lettres ou mots entiers, placés par leur centre
  const G = []; let i = 0;
  lignes.forEach((l, li) => { l.cx = dec(l) + l.w / 2; l.cy = (li + 0.5) * pas - H / 2; for (const [k, m] of l.mots.entries()) {
    const x0 = dec(l) + m.x, suite = k < l.mots.length - 1 ? blanc : 0;
    if (!lettre) { if (m.mot) G.push({ s: m.mot, w: m.w, cx: x0 + m.w / 2, cy: l.cy, rot: 0, i: i++, nm: m.n, ligne: li, suite }); continue; }
    let avant = '', xa = 0; const t = lettresDe(m.mot);
    t.forEach((s, q) => { avant += s; const xb = mesure(avant); G.push({ s, w: xb - xa - esp, cx: x0 + xa + (xb - xa - esp) / 2, cy: l.cy, rot: 0, i: i++, nm: m.n, ligne: li, suite: esp + (q === t.length - 1 ? suite : 0) }); xa = xb; });
  } });
  const N = { lettres: G.length, mots: numero, lignes: lignes.length, corps };
  if (c.courbure) { // le texte suit un arc de cercle
    const k = c.courbure, R = W / (Math.abs(k) * 5.3), s = Math.sign(k);
    for (const g of G) { const a = g.cx / R, r = R - s * g.cy; g.cx = r * Math.sin(a); g.cy = s * (R - r * Math.cos(a)); g.rot = s * a; }
  }
  let x0 = -W / 2, x1 = W / 2, y0 = -H / 2, y1 = H / 2;
  if (c.courbure && G.length) { const q = corps * 0.6, b = (f, p) => f(...G.map((g) => g[p])); x0 = b(Math.min, 'cx') - q; x1 = b(Math.max, 'cx') + q; y0 = b(Math.min, 'cy') - q; y1 = b(Math.max, 'cy') + q; }
  const ombre = c.ombre ?? 0, dist = c.ombreDist ?? (c.ombreCouleur ? 0 : 0.05), relief = c.relief ?? 0, lueur = c.lueur ?? 0, bulle = c.bulle && BULLES[c.bulle.forme];
  const large2 = etat && ['eclate', 'ecarte', 'glisse', 'impact'].some((n) => n === etat.e?.[0] || n === etat.s?.[0]);
  const marge = corps * (0.35 + (c.epaisseur ?? 0) + (c.epaisseur2 ?? 0) + relief + Math.min(2, ombre) * 0.35 + (ombre ? dist : 0) + lueur * 0.7 + (c.boite ? c.boiteMarge ?? 0.26 : 0) + (large2 ? 3 : etat ? 1.3 : 0)) + (bulle ? corps * 1.3 + (c.bulle.forme === 'cri' ? W * 0.55 : c.bulle.forme === 'bd' ? W * 0.13 : 0) : 0);
  const cl = 2 * Math.ceil((x1 - x0) / 2 + marge), ch = 2 * Math.ceil((y1 - y0) / 2 + marge), q = Math.min(1, 8190 / Math.max(cl, ch));
  toile.width = Math.max(2, Math.round(cl * q)); toile.height = Math.max(2, Math.round(ch * q)); toile.utile = [x1 - x0 + corps * 0.3, y1 - y0 + corps * 0.1];
  const autour = 2 * corps * (bulle ? 0.85 : (c.boite ? c.boiteMarge ?? 0.26 : 0) + (c.epaisseur ?? 0) + (c.epaisseur2 ?? 0) + relief * 0.7 + lueur * 0.35); toile.visible = [toile.utile[0] + autour + (bulle ? (c.bulle.forme === 'cri' ? W * 0.55 : c.bulle.forme === 'bd' ? W * 0.2 : 0) : 0), toile.utile[1] + autour];
  x.scale(q, q); preparer(); x.translate(cl / 2 - (x0 + x1) / 2, ch / 2 - (y0 + y1) / 2);
  const mvt = etat && { e: etat.e ?? etat.s, b: etat.b };
  // État de chaque glyphe : animation, mot prononcé
  for (const g of G) {
    const e = g.e = { dx: 0, dy: 0, s: 1, ex: 1, ey: 1, rot: 0, a: 1, couleur: null, txt: null };
    if (mvt?.e) bouger(mvt.e[0], mvt.e[1], g, N, e); if (mvt?.b) boucler(mvt.b, g, N, e, c);
    if (mode && mode !== 'un') { const dit = g.nm <= actif, la = g.nm === actif; if (mode === 'couleur' && la) e.couleur = c.surligne; if (mode === 'pop' && la) { e.couleur = c.surligne; e.s *= 1.16; } if (mode === 'dit' && dit) e.couleur = c.surligne; if (mode === 'apparait' && !dit) e.a = 0; }
  }
  const presence = mvt?.e ? Math.min(1, mvt.e[1] * 2.5) : 1;
  if (bulle && brut.trim()) { x.save(); x.globalAlpha = presence; x.lineJoin = 'round'; bulle.f(x, W, H, corps, { couleur: c.bulle.couleur ?? bulle.c, bord: c.bulle.bord ?? bulle.o }); x.restore(); preparer(); }
  if (c.boite && !c.courbure) {
    const mg = corps * (c.boiteMarge ?? 0.26), r = corps * (c.boiteRond ?? 0.2); x.save(); x.globalAlpha = presence * (c.boiteOp ?? 1); x.fillStyle = c.boite; x.beginPath();
    if (c.boiteBloc) x.roundRect(-W / 2 - mg, -H / 2 - mg * 0.4, W + 2 * mg, H + mg * 0.8, r); else for (const l of lignes) if (l.w) x.roundRect(dec(l) - mg, l.cy - pas / 2 - corps * 0.03, l.w + 2 * mg, pas + corps * 0.06, r);
    x.fill('nonzero'); x.restore();
  }
  if (mvt?.b?.[0] === 'surligneur') { const u = borner(mvt.b[1], 0, 1) * lignes.length; x.fillStyle = c.surligne ?? '#ffc247'; lignes.forEach((l, k) => { const p = borner(u - k, 0, 1); if (p && l.w) { x.beginPath(); x.roundRect(dec(l) - corps * 0.12, l.cy - corps * 0.44, (l.w + corps * 0.24) * p, corps * 0.94, corps * 0.08); x.fill(); } }); }
  if (mode === 'fond') { const l = G.filter((g) => g.nm === actif); if (l.length) { const a = l[0].cx - l[0].w / 2, b = l.at(-1).cx + l.at(-1).w / 2; x.fillStyle = c.surligne; x.beginPath(); x.roundRect(a - corps * 0.16, l[0].cy - corps * 0.52, b - a + corps * 0.32, corps * 1.04, corps * 0.18); x.fill(); } }
  const chaque = (fn) => { for (const g of G) { const e = g.e; if (e.a <= 0.003) continue; x.save(); x.globalAlpha = Math.min(1, e.a); x.translate(g.cx + e.dx * corps, g.cy + e.dy * corps); if (g.rot || e.rot) x.rotate(g.rot + (e.rot * Math.PI) / 180); if (e.s !== 1 || e.ex !== 1 || e.ey !== 1) x.scale(e.s * e.ex, e.s * e.ey); fn(e.txt ?? g.s, g, e); x.restore(); } };
  const remplissage = (g, e) => {
    if (e.couleur) return e.couleur; const d = c.degrade; if (!d?.couleurs?.length) return c.couleur;
    const a = (d.angle * Math.PI) / 180, l = lignes[g.ligne], hl = c.courbure ? g.w / 2 : l.w / 2, L = Math.abs(Math.cos(a)) * hl + Math.abs(Math.sin(a)) * corps * 0.42, ox = c.courbure ? 0 : l.cx - g.cx, gr = x.createLinearGradient(ox - Math.cos(a) * L, -Math.sin(a) * L, ox + Math.cos(a) * L, Math.sin(a) * L);
    d.couleurs.forEach((v, k) => gr.addColorStop(k / Math.max(1, d.couleurs.length - 1), v)); return gr;
  };
  const e1 = corps * (c.epaisseur ?? 0) * 1.6, e2 = c.epaisseur2 ? e1 + corps * c.epaisseur2 * 1.6 : 0, vide = /^#.{6}00$/.test(c.couleur) && !c.degrade, gros = e2 || e1;
  const silhouette = (teinte) => chaque((s, g) => { x.fillStyle = x.strokeStyle = teinte; if (gros) { x.lineWidth = gros; x.strokeText(s, -g.w / 2, base); } if (!vide) x.fillText(s, -g.w / 2, base); });
  if (relief) { // épaisseur : la silhouette répétée, de l'arrière vers l'avant
    const n = Math.min(26, Math.max(4, Math.ceil(relief * 90))), a = ((c.reliefAngle ?? 60) * Math.PI) / 180;
    for (let k = n; k > 0; k--) { x.save(); x.translate((Math.cos(a) * relief * corps * k) / n, (Math.sin(a) * relief * corps * k) / n); silhouette(c.reliefCouleur ?? '#7a1f1f'); x.restore(); }
  }
  if (ombre) {
    const a = ((c.ombreAngle ?? 90) * Math.PI) / 180, op = c.ombreOp ?? 0.75, t = c.ombreCouleur ?? '#000000';
    x.shadowColor = `${t.slice(0, 7)}${Math.round(op * 255).toString(16).padStart(2, '0')}`; x.shadowBlur = corps * 0.22 * ombre * q; x.shadowOffsetX = Math.cos(a) * dist * corps * q; x.shadowOffsetY = Math.sin(a) * dist * corps * q;
    silhouette(gros ? (e2 ? c.contour2 : c.contour) : c.couleur); x.shadowColor = 'transparent'; x.shadowBlur = x.shadowOffsetX = x.shadowOffsetY = 0;
  }
  if (lueur) { x.shadowColor = c.lueurCouleur ?? '#ff3fb4'; for (const [r, n] of [[0.75, 1], [0.4, 2], [0.16, 1]]) for (let k = 0; k < n; k++) { x.shadowBlur = corps * r * lueur * q; silhouette(gros ? c.contour : c.couleur); } x.shadowColor = 'transparent'; x.shadowBlur = 0; }
  if (e2) chaque((s, g) => { x.strokeStyle = c.contour2; x.lineWidth = e2; x.strokeText(s, -g.w / 2, base); });
  if (e1) chaque((s, g) => { x.strokeStyle = c.contour; x.lineWidth = e1; x.strokeText(s, -g.w / 2, base); });
  if (!vide) chaque((s, g, e) => { x.fillStyle = remplissage(g, e); x.fillText(s, -g.w / 2, base); });
  else if (gros && !c.boite && !c.bulle) { x.globalCompositeOperation = 'destination-out'; chaque((s, g) => { x.fillStyle = '#000'; x.fillText(s, -g.w / 2, base); }); x.globalCompositeOperation = 'source-over'; } // lettres creuses
  if (c.souligne || c.barre) chaque((s, g, e) => { x.fillStyle = remplissage(g, e); const ep = Math.max(1, corps * 0.07); if (c.souligne) x.fillRect(-g.w / 2, base + corps * 0.12, g.w + g.suite + 0.5, ep); if (c.barre) x.fillRect(-g.w / 2, -ep / 2, g.w + g.suite + 0.5, ep); });
  return toile;
}

// ---------- Modèles tout prêts ----------
// Chaque modèle ajoute un ou plusieurs textes : [texte, style, x, y, taille, arrivée, décalage].
const m = (cat, nom, ...calques) => ({ cat, nom, calques });
export const MODELES = [
  m('Titres', 'Grand titre', ['GRAND TITRE', { police: 'Anton', majuscules: true, ombre: 0.6 }, 0, 0, 0.2, 'leve']),
  m('Titres', 'Cinéma', ['le film', { police: 'Cinzel', espacement: 0.35, majuscules: true, ombre: 0.4 }, 0, -0.02, 0.1, 'ecarte'], ['un montage signé toi', { police: 'Cormorant Garamond', italique: true, ombre: 0.3 }, 0, 0.09, 0.05, 'fondu', 0.5]),
  m('Titres', 'Impact', ['BOOM', { police: 'Luckiest Guy', degrade: dg(90, '#fff48a', '#ff9d00'), contour: '#4a1200', epaisseur: 0.1, relief: 0.12, reliefCouleur: '#a11d00', ombre: 0 }, 0, 0, 0.26, 'impact']),
  m('Titres', 'Mariage', ['Camille & Louis', { police: 'Great Vibes', ombre: 0.4 }, 0, -0.03, 0.16, 'flou'], ['le plus beau des jours', { police: 'Cormorant Garamond', espacement: 0.12, majuscules: true, ombre: 0.3 }, 0, 0.14, 0.042, 'fondu', 0.6]),
  m('Titres', 'Néon', ['Ce soir', { police: 'Pacifico', couleur: '#fff0fa', contour: '#ff3fb4', epaisseur: 0.03, lueur: 1, lueurCouleur: '#ff2fa8', ombre: 0 }, 0, 0, 0.18, 'neon']),
  m('Titres', 'Rétro 80', ['TURBO', { police: 'Monoton', degrade: dg(90, '#38e8ff', '#ffffff', '#ff3fb4'), lueur: 0.6, lueurCouleur: '#ff3fb4', ombre: 0 }, 0, -0.05, 0.2, 'glisse'], ['années 80', { police: 'Mr Dafoe', couleur: '#fff27a', ombre: 0.9 }, 0.12, 0.12, 0.11, 'volet', 0.4]),
  m('Titres', 'Pixel', ['PRESS START', { police: 'Press Start', couleur: '#7dffb2', contour: '#0b2c1c', epaisseur: 0.2, ombre: 0 }, 0, 0, 0.075, 'machine']),
  m('Titres', 'Horreur', ['Ne te retourne pas', { police: 'Creepster', couleur: '#ff2b2b', ombre: 1.4, ombreDist: 0.04 }, 0, 0, 0.15, 'neon']),
  m('Titres', 'Voyage', ['DESTINATION', { police: 'Bebas Neue', espacement: 0.3, ombre: 0.4 }, 0, -0.12, 0.06, 'fondu'], ['Lisbonne', { police: 'Yellowtail', couleur: '#ffd98a', ombre: 0.6 }, 0, 0.02, 0.2, 'volet', 0.3]),
  m('Bas d’écran', 'Nom et rôle', ['Ton nom', { police: 'Montserrat', bulle: { forme: 'barre' }, ombre: 0, aligne: 'left' }, -0.16, 0.27, 0.06, 'volet'], ['ce que tu fais', { police: 'Inter', couleur: '#111111', boite: '#ffb26b', boiteRond: 0, ombre: 0, aligne: 'left' }, -0.17, 0.37, 0.036, 'volet', 0.25]),
  m('Bas d’écran', 'Info en direct', ['EN DIRECT', { police: 'Oswald', boite: '#e3202e', boiteRond: 0.05, ombre: 0 }, -0.235, 0.3, 0.045, 'volet'], ['Le titre de l’info du jour', { police: 'Oswald', couleur: '#111111', boite: '#ffffff', boiteRond: 0, ombre: 0 }, 0, 0.385, 0.055, 'volet', 0.2]),
  m('Bas d’écran', 'Lieu', ['📍 Paris, France', { police: 'Poppins', couleur: '#ffffff', bulle: { forme: 'pilule', couleur: '#000000' }, ombre: 0 }, 0, 0.36, 0.05, 'elastique']),
  m('Bas d’écran', 'Citation', ['Fais-le avec le cœur, ou pas du tout.', { police: 'Playfair', italique: true, bulle: { forme: 'guillemets' }, ombre: 0.5 }, 0, 0.2, 0.065, 'motparmot']),
  m('Réseaux', 'Abonne-toi', ['Abonne-toi', { police: 'Poppins', couleur: '#ffffff', bulle: { forme: 'pilule', couleur: '#e3202e' }, ombre: 0 }, 0, 0.28, 0.065, 'elastique', 0, 'battement']),
  m('Réseaux', 'Like et partage', ['❤️ Like   💬 Commente   🔁 Partage', { police: 'Nunito', bulle: { forme: 'carte' }, couleur: '#111111', ombre: 0 }, 0, 0.32, 0.045, 'haut']),
  m('Réseaux', 'Réponse', ['Réponse à ton commentaire', { police: 'Inter', couleur: '#8a8a8a', bulle: { forme: 'ronde' }, ombre: 0 }, 0, -0.3, 0.05, 'rebond']),
  m('Réseaux', 'Attends la fin', ['attends la fin…', { police: 'Montserrat', couleur: '#111111', boite: '#ffffff', ombre: 0 }, 0, -0.3, 0.06, 'fondu']),
  m('Réseaux', 'Partie 1', ['PARTIE 1', { police: 'Archivo Black', bulle: { forme: 'biais' }, ombre: 0 }, 0, -0.34, 0.07, 'fouette']),
  m('Réseaux', 'Question', ['Tu savais ça ?', { police: 'Fredoka', bulle: { forme: 'bd' }, couleur: '#111111', ombre: 0 }, 0, -0.24, 0.075, 'rebond']),
  m('Réseaux', 'Lien en bio', ['Lien en bio 👇', { police: 'Outfit', degrade: dg(0, '#ffb26b', '#ff5fa2', '#8e6bff'), ombre: 0.5 }, 0, 0.3, 0.075, 'bond', 0, 'flotte']),
  m('Infos', 'Étape', ['1', { police: 'Archivo Black', couleur: '#111111', bulle: { forme: 'pilule' }, ombre: 0 }, -0.3, -0.32, 0.08, 'rebond'], ['Première étape', { police: 'Poppins', ombre: 0.6 }, 0.08, -0.32, 0.06, 'glisse', 0.2]),
  m('Infos', 'Prix', ['9,99 €', { police: 'Paytone One', bulle: { forme: 'etiquette' }, couleur: '#111111', ombre: 0 }, 0.22, -0.2, 0.085, 'pendule']),
  m('Infos', 'Avant', ['AVANT', { police: 'Oswald', boite: '#000000', boiteOp: 0.7, ombre: 0 }, -0.3, -0.38, 0.055, 'fondu']), m('Infos', 'Après', ['APRÈS', { police: 'Oswald', couleur: '#111111', boite: '#ffb26b', ombre: 0 }, 0.3, -0.38, 0.055, 'fondu']),
  m('Infos', 'Astuce', ['Astuce', { police: 'Caveat', bulle: { forme: 'postit' }, couleur: '#2b2410', ombre: 0 }, -0.2, -0.26, 0.1, 'pendule']),
  m('Infos', 'Recette', ['200 g de farine', { police: 'Patrick Hand', bulle: { forme: 'papier' }, couleur: '#1c1712', ombre: 0 }, 0, 0.25, 0.07, 'lignes']),
  m('Infos', 'Chapitre', ['chapitre un', { police: 'Special Elite', espacement: 0.1, ombre: 0.5 }, 0, 0, 0.08, 'machine']),
];
/** Styles de sous-titres automatiques. */
export const STYLES_SOUSTITRES = {
  contour: { nom: 'Classique', s: { ...STYLES_TEXTE.contour.s, surligne: '#ffc247' } }, jaune: { nom: 'Impact', s: { ...STYLES_TEXTE.jaune.s, surligne: '#ffffff' } }, tiktok: { nom: 'Étiquette', s: { ...STYLES_TEXTE.tiktok.s, surligne: '#e0483a' } }, simple: { nom: 'Simple', s: { surligne: '#ffc247' } },
  pop: { nom: 'Pop', s: { police: 'Montserrat', majuscules: true, epaisseur: 0.12, ombre: 0.5, modeMots: 'pop', surligne: '#3dff7c' } }, fond: { nom: 'Mot encadré', s: { police: 'Poppins', epaisseur: 0, ombre: 0.7, modeMots: 'fond', surligne: '#e3202e' } }, un: { nom: 'Un mot à la fois', s: { police: 'Archivo Black', majuscules: true, epaisseur: 0.1, ombre: 0.6, modeMots: 'un' } },
  karaoke: { nom: 'Karaoké', s: { police: 'Nunito', epaisseur: 0.1, ombre: 0.4, modeMots: 'dit', surligne: '#4fd2ff' } }, apparait: { nom: 'Au fil des mots', s: { police: 'Outfit', ombre: 0.8, modeMots: 'apparait' } }, bd: { nom: 'BD', s: { police: 'Bangers', couleur: '#ffffff', contour: '#111111', epaisseur: 0.13, espacement: 0.03, modeMots: 'pop', surligne: '#ffd21f', ombre: 0 } }, cinema: { nom: 'Cinéma', s: { police: 'Lora', italique: true, ombre: 0.9, modeMots: 'aucun' } }, neon: { nom: 'Néon', s: { police: 'Quicksand', couleur: '#ffffff', lueur: 0.7, lueurCouleur: '#8b5bff', ombre: 0, surligne: '#c6a8ff' } },
};
export { chargerPolice };
