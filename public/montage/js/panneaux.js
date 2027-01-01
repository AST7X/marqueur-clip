// Outils et panneaux de réglage.
import * as P from './projet.js';
import { h, icone, bouton, curseur, interrupteur, choix, couleur, message, progression, choisirFichiers } from './ui.js';
import { COULEURS } from './frise.js';
import { EFFETS, TRANSITIONS } from './shaders.js';
import { TEXTE_BASE, STYLES_SOUSTITRES } from './texte.js';
import { medias, importer, garder } from './medias.js';
import { reliefA } from './relief.js';
import { trouverRythme, lirePassage, melanger } from './son.js';
import { inverser } from './export.js';
import { cadrer } from './cadrage.js';
import { trouverPlans, Arret } from './analyse.js';
import { parFamille, grille, vignetteEffet, vignetteTransition, vignetteTexte } from './vignettes.js';
import { chargerPolicesDe } from './polices.js';
import * as T from './panneau-texte.js';
import * as C from './panneau-couleur.js';
import * as I from './panneau-image.js';
import { detourer, decouperfond, fondvert } from './panneau-fond.js';
import * as S from './panneau-son.js';
import { renduia, styletiktok } from './panneau-rendu.js';
import { recherche } from './panneau-recherche.js';
import { kills } from './panneau-kills.js';
import { facecam } from './panneau-facecam.js';
import { mesmodeles } from './panneau-modeles.js';
import { panneauMarque } from './marque.js';
import { voixoff } from './voix-off.js';
import { dialogueMiniature } from './miniature.js';

