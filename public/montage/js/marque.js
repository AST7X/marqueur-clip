// « Ma marque » : pseudo, phrase et couleur gardés sur l'appareil, pour poser une intro et une fin en un geste sur chaque montage.
import * as P from './projet.js';
import { h, couleur, message } from './ui.js';
import { medias, importer } from './medias.js';
import { TEXTE_BASE } from './texte.js';
import { calqueSticker } from './stickers.js';
import { chargerPolice, chargerPolicesDe } from './polices.js';
import { bruitage, BRUITAGES } from './son.js';

const CLE = 'braise-marque', NEUVE = { pseudo: '', phrase: 'Suis-moi pour la suite', couleur: '#ff7a1a', intro: '', fin: '' };
export const marque = () => ({ ...NEUVE, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') });
const garder = (m) => localStorage.setItem(CLE, JSON.stringify(m));
const nomDe = (m) => m.pseudo.trim() || 'Ton pseudo', arobase = (m) => `@${nomDe(m).replace(/^@/, '').replace(/\s+/g, '')}`;
const melange = (a, b, k) => { const n = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)), A = n(a), B = n(b); return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('')}`; };
const clair = (c) => { const [r, v, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return 0.3 * r + 0.59 * v + 0.11 * b > 150; };
const hasard = () => { let g = 11; return () => (g = (g * 16807) % 2147483647) / 2147483647; };

// Les fonds, dessinés dans une image de l × H points
const FONDS = {
  rayons: (x, l, H, c) => { x.fillStyle = melange(c, '#000000', 0.62); x.fillRect(0, 0, l, H); const R = Math.hypot(l, H), n = 28; x.fillStyle = c; for (let i = 0; i < n; i++) { const a = (i / n) * 2 * Math.PI, b = a + Math.PI / n; x.beginPath(); x.moveTo(l / 2, H / 2); x.lineTo(l / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R); x.lineTo(l / 2 + Math.cos(b) * R, H / 2 + Math.sin(b) * R); x.fill(); } const g = x.createRadialGradient(l / 2, H / 2, 0, l / 2, H / 2, R * 0.55); g.addColorStop(0, '#00000000'); g.addColorStop(1, '#000000c0'); x.fillStyle = g; x.fillRect(0, 0, l, H); },
  braises: (x, l, H, c) => { x.fillStyle = '#050303'; x.fillRect(0, 0, l, H); const g = x.createRadialGradient(l / 2, H * 1.06, 0, l / 2, H * 1.06, H * 0.75); g.addColorStop(0, c); g.addColorStop(0.35, melange(c, '#000000', 0.55)); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(0, 0, l, H); const a = hasard(), u = Math.min(l, H); for (let i = 0; i < 90; i++) { const y = H * (1 - a() ** 1.6), r = u * (0.0015 + 0.005 * a()); x.globalAlpha = 0.25 + 0.7 * a(); x.fillStyle = melange(c, '#fff2d0', a()); x.beginPath(); x.ellipse(a() * l, y, r, r * (1 + 2 * a()), a(), 0, 7); x.fill(); } x.globalAlpha = 1; },
  grille: (x, l, H, c) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#07040f'); g.addColorStop(0.55, melange(c, '#07040f', 0.72)); g.addColorStop(0.56, '#05030a'); g.addColorStop(1, '#05030a'); x.fillStyle = g; x.fillRect(0, 0, l, H); x.strokeStyle = c; const y0 = H * 0.56, u = Math.min(l, H); x.lineWidth = u * 0.004; x.shadowColor = c; x.shadowBlur = u * 0.02; for (let i = -14; i <= 14; i++) { x.beginPath(); x.moveTo(l / 2 + i * u * 0.05, y0); x.lineTo(l / 2 + i * u * 0.42, H); x.stroke(); } for (let i = 0; i < 9; i++) { const y = y0 + (H - y0) * (i / 8) ** 2.1; x.beginPath(); x.moveTo(0, y); x.lineTo(l, y); x.stroke(); } x.shadowBlur = 0; },
  carton: (x, l, H, c) => { x.fillStyle = c; x.fillRect(0, 0, l, H); x.fillStyle = melange(c, clair(c) ? '#000000' : '#ffffff', 0.1); const n = 9, w = l / n; for (let i = 0; i < n + 9; i += 2) { x.beginPath(); x.moveTo(i * w, 0); x.lineTo((i + 1) * w, 0); x.lineTo((i + 1) * w - H * 0.35, H); x.lineTo(i * w - H * 0.35, H); x.fill(); } },
};
const gros = (police, taille, plus = {}) => ({ police, taille, ombre: 0, ...plus });
// t : [texte, style, y, début, animation, sortie]. s : [sticker, y, début, taille]. sons : [bruitage, début, volume]. sans fond : par-dessus la vidéo.
export const INTROS = {
  impact: { nom: 'Impact', fond: 'rayons', duree: 1.8, transition: ['blanc', 0.3], fx: [['secousse', 0.7, 0.12, 0.4], ['flash', 0.5, 0.1, 0.5]], sons: [['wooshgrave', 0, 0.6], ['impact', 0.12, 0.9]], t: (m) => [[nomDe(m), gros('Bowlby One', 0.2, { couleur: '#ffffff', contour: '#0b080c', epaisseur: 0.16 }), 0, 0.02, 'impact']] },
  braises: { nom: 'Braises', fond: 'braises', duree: 2.4, transition: ['noir', 0.5], fx: [['etincelles', 0.9, 0, 9]], sons: [['boum', 0.05, 0.8]], t: (m) => [[nomDe(m), gros('Cinzel', 0.15, { couleur: '#fff4e6', espacement: 0.06, majuscules: true, lueur: 0.5, lueurCouleur: m.couleur }), -0.01, 0.15, 'flou'], ['présente', gros('Cormorant Garamond', 0.055, { couleur: '#ffe3c2', italique: true }), 0.09, 0.8, 'fondu']] },
  neon: { nom: 'Néon', fond: 'grille', duree: 2, transition: ['rvb', 0.4], fx: [['rvb', 0.25, 0, 9]], sons: [['montee', 0, 0.35], ['glitch', 0.3, 0.5]], t: (m) => [[nomDe(m), gros('Righteous', 0.18, { couleur: '#ffffff', contour: m.couleur, epaisseur: 0.03, lueur: 1, lueurCouleur: m.couleur }), -0.1, 0.1, 'neon']] },
  carton: { nom: 'Carton', fond: 'carton', duree: 1.5, transition: ['volet', 0.4], fx: [], sons: [['wooshrapide', 0, 0.7], ['clic', 0.35, 0.8]], t: (m) => [[nomDe(m), gros('Archivo Black', 0.17, { couleur: clair(m.couleur) ? '#100c0c' : '#ffffff' }), 0, 0, 'leve']] },
  video: { nom: 'Sur ta vidéo', duree: 2.6, fx: [], sons: [['wooshrapide', 0, 0.5]], t: (m) => [[arobase(m), gros('Archivo Black', 0.062, { couleur: clair(m.couleur) ? '#100c0c' : '#ffffff', boite: m.couleur, boiteRond: 0.06 }), -0.36, 0.1, 'volet', 'fondu']] },
};
export const FINS = {
  suivre: { nom: 'Suis-moi', fond: 'braises', duree: 2.8, transition: ['flou', 0.4], fx: [], sons: [['woosh', 0, 0.5], ['pop', 0.45, 0.9]], s: (m) => [['suivre', 0, 0.3, 1.5, `${arobase(m)}\n${m.phrase}`]], t: () => [] },
  abonne: { nom: 'Abonne-toi', fond: 'rayons', duree: 3, transition: ['zoom', 0.35], fx: [], sons: [['wooshrapide', 0, 0.6], ['clic', 1.3, 1], ['ding', 1.35, 0.6]], s: () => [['abonne', 0.09, 0.3, 1.2, null]], t: (m) => [[nomDe(m), gros('Bowlby One', 0.15, { couleur: '#ffffff', contour: '#0b080c', epaisseur: 0.16 }), -0.09, 0.1, 'rebond']] },
  suite: { nom: 'La suite', fond: 'grille', duree: 2.6, transition: ['glitch', 0.35], fx: [], sons: [['suspense', 0, 0.5]], t: (m) => [['Partie 2 ?', gros('Righteous', 0.17, { couleur: '#ffffff', contour: m.couleur, epaisseur: 0.03, lueur: 1, lueurCouleur: m.couleur }), -0.12, 0.1, 'neon'], [arobase(m), gros('Righteous', 0.07, { couleur: '#ffffff' }), 0.02, 0.6, 'fondu']] },
  merci: { nom: 'Merci', fond: 'carton', duree: 2.2, transition: ['volet', 0.4], fx: [], sons: [['woosh', 0, 0.5]], t: (m) => { const c = clair(m.couleur) ? '#100c0c' : '#ffffff'; return [['Merci !', gros('Archivo Black', 0.19, { couleur: c }), -0.05, 0, 'leve'], [`${arobase(m)}\n${m.phrase}`, gros('Archivo Black', 0.055, { couleur: c }), 0.1, 0.35, 'fondu']]; } },
  video: { nom: 'Sur ta vidéo', duree: 2.6, fx: [], sons: [['pop', 0.1, 0.7]], s: (m) => [['suivre', 0.33, 0, 1, `${arobase(m)}\n${m.phrase}`]], t: () => [] },
};
const tailleDe = (texte, taille, [l, H]) => { const petit = Math.min(l, H), long = Math.max(...texte.split('\n').map((t) => t.length)); return Math.min(taille, (l / petit) * 1.25 / Math.max(5, long)); };

/** Enlève l'intro ou la fin posée par Braise, et remet le reste à sa place. quoi : 'intro' ou 'fin'. */
export function enleverMarque(p, quoi) {
  const c = p.principale.find((x) => x.marque === quoi), d = c && quoi === 'intro' ? P.dureeClip(c) : 0; p.principale = p.principale.filter((x) => x.marque !== quoi); for (const k of ['calques', 'sons']) { p[k] = p[k].filter((x) => x.marque !== quoi); if (d) for (const x of p[k]) if (x.debut >= d - 0.05) x.debut = Math.max(0, x.debut - d); }
  if (quoi === 'fin') { if (p.principale.length) p.principale.at(-1).transition = null; for (const x of p.sons) if (x.allonge) { [x.a, x.fonduS] = x.allonge; delete x.allonge; } } return P.enchainer(p);
}
/** Pose l'intro ou la fin `nom` sur le montage p. taille : [largeur, hauteur] de l'image. */
export async function poserMarque(p, quoi, nom, m, taille) {
  const M = (quoi === 'intro' ? INTROS : FINS)[nom]; if (!M || !p.principale.length) return null; const [l, H] = taille, R = l / H, sons = []; for (const [k, t, v] of M.sons) sons.push([await importer(await bruitage(k), { nom: BRUITAGES[k] }), t, v]);
  let fond = null; if (M.fond) { const c = h('canvas', { width: Math.round(R >= 1 ? 1920 : 1080), height: Math.round(R >= 1 ? 1920 / R : 1080 / R) }); FONDS[M.fond](c.getContext('2d'), c.width, c.height, m.couleur); fond = await importer(new File([await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92))], quoi === 'intro' ? 'Intro.jpg' : 'Fin.jpg', { type: 'image/jpeg' })); }
  enleverMarque(p, quoi); const plus = { marque: quoi }; let debut = 0, duree = M.duree;
  if (fond) {
    const c = P.nouveauClip('image', { media: fond.id, a: duree, animB: { nom: 'zoomlent', duree: 3 }, ...plus }), couverture = p.principale[0]?.marque === 'couverture' ? 1 : 0;
    if (quoi === 'intro') { debut = couverture ? P.dureeClip(p.principale[0]) : 0; for (const x of [...p.calques, ...p.sons]) if (x.debut >= debut - 0.01) x.debut += duree; p.principale.splice(couverture, 0, c); if (p.principale[couverture + 1]) c.transition = { nom: M.transition[0], duree: M.transition[1] }; }
    else { const avant = p.principale.at(-1); debut = P.finClip(avant); avant.transition = { nom: M.transition[0], duree: M.transition[1] }; p.principale.push(c); for (const x of p.sons) if (x.genre === 'son' && !x.kill && !x.marque && !x.parole && P.finClip(x) > debut - 0.2 && P.finClip(x) < debut + 0.2) { const f = medias.get(x.media); if (f && !x.courbe) { const a = Math.min(f.duree, x.a + duree * x.vitesse); x.allonge = [x.a, x.fonduS]; x.a = a; x.fonduS = Math.max(x.fonduS, 1); } } }
  } else { const total = P.finClip(p.principale.at(-1)); duree = Math.min(duree, total); if (quoi === 'fin') debut = total - duree; }
  for (const [texte, s, y, t, anim, sortie] of M.t(m)) p.calques.push(P.nouveauClip('texte', { ...TEXTE_BASE, ...s, texte, taille: tailleDe(texte, s.taille, taille), y, debut: debut + t, a: Math.max(0.3, duree - t), animE: { nom: anim, duree: 0.45 }, animS: sortie ? { nom: sortie, duree: 0.3 } : null, ...plus }));
  for (const [cle, y, t, k, texte] of M.s?.(m) ?? []) { const c = P.nouveauClip('autocollant', { ...TEXTE_BASE, ombre: 0, ...calqueSticker(cle, l, H), debut: debut + t, a: Math.max(0.3, duree - t), ...plus }); c.taille *= k; c.y = y; if (texte) c.texte = texte; p.calques.push(c); }
  for (const [fx, force, t, long] of M.fx) p.calques.push(P.nouveauClip('effet', { nom: M.nom, effets: [{ nom: fx, force }], debut: debut + t, a: Math.min(long, duree - t), ...plus }));
  for (const [f, t, v] of sons) { const reste = duree - t; if (reste > 0.1) p.sons.push(P.nouveauClip('son', { media: f.id, debut: debut + t, a: Math.min(f.duree, reste), volume: v, fonduS: f.duree > reste ? 0.2 : 0, ...plus })); }
  P.enchainer(p); await chargerPolicesDe(p); return { debut, duree };
}

/** Petite image d'une intro ou d'une fin, avec le vrai pseudo. */
function vignette(M, m) {
  const l = 150, H = 200, c = h('canvas', { width: l, height: H }), x = c.getContext('2d'), lignes = () => { const t = M.t(m); return t.length ? t : [[arobase(m), gros('Poppins', 0.1, { couleur: '#ffffff' }), M.fond ? 0 : 0.3], ['Suivre', gros('Poppins', 0.08, { couleur: '#ffffff', boite: '#fe2c55' }), M.fond ? 0.1 : 0.4]]; };
  const dessiner = () => { const textes = lignes(); if (M.fond) FONDS[M.fond](x, l, H, m.couleur); else { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#5f7f96'); g.addColorStop(0.55, '#8fa27a'); g.addColorStop(1, '#3d5136'); x.fillStyle = g; x.fillRect(0, 0, l, H); } x.textAlign = 'center'; x.textBaseline = 'middle'; for (const [texte, s, y] of textes) for (const [i, ligne] of texte.split('\n').entries()) { const k = tailleDe(texte, s.taille, [l, H]) * l * 1.05, mots = s.majuscules ? ligne.toLocaleUpperCase('fr') : ligne; x.font = `${s.italique ? 'italic ' : ''}${k}px "${s.police}"`; const Y = H / 2 + y * H + i * k * 1.15; if (s.boite) { const w = x.measureText(mots).width; x.fillStyle = s.boite; x.beginPath(); x.roundRect(l / 2 - w / 2 - 6, Y - k * 0.75, w + 12, k * 1.5, 4); x.fill(); } x.shadowColor = s.lueur ? s.lueurCouleur : '#0000'; x.shadowBlur = s.lueur ? 10 : 0; if (s.epaisseur > 0.05) { x.strokeStyle = s.contour; x.lineWidth = k * 0.2; x.lineJoin = 'round'; x.strokeText(mots, l / 2, Y); } x.fillStyle = s.couleur ?? '#fff'; x.fillText(mots, l / 2, Y); x.shadowBlur = 0; } };
  dessiner(); Promise.all(lignes().map(([, s]) => chargerPolice(s.police))).then(dessiner); c.redessiner = dessiner; return c;
}
let fil = Promise.resolve();
/** Un changement à la fois, dans l'ordre : toucher une intro juste après avoir écrit son pseudo doit marcher du premier coup. */
const tour = (f) => (fil = fil.catch(() => {}).then(f));
const poser = (app, quoi, nom) => tour(async () => {
  if (!app.p.principale.length) return void message('Ajoute d’abord une vidéo.'); const m = marque(), p = app.p;
  const meme = p.marque?.[quoi] === nom; if (meme) { enleverMarque(p, quoi); delete p.marque[quoi]; app.change(); app.panneau('marque'); return; } const r = await poserMarque(p, quoi, nom, m, app.dimensionsApercu()); if (app.p !== p) return; p.marque = { ...p.marque, [quoi]: nom }; garder({ ...m, [quoi]: nom }); app.change(); app.panneau('marque'); app.jouerDe(Math.max(0, r.debut - (quoi === 'fin' ? 0.5 : 0)), r.duree + 0.6);
});
/** Refait ce qui est posé quand le pseudo, la phrase ou la couleur change. */
const refaire = (app) => tour(async () => { const p = app.p, l = Object.entries(p.marque ?? {}); if (!l.length) return; for (const [quoi, nom] of l) await poserMarque(p, quoi, nom, marque(), app.dimensionsApercu()); if (app.p === p) app.change(); });
export const panneauMarque = {
  titre: 'Intro et fin', aide: 'Ton pseudo est gardé : la prochaine fois, un seul geste suffit.', corps: (app) => {
    const m = marque(), vues = [], regler = (k) => (v) => { m[k] = v; garder({ ...marque(), [k]: v }); for (const v of vues) v.redessiner(); }, fini = () => refaire(app), champ = (k, nom, max) => h('input', { type: 'text', value: m[k], maxlength: String(max), placeholder: nom, 'aria-label': nom, oninput: (e) => regler(k)(e.target.value), onchange: fini });
    const grille = (quoi, l) => h('div.marques-choix', { role: 'group' }, Object.entries(l).map(([k, M]) => h('button', { type: 'button', 'aria-pressed': String(app.p.marque?.[quoi] === k), onclick: () => poser(app, quoi, k) }, vues[vues.push(vignette(M, m)) - 1], h('span', {}, M.nom))));
    return [champ('pseudo', 'Ton pseudo', 24), champ('phrase', 'Ta phrase de fin', 48), couleur('Couleur', m.couleur, regler('couleur'), fini), h('h3', {}, 'Intro'), grille('intro', INTROS), h('h3', {}, 'Fin'), grille('fin', FINS), h('p.aide', {}, 'Touche encore une fois pour l’enlever.')];
  },
};