// ---------- Barre d'outils ----------
export function outils(app) {
  const c = app.clip, o = (id, nom, ic, fait, plus) => ({ id, nom, ic, fait, ...plus });
  if (app.mode === 'couper') return [
    o('finir', 'Terminé', 'ok', () => app.couper(false)),
    o('diviser', 'Couper ici', 'diviser', () => app.couperIci(), { fort: true, titre: 'Coupe à l’endroit de la ligne blanche' }),
    o('supprimer', 'Supprimer', 'supprimer', () => app.supprimerMorceau(), { titre: 'Enlève le morceau choisi' }),
    o('transition', 'Transition', 'transition', () => app.transitionIci(), { titre: 'Entre deux morceaux, à la coupe la plus proche' }),
    o('avant', 'Enlever avant', 'avant', () => app.rognerIci('avant'), { titre: 'Enlève le début du morceau, jusqu’à la ligne blanche' }),
    o('apres', 'Enlever après', 'apres', () => app.rognerIci('apres'), { titre: 'Enlève la fin du morceau, après la ligne blanche' }),
  ];
  if (!c) return [
    o('ajouter', 'Ajouter', 'plus', () => app.importer('principale')),
    o('couper', 'Couper', 'diviser', () => app.couper(true), { titre: 'Coupe la vidéo, enlève des parties, ajoute des transitions' }),
    o('renduia', 'Style DLSS 5', 'renduia', () => { const x = P.principaleA(app.p, app.t)?.a ?? app.p.principale[0]; if (!x) return message('Ajoute d’abord une vidéo.'); app.selectionner(x.id); app.panneau('renduia'); }, { titre: 'Refait la lumière et les détails, dans l’esprit du DLSS 5' }),
    o('kills', 'Kills', 'kills', null, { titre: 'Trouve tes kills et pose des effets dessus' }),
    o('facecam', 'Facecam', 'facecam', null, { titre: 'Ta caméra en haut, le jeu en bas' }),
    o('mesmodeles', 'Mes modèles', 'rouleau', null, { titre: 'Garde ton style et remets-le sur un autre montage' }),
    o('auto', 'Montage auto', 'baguette', () => app.montageAuto(), { titre: 'Refait un montage complet à partir de tes clips et d’une musique' }),
    o('miniature', 'Miniature', 'miniature', () => dialogueMiniature(app), { titre: 'Fabrique la couverture de ta vidéo' }),
    o('marque', 'Intro et fin', 'marque', null, { titre: 'Ton pseudo au début et à la fin, en un geste' }),
    o('recherche', 'Rechercher', 'chercher', null, { titre: 'Trouve un filtre, un effet, un son, un sticker… et retrouve tes favoris' }),
    o('pardessus', 'Par-dessus', 'calque', () => app.importer('calque'), { titre: 'Ajoute une vidéo ou une image par-dessus la vidéo principale' }),
    o('texte', 'Texte', 'texte'),
    o('soustitres', 'Sous-titres', 'soustitres'),
    o('audio', 'Son', 'musique'),
    o('voixoff', 'Voix off', 'voixoff', null, { titre: 'Écris ton texte, une voix le lit sur la vidéo' }),
    o('autocollants', 'Stickers', 'autocollant'),
    o('effets', 'Effets', 'effets'),
    o('filtres', 'Filtres', 'filtres'),
    o('reglages', 'Couleurs', 'reglages', () => app.couleurs()),
    o('styletiktok', 'Style TikTok', 'tiktok', null, { titre: 'Vertical, couleurs fortes et 4K 120' }),
    o('cacher', 'Cacher', 'visage', null, { titre: 'Floute un visage ou une plaque et le suit' }),
    o('format', 'Format', 'format', null),
    o('repere', 'Repère', app.repere() ? 'repereoui' : 'repere', () => app.basculerRepere(), { titre: 'Pose ou enlève un repère sur la frise (M). Les clips s’y accrochent.' }),
  ];
  const g = c.genre, piste = P.pisteDe(app.p, c.id), m = medias.get(c.media), video = g === 'video', visuel = video || g === 'image', texte = g === 'texte', forme = g === 'autocollant' && c.forme, son = m?.son && (video || g === 'son'), effet = g === 'effet', k = { c: COULEURS[visuel && piste === 'calques' ? 'calque' : g] }, dessine = !effet && g !== 'son';
  const l = [
    o('diviser', 'Couper', 'diviser', () => { const d = P.diviser(app.p, c.id, app.t); if (!d) return message('Place la tête de lecture au milieu du clip pour le couper.'); app.change(); app.selectionner(d.id); }, k),
    o('supprimer', 'Supprimer', 'supprimer', () => { app.p[piste] = app.p[piste].filter((x) => x !== c); app.sel = null; app.fermerPanneau(); app.change(); }, k),
    visuel && o('renduia', 'Style DLSS 5', 'renduia', null, { ...k, titre: 'Refait la lumière et les détails, dans l’esprit du DLSS 5' }),
    texte && o('ecrire', 'Modifier', 'modifier', null, k), (texte || c.dit) && o('voixoff', texte ? 'Faire lire' : 'Changer le texte', 'voixoff', null, { ...k, titre: 'Une voix lit ce texte' }), texte && o('polices', 'Police', 'police', null, k), texte && o('style', 'Style', 'style', null, k), texte && o('effetstexte', 'Effets', 'effetstexte', null, k), texte && o('bulles', 'Bulles', 'bulles', null, k), forme && o('forme', 'Forme', 'formes', null, k), c.sticker && o('sticker', 'Modifier', 'modifier', null, k),
    (video || g === 'son') && o('vitesse', 'Vitesse', 'vitesse', null, k),
    son && o('volume', 'Volume', 'volume', null, k), son && o('voix', 'Voix', 'micro', null, k), son && o('egaliseur', 'Égaliseur', 'egaliseur', null, k),
    dessine && o('animations', 'Animation', 'animations', null, k),
    piste === 'principale' && o('transition', 'Transition', 'transition', null, { ...k, non: c === app.p.principale.at(-1), titre: c === app.p.principale.at(-1) ? 'Il faut un clip après celui-ci' : undefined }),
    (visuel || effet) && o('effetsclip', 'Effets', 'effets', null, k), (visuel || effet) && o('filtreclip', 'Filtre', 'filtres', null, k), (visuel || effet) && o('reglagesclip', 'Couleurs', 'reglages', null, k),
    dessine && o('floumouv', 'Flou de mouv.', 'floumouv', null, { ...k, titre: 'Flou de mouvement' }), visuel && o('zooms', 'Zooms', 'zooms', null, k),
    dessine && o('position', 'Position', 'position', null, k), visuel && o('recadrer', 'Recadrer', 'recadrer', null, k), (visuel || effet) && o('masque', 'Masque', 'masque', null, k), visuel && o('disposition', 'Disposition', 'disposition', null, k), visuel && o('bords', 'Bords', 'bords', null, k),
    piste === 'calques' && o('suivre', 'Suivre', 'suivre', null, { ...k, titre: 'Suit un objet de la vidéo' }),
    visuel && o('detourer', 'Supprimer le fond', 'detourer', c.fondVert ? () => app.panneau('fondvert') : c.detourage && c.decoupe ? () => app.panneau('decouperfond') : null, { ...k, titre: 'Supprime l’arrière-plan : automatique, au pinceau ou par couleur' }),
    video && o('stabiliser', 'Stabiliser', 'stabiliser', null, k), video && o('suivrepersonne', 'Centrer', 'recadrageauto', null, { ...k, titre: 'Garde la personne au centre' }),
    o('avant', 'Enlever avant', 'avant', () => app.rognerIci('avant'), { ...k, titre: 'Enlève ce qui est avant la tête de lecture' }), o('apres', 'Enlever après', 'apres', () => app.rognerIci('apres'), { ...k, titre: 'Enlève ce qui est après la tête de lecture' }),
    video && o('plans', 'Couper aux plans', 'plans', () => couperAuxPlans(app, c, m), { ...k, non: !!c.courbe, titre: 'Coupe à chaque changement de plan' }),
    son && o('silences', 'Couper les blancs', 'silence', () => couperSilences(app, c), { ...k, non: !!c.courbe, titre: 'Enlève automatiquement les passages sans parole' }),
    o('dupliquer', 'Dupliquer', 'dupliquer', () => { const d = structuredClone(c); d.id = P.nouvelId(); if (piste === 'principale') app.p.principale.splice(app.p.principale.indexOf(c) + 1, 0, d); else { d.debut = P.finClip(c); app.p[piste].push(d); } app.change(); app.selectionner(d.id); }, k),
    !effet && g !== 'son' && o('copierstyle', 'Copier le style', 'copierstyle', () => copierStyle(app, c), k), app.styleCopie && !effet && g !== 'son' && o('collerstyle', 'Coller le style', 'collerstyle', () => collerStyle(app, c), k),
    video && o('inverser', 'À l’envers', 'inverser', () => mettreAEnvers(app, c, m), { ...k, titre: 'Lit le clip à l’envers (jusqu’en 1080p)' }),
    video && piste === 'principale' && o('figer', 'Geler', 'figer', () => figer(app, c, m), { ...k, titre: 'Effet de gel : l’image s’arrête deux secondes, puis la vidéo reprend' }),
    video && m?.son && o('extraire', 'Séparer le son', 'ondes', () => { const s = P.nouveauClip('son', { media: c.media, de: c.de, a: c.a, debut: c.debut, vitesse: c.vitesse, courbe: c.courbe && structuredClone(c.courbe), volume: c.volume, parole: true }); c.volume = 0; app.p.sons.push(s); app.change(); app.selectionner(s.id); }, k),
    g === 'son' && o('rythme', 'Trouver le rythme', 'rythme', async () => { const pr = progression('Recherche du rythme', { annulable: false }); pr.avance(null); try { c.rythme = await trouverRythme(m, c.de, c.a); } finally { pr.fermer(); } app.change(); message(c.rythme.length ? `${c.rythme.length} temps marqués. Les autres clips s’y accrochent quand tu les déplaces.` : 'Aucun rythme net dans ce son.'); }, k),
    visuel && o('remplacer', 'Remplacer', 'remplacer', () => remplacer(app, c), k),
    visuel && o('changerpiste', piste === 'principale' ? 'Mettre par-dessus' : 'Vers la piste principale', 'calque', () => { app.p[piste] = app.p[piste].filter((x) => x !== c); if (piste === 'principale') { c.transition = c.camera = null; app.p.calques.push(c); } else { const i = app.p.principale.findIndex((x) => x.debut + P.dureeClip(x) / 2 > c.debut); app.p.principale.splice(i < 0 ? app.p.principale.length : i, 0, c); Object.assign(c, { x: 0, y: 0, echelle: 1 }); } app.change(); app.selectionner(c.id); }, k),
    piste === 'calques' && !effet && o('devant', 'Devant', 'devant', () => { app.p.calques = [...app.p.calques.filter((x) => x !== c), c]; app.change(); }, k),
    piste === 'calques' && !effet && o('derriere', 'Derrière', 'derriere', () => { app.p.calques = [c, ...app.p.calques.filter((x) => x !== c)]; app.change(); }, k),
  ];
  return l.filter(Boolean);
}

// ---------- Copier un style ----------
const VISUEL = ['filtre', 'reglages', 'etalon', 'rendu', 'effets', 'flouMouv', 'melange', 'coins', 'bord', 'bordCouleur', 'animE', 'animS', 'animB'], PAS_STYLE = new Set(['id', 'genre', 'texte', 'mots', 'debut', 'de', 'a', 'cles', 'suivi', 'x', 'y', 'rot', 'echelle', 'media', 'forme', 'auto', 'transition', 'volumes']);
function copierStyle(app, c) {
  const t = c.genre === 'texte', s = {}; for (const [k, v] of Object.entries(c)) if (t ? !PAS_STYLE.has(k) : VISUEL.includes(k)) s[k] = v;
  app.styleCopie = { texte: t, s: structuredClone(s) }; app.majOutils(); message('Style copié. Choisis un autre clip, puis « Coller le style ».');
}
function collerStyle(app, c) {
  const { texte, s } = app.styleCopie, meme = texte === (c.genre === 'texte'), v = meme ? s : Object.fromEntries(['flouMouv', 'animE', 'animS', 'animB', 'melange'].map((k) => [k, s[k] ?? null])); if (!meme && !v.melange) v.melange = 'normal';
  for (const x of c.auto ? app.p.calques.filter((q) => q.auto) : [c]) { Object.assign(x, structuredClone(v)); const d = P.dureeClip(x); for (const k of ['animE', 'animS']) if (x[k]) x[k].duree = Math.min(x[k].duree, d / 2); }
  app.change(); message('Style collé.');
}

// ---------- Actions longues ----------
/** Une découpe au pinceau et des bandes noires repérées ne valent que pour le fichier où elles ont été mesurées. */
const autreFichier = (c) => ({ ...(c.decoupe && { decoupe: null, detourage: false }), ...(c.camera && { camera: null }), ...(c.recadrage.auto && { recadrage: { g: 0, d: 0, h: 0, b: 0 } }) });
async function mettreAEnvers(app, c, m) {
  const pr = progression('Mise à l’envers', { annulable: false });
  try { const f = await inverser(m, c.de, c.a, (v) => pr.avance(v)), n = await importer(f); app.oublierVideo(c.id); Object.assign(c, { ...(c.decoupe && { decoupe: null, detourage: false }), media: n.id, de: 0, a: n.duree, courbe: c.courbe && c.courbe.map(([s, v]) => [1 - s, v]).reverse(), stab: 0 }); app.change(); app.selectionner(c.id); message('Clip mis à l’envers.'); }
  catch (e) { console.error(e); message(e.message, { erreur: true }); } finally { pr.fermer(); }
}
async function figer(app, c, m) {
  const local = app.t - c.debut, s = P.tempsSource(c, local), v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: m.url }); document.querySelector('#lecteurs').append(v);
  await new Promise((ok) => { v.onseeked = ok; v.onloadedmetadata = () => { v.currentTime = Math.max(0.001, s); }; setTimeout(ok, 5000); });
  const t = h('canvas', { width: m.largeur, height: m.hauteur }); t.getContext('2d').drawImage(v, 0, 0, m.largeur, m.hauteur); v.remove();
  const n = await importer(new File([await new Promise((ok) => t.toBlob(ok, 'image/png'))], 'Image figée.png', { type: 'image/png' })), d = P.diviser(app.p, c.id, app.t), r = reliefA(m.id, s), z = r?.z, q = m.decoupes?.[c.decoupe];
  // L'image gelée garde le relief et la découpe de l'instant choisi : rien ne change à l'écran quand la vidéo s'arrête
  if (z) { const k = r.k; n.reliefs = [{ ...z, de: 0, a: Infinity, T: [0], D: [z.D[k]], I: [z.I[k]], E: [z.E[k]], bas: [z.bas[k]], haut: [z.haut[k]], coupes: [0], sol: null, id: `${n.id}-gel` }]; }
  if (q) { let k = 0; while (k + 1 < q.T.length && q.T[k + 1] <= s + 0.05) k++; n.decoupes = { [c.decoupe]: { de: 0, a: Infinity, T: [0], M: [q.M[k]], C: [null] } }; } if (z || q) garder(n);
  const { id, media, genre, de, a, vitesse, courbe, transition, cles, ...style } = structuredClone(c), x = P.nouveauClip('image', { ...style, media: n.id, a: 2, animE: null, animS: null });
  app.p.principale.splice(app.p.principale.indexOf(c) + (d || local > P.dureeClip(c) / 2 ? 1 : 0), 0, x); app.change(); app.selectionner(x.id);
}
async function couperSilences(app, c) {
  const m = medias.get(c.media), pr = progression('Recherche des blancs', { annulable: false }); pr.avance(null);
  try {
    const pas = 0.05, e = [];
    for (let t = c.de; t < c.a; t += 30) { const { voies: [d], cadence } = await lirePassage(m, t, Math.min(c.a, t + 30)), n = Math.round(cadence * pas); for (let i = 0; i + n <= d.length; i += n) { let s = 0; for (let k = 0; k < n; k += 2) s += d[i + k] ** 2; e.push(Math.sqrt((s * 2) / n)); } }
    const tri = [...e].sort((a, b) => a - b), bas = tri[Math.floor(tri.length * 0.1)] ?? 0, haut = tri[Math.floor(tri.length * 0.95)] ?? 0, seuil = Math.max(0.004, Math.min(bas * 3, bas + (haut - bas) * 0.12), haut * 0.05);
    const garde = []; let debut = null, calme = 0;
    e.forEach((v, i) => { const t = c.de + i * pas; if (v > seuil) { debut ??= Math.max(c.de, garde.at(-1)?.[1] ?? 0, t - 0.12); calme = 0; } else if (debut !== null && (calme += pas) > 0.45) { garde.push([debut, t - calme + 0.25]); debut = null; } });
    if (debut !== null) garde.push([debut, c.a]);
    const utile = garde.filter(([a, b]) => b - a > 0.15), gagne = c.a - c.de - utile.reduce((s, [a, b]) => s + b - a, 0);
    if (!utile.length || gagne < 0.2) return message(utile.length ? 'Aucun blanc à enlever dans ce clip.' : 'Ce clip est silencieux du début à la fin.');
    const piste = P.pisteDe(app.p, c.id), i = app.p[piste].indexOf(c); let t = c.debut;
    const morceaux = utile.map(([de, a], k) => { const x = { ...structuredClone(c), id: P.nouvelId(), de, a: Math.min(a, c.a), debut: t, transition: k === utile.length - 1 ? c.transition : null, cles: k ? [] : c.cles }; t += P.dureeClip(x); return x; });
    app.p[piste].splice(i, 1, ...morceaux); app.sel = null; app.change(); app.selectionner(null);
    message(`${(gagne / c.vitesse).toFixed(1).replace('.', ',')} s de blanc enlevées.`, { action: ['Annuler', () => app.voyager(-1)] });
  } finally { pr.fermer(); }
}

async function remplacer(app, c) {
  const f = await choisirFichiers('video/*,image/*'); if (!f.length) return; const [n] = await app.lireTout(f.slice(0, 1)); if (!n) return; if (n.genre === 'son') return message('Choisis une vidéo ou une photo.');
  const d = c.a - c.de; app.oublierVideo(c.id); Object.assign(c, { ...autreFichier(c), media: n.id, genre: n.genre, de: 0, a: n.genre === 'image' ? P.dureeClip(c) : Math.min(n.duree, d), stab: 0 }); if (n.genre === 'image') Object.assign(c, { vitesse: 1, courbe: null }); app.change(); app.selectionner(c.id);
}
async function couperAuxPlans(app, c, m) {
  const pr = progression('Recherche des changements de plan'); pr.avance(null);
  try {
    const l = await trouverPlans(m, c.de, c.a, (v) => pr.avance(v), pr.signal); if (!l.length) return message('Aucun changement de plan trouvé dans ce clip.');
    let id = c.id; const v = c.vitesse; for (const s of l) { const x = P.trouver(app.p, id), d = P.diviser(app.p, id, x.debut + (s - x.de) / v); if (d) id = d.id; }
    app.change(); app.selectionner(null); message(`${l.length} coupe${l.length > 1 ? 's' : ''} ajoutée${l.length > 1 ? 's' : ''}.`, { action: ['Annuler', () => app.voyager(-1)] });
  } catch (e) { if (!(e instanceof Arret)) { console.error(e); message('Cette vidéo n’a pas pu être analysée.', { erreur: true }); } } finally { pr.fermer(); }
}

function courbeVitesse(app, c) {
  // Courbe modifiable : on tire les points vers le haut pour accélérer, vers le bas pour ralentir
  const L = 300, H = 130, y = (v) => H / 2 - (Math.log2(v) / Math.log2(10)) * (H / 2 - 8), inv = (yy) => P.borner(10 ** ((H / 2 - yy) / (H / 2 - 8)), 0.1, 10), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${L} ${H}`); svg.setAttribute('class', 'courbe');
  const dessiner = () => { svg.innerHTML = `<path d="M0 ${H / 2}H${L}" class="axe"/><text x="4" y="12">rapide</text><text x="4" y="${H - 5}">lent</text><path class="trait" d="M${c.courbe.map(([s, v]) => `${s * L} ${y(v)}`).join('L')}"/>${c.courbe.map(([s, v], i) => `<circle cx="${P.borner(s * L, 7, L - 7)}" cy="${y(v)}" r="7" data-i="${i}"/>`).join('')}`; };
  svg.addEventListener('pointerdown', (e) => {
    const i = +(e.target.dataset?.i ?? -1); if (i < 0) return; svg.setPointerCapture(e.pointerId);
    const bouge = (f) => { const r = svg.getBoundingClientRect(); const pts = c.courbe, s = P.borner((f.clientX - r.left) / r.width, 0, 1); pts[i] = [i === 0 ? 0 : i === pts.length - 1 ? 1 : P.borner(s, pts[i - 1][0] + 0.03, pts[i + 1][0] - 0.03), inv(((f.clientY - r.top) / r.height) * H)]; dessiner(); };
    svg.onpointermove = bouge; svg.onpointerup = svg.onpointercancel = () => { svg.onpointermove = svg.onpointerup = svg.onpointercancel = null; app.change(); app.panneau('vitesse'); };
  });
  dessiner(); return svg;
}


const regleur = (app) => ({ vif: () => app.rendreBientot(), fin: () => app.change() });
const { secondes } = I, NOM_EFFET = new Map(EFFETS.map((e) => [e[0], e[1]]));

/** Panneaux qui s'ouvrent ensemble : leurs noms deviennent des onglets. */
export const GROUPES = [['ecrire', 'polices', 'style', 'effetstexte', 'bulles', 'animations'], ['reglagesclip', 'roues', 'courbes', 'hsl', 'isoler', 'lut'], ['volume', 'voix', 'egaliseur'], ['position', 'recadrer', 'masque', 'disposition', 'bords'], ['detourer', 'decouperfond', 'fondvert']];
export const ongletsDe = (app, id) => { const c = app.clip, g = GROUPES.find((l) => l.includes(id)); if (!g || !c || (id === 'animations' && c.genre !== 'texte')) return null; const permis = new Set(outils(app).map((o) => o.id)); return g.filter((x) => permis.has(x) || (['reglagesclip', 'detourer'].includes(g[0]) && permis.has(g[0]))); };
const reglagesOutil = { langue: 'french', precis: false, style: 'contour', mots: 4 };

// ---------- Panneaux ----------
export const PANNEAUX = { renduia, styletiktok, kills, facecam, mesmodeles, marque: panneauMarque, voixoff, recherche: recherche(outils),
  texte: T.texte, ecrire: T.ecrire, polices: T.polices, style: T.style, effetstexte: T.effetstexte, bulles: T.bulles, autocollants: T.autocollants, sticker: T.sticker, forme: T.forme,
  reglagesclip: C.reglagesclip, roues: C.roues, courbes: C.courbes, hsl: C.hsl, isoler: C.isoler, lut: C.lut, filtres: C.filtres, filtreclip: C.filtreclip,
  position: I.position, recadrer: I.recadrer, masque: I.masque, disposition: I.disposition, bords: I.bords, animations: I.animations, floumouv: I.floumouv, zooms: I.zooms, stabiliser: I.stabiliser, suivre: I.suivre, cacher: I.cacher, suivrepersonne: I.suivrepersonne, detourer, decouperfond, fondvert,
  audio: S.audio, volume: S.volume, voix: S.voix, egaliseur: S.egaliseur,
  soustitres: {
    titre: 'Sous-titres', corps: (app) => {
      const o = reglagesOutil, mien = app.p.styles?.auto; if (app.p.calques.some((c) => c.auto)) return T.listeSousTitres(app); if (mien ? !o.choisi : o.style === 'modele') o.style = mien ? 'modele' : 'contour';
      return [h('p.aide', {}, 'L’appli écoute ta vidéo et écrit ce qui est dit, mot par mot. La première fois, elle télécharge un outil d’écoute.'),
        h('h3', {}, 'Langue parlée'), choix([['french', 'Français'], ['english', 'Anglais'], ['spanish', 'Espagnol'], ['arabic', 'Arabe'], ['german', 'Allemand'], ['italian', 'Italien'], ['portuguese', 'Portugais']], o.langue, (v) => { o.langue = v; }, { classe: 'large' }),
        h('h3', {}, 'Précision'), choix([[false, 'Rapide', 'environ 80 Mo'], [true, 'Précise', 'environ 250 Mo']], o.precis, (v) => { o.precis = v; }),
        h('h3', {}, 'Mots par ligne'), choix([[1, '1'], [2, '2'], [3, '3'], [4, '4'], [6, '6'], [9, '9']], o.mots, (v) => { o.mots = v; }),
        h('h3', {}, 'Style'), grille([...(mien ? [['modele', 'Mon modèle']] : []), ...Object.entries(STYLES_SOUSTITRES).map(([k, x]) => [k, x.nom])], o.style, (v) => { o.style = v; o.choisi = true; if (v === 'un') o.mots = 1; }, (k) => { const s = k === 'modele' ? mien : STYLES_SOUSTITRES[k].s; return vignetteTexte([[s.modeMots === 'un' ? 'Mot' : 'Mot à mot', s]], { l: 200, h: 100, remplir: true }); }, 'larges'),
        bouton('Créer les sous-titres', () => sousTitrer(app, o), { ic: 'soustitres', classe: 'plein' }), bouton('Importer un fichier SRT', () => T.importerSrt(app), { ic: 'importer', classe: 'plein' })];
    },
  },
  effets: { titre: 'Effets', aide: 'L’effet s’ajoute sur la frise et couvre toute l’image pendant sa durée.', corps: (app) => parFamille('effets', EFFETS, undefined, (v) => app.poserEffet(v), vignetteEffet) },
  effetsclip: {
    titre: 'Effets', corps: (app) => {
      const c = app.clip, { vif, fin } = regleur(app), z = h('div.pile'), montrer = () => z.replaceChildren(...c.effets.map((e) => h('div.ligne', {}, curseur(NOM_EFFET.get(e.nom) ?? e.nom, { min: 0.05, max: 1, valeur: e.force, defaut: 0.7, change: (v) => { e.force = v; vif(); }, fin }), h('button.rond', { type: 'button', 'aria-label': 'Retirer cet effet', onclick: () => { c.effets = c.effets.filter((x) => x !== e); fin(); montrer(); } }, icone('supprimer'))))); montrer();
      return [z, h('p.aide', {}, 'Jusqu’à 4 effets en même temps.'), parFamille('effets', EFFETS, undefined, (v) => { if (c.effets.some((e) => e.nom === v)) return; if (c.effets.length > 3) return message('Retire d’abord un effet.'); c.effets.push({ nom: v, force: 0.7 }); if (c.genre === 'effet' && c.effets.length === 1) c.nom = NOM_EFFET.get(v); fin(); montrer(); app.jouerUnPeu(); }, vignetteEffet)];
    },
  },
  format: {
    titre: 'Format de la vidéo', corps: (app) => { const p = app.p, recadrer = async () => { await cadrer(p); app.change(); if (app.p === p) app.panneau('format'); }; requestAnimationFrame(() => document.querySelector('.formats [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })); return [
      h('div.formats', {}, Object.entries(P.FORMATS).map(([k, nom]) => { const [l, H] = k === 'original' ? [3, 3] : k.split(':').map(Number), q = 28 / Math.max(l, H); return h('button', { type: 'button', 'aria-pressed': String(p.format === k), onclick: () => { P.changerFormat(p, k); recadrer(); } }, h(`i${k === 'original' ? '.origine' : ''}`, { style: `width:${l * q}px;height:${H * q}px` }), h('strong', {}, k === 'original' ? 'Origine' : k), h('small', {}, nom)); })),
      h('h3', {}, 'Si la vidéo n’a pas cette forme'), h('div.cadrage', {}, choix([['remplir', 'Remplir', 'zoomée'], ['flou', 'Bords flous', 'vidéo entière'], ['couleur', 'Bords unis', 'vidéo entière']], p.fond.type, (v) => { Object.assign(p.fond, { type: v, choisi: true }); recadrer(); })),
      p.principale.some((c) => medias.get(c.media)?.bandes) && interrupteur('Couper les bandes noires', p.fond.bandes !== false, (v) => { p.fond.bandes = v; recadrer(); }, 'Ta vidéo a des bandes noires autour de l’image. Sans elles, l’image prend toute la place.'),
      p.fond.type === 'remplir' && h('p.aide', {}, 'Fais glisser la vidéo dans l’image pour choisir ce qu’on voit.'),
      p.fond.type === 'couleur' && couleur('Couleur des bords', p.fond.couleur, (v) => { p.fond.couleur = v; app.rendreBientot(); }, () => app.change())]; },
  },
  vitesse: {
    titre: 'Vitesse', corps: (app) => { const c = app.clip, fin = () => { app.change(); app.panneau('vitesse'); }, ln = Math.log2;
      return [choix([[false, 'Constante'], [true, 'Avec une courbe']], !!c.courbe, (v) => { c.courbe = v ? structuredClone(P.COURBES.montage.points) : null; fin(); }),
        c.courbe ? [courbeVitesse(app, c), h('p.aide', {}, 'Tire un point vers le haut pour accélérer, vers le bas pour ralentir.'), h('div.choix', {}, Object.values(P.COURBES).map((k) => h('button', { type: 'button', onclick: () => { c.courbe = structuredClone(k.points); fin(); } }, h('span', {}, k.nom))))]
          : [curseur('Vitesse', { min: ln(0.1), max: ln(10), pas: 0.01, valeur: ln(c.vitesse), defaut: 0, lire: (v) => `${(2 ** v).toFixed(2).replace('.', ',')}×`, change: (v) => { c.vitesse = Math.abs(v) < 0.04 ? 1 : 2 ** v; }, fin }), choix([0.25, 0.5, 1, 1.5, 2, 4].map((v) => [v, `${String(v).replace('.', ',')}×`]), c.vitesse, (v) => { c.vitesse = v; fin(); })],
        h('p', {}, `Durée du clip : ${secondes(P.dureeClip(c))}`), medias.get(c.media)?.son && interrupteur('Garder la voix naturelle', c.garderTon, (v) => { c.garderTon = v; app.change(); }, 'Sans ça, la voix devient aiguë ou grave.'),
        c.genre === 'video' && interrupteur('Ralenti fluide', c.fluide, (v) => { c.fluide = v; app.change(); }, 'Crée des images intermédiaires. Visible dans la vidéo exportée.')]; },
  },
  transition: {
    titre: 'Transition', aide: 'Passage de ce clip au suivant.', corps: (app) => {
      const c = app.clip, i = app.p.principale.indexOf(c), z = h('div.pile'), fin = () => { app.change(); };
      const montrer = () => z.replaceChildren(...(c.transition ? [curseur('Durée', { min: 0.1, max: 3, pas: 0.05, valeur: c.transition.duree, defaut: 0.6, lire: secondes, change: (v) => { c.transition.duree = v; }, fin }), h('div.actions', {}, bouton('Revoir', () => voir(), { ic: 'jouer' }), bouton('Mettre partout', () => { app.p.principale.forEach((x, k) => { if (k < app.p.principale.length - 1) x.transition = { ...c.transition }; }); app.change(); message('Transition ajoutée entre tous les clips.'); }))] : [])), voir = () => app.jouerDe(P.finClip(c) - (c.transition?.duree ?? 0.6) - 0.35, (c.transition?.duree ?? 0.6) + 0.8); montrer();
      return [z, i < app.p.principale.length - 1 && parFamille('transitions', TRANSITIONS, c.transition?.nom ?? null, (v) => { c.transition = v && { nom: v, duree: c.transition?.duree ?? 0.6 }; fin(); montrer(); if (v) voir(); }, vignetteTransition, { aucun: 'Aucune' })];
    },
  },
};

let ouvrier;
async function sousTitrer(app, o) {
  if (![...app.p.principale, ...app.p.calques, ...app.p.sons].some((c) => medias.get(c.media)?.son && c.volume)) return message('Ce montage n’a pas de son à écouter.');
  const pr = progression('Création des sous-titres'); pr.avance(null, 'Préparation du son');
  try {
    const parle = (c) => c.genre === 'video' || c.parole, garder = [...app.p.principale, ...app.p.calques, ...app.p.sons].some((c) => parle(c) && medias.get(c.media)?.son && c.volume) ? parle : () => true, total = P.dureeProjet(app.p), son = new Float32Array(Math.ceil(total * 16000));
    for (let t = 0; t < total; t += 20) { const b = await melanger(app.p, t, Math.min(total, t + 20), { cadence: 16000, garder }), a = b.getChannelData(0), d = b.getChannelData(1), i0 = Math.round(t * 16000); for (let i = 0; i < a.length && i0 + i < son.length; i++) son[i0 + i] = (a[i] + d[i]) / 2; }
    ouvrier ??= new Worker(new URL('./soustitres.js', import.meta.url), { type: 'module' });
    const mots = await new Promise((ok, non) => {
      pr.signal.addEventListener('abort', () => { ouvrier.terminate(); ouvrier = null; non(null); });
      ouvrier.onerror = (e) => { ouvrier = null; non(new Error(e.message || 'chargement impossible')); };
      ouvrier.onmessage = ({ data: d }) => { if (d.etape === 'telechargement') pr.avance(d.avance, `Téléchargement de l’outil d’écoute (une seule fois) : ${Math.round(d.avance * 100)} %`); else if (d.etape === 'ecoute') pr.avance(d.avance, `Écoute : ${Math.round(d.avance * 100)} %`); else if (d.etape === 'fini') ok(d.mots); else non(new Error(d.message)); };
      ouvrier.postMessage({ son, langue: o.langue, precis: o.precis }, [son.buffer]);
    });
    if (!mots.length) return message('Aucune parole trouvée. Vérifie la langue choisie.');
    app.p.calques = app.p.calques.filter((c) => !c.auto);
    for (const g of P.grouperMots(mots, o.mots, o.mots < 3 ? 1.6 : 1.2 + o.mots * 0.35)) app.p.calques.push(P.nouveauClip('texte', { ...TEXTE_BASE, modeMots: 'couleur', surligne: '#ffc247', taille: o.mots < 3 ? 0.13 : 0.085, y: 0.28, ...(o.style === 'modele' ? structuredClone(app.p.styles?.auto) : { ...STYLES_SOUSTITRES[o.style].s, taille: o.mots < 3 ? 0.13 : 0.085 }), auto: true, debut: g.t0, a: g.t1 - g.t0, texte: g.mots.map((m) => m.m).join(' '), mots: g.mots.map((m) => ({ ...m, t0: m.t0 - g.t0, t1: m.t1 - g.t0 })) }));
    app.change(); app.panneau('soustitres'); message('Sous-titres ajoutés. Tu peux les corriger ici.');
  } catch (e) { if (e) { console.error(e); message(`Les sous-titres n’ont pas pu être créés. Vérifie ta connexion et réessaie. (${e.message})`, { erreur: true }); } } finally { pr.fermer(); }
}
