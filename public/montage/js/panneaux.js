// Outils et panneaux de réglage.
import * as P from './projet.js';
import { h, icone, bouton, curseur, interrupteur, choix, couleur, message, progression, choisirFichiers } from './ui.js';
import { COULEURS } from './frise.js';
import { EFFETS, FILTRES, TRANSITIONS } from './shaders.js';
import { POLICES, STYLES_TEXTE, TEXTE_BASE } from './texte.js';
import { medias, importer } from './medias.js';
import { VOIX, BRUITAGES, bruitage, trouverRythme, lirePassage, melanger, wav } from './son.js';
import { chargerDetourage } from './detourage.js';
import { inverser } from './export.js';
import { Moteur } from './moteur.js';

// ---------- Barre d'outils ----------
export function outils(app) {
  const c = app.clip, o = (id, nom, ic, fait, plus) => ({ id, nom, ic, fait, ...plus });
  if (!c) return [
    o('ajouter', 'Vidéo ou photo', 'plus', () => app.importer('principale'), { c: COULEURS.video }),
    o('pardessus', 'Par-dessus', 'calque', () => app.importer('calque'), { c: COULEURS.calque, titre: 'Ajoute une vidéo ou une image par-dessus la vidéo principale' }),
    o('texte', 'Texte', 'texte', null, { c: COULEURS.texte }),
    o('soustitres', 'Sous-titres', 'soustitres', null, { c: COULEURS.texte }),
    o('audio', 'Son', 'musique', null, { c: COULEURS.son }),
    o('autocollants', 'Autocollants', 'autocollant', null, { c: COULEURS.autocollant }),
    o('effets', 'Effets', 'effets', null, { c: COULEURS.effet }),
    o('filtres', 'Filtres', 'filtres', null, { c: COULEURS.effet }),
    o('reglages', 'Couleurs', 'reglages', () => { app.ajouterCalque('effet', { nom: 'Couleurs' }, Math.max(1, P.dureeProjet(app.p) - app.t)); app.panneau('reglagesclip'); }, { c: COULEURS.effet }),
    o('format', 'Format', 'format', null),
  ];
  const g = c.genre, piste = P.pisteDe(app.p, c.id), m = medias.get(c.media), video = g === 'video', visuel = video || g === 'image', texte = g === 'texte', son = m?.son && (video || g === 'son'), k = { c: COULEURS[visuel && piste === 'calques' ? 'calque' : g] };
  const l = [
    o('diviser', 'Couper', 'diviser', () => { const d = P.diviser(app.p, c.id, app.t); if (!d) return message('Place la tête de lecture au milieu du clip pour le couper.'); app.change(); app.selectionner(d.id); }, k),
    o('supprimer', 'Supprimer', 'supprimer', () => { app.p[piste] = app.p[piste].filter((x) => x !== c); app.sel = null; app.fermerPanneau(); app.change(); }, k),
    texte && o('ecrire', 'Modifier', 'modifier', null, k), texte && o('style', 'Style', 'style', null, k),
    (video || g === 'son') && o('vitesse', 'Vitesse', 'vitesse', null, k),
    son && o('volume', 'Volume', 'volume', null, k), son && o('voix', 'Voix', 'micro', null, k),
    g !== 'son' && g !== 'effet' && o('position', 'Position', 'position', null, k),
    g !== 'son' && g !== 'effet' && o('animations', 'Animation', 'animations', null, k),
    piste === 'principale' && o('transition', 'Transition', 'transition', null, { ...k, non: c === app.p.principale.at(-1), titre: c === app.p.principale.at(-1) ? 'Il faut un clip après celui-ci' : undefined }),
    (visuel || g === 'effet') && o('filtreclip', 'Filtre', 'filtres', null, k), (visuel || g === 'effet') && o('reglagesclip', 'Couleurs', 'reglages', null, k), (visuel || g === 'effet') && o('effetsclip', 'Effets', 'effets', null, k),
    visuel && o('detourer', 'Détourer', 'detourer', null, k), visuel && o('fondvert', 'Fond vert', 'fondvert', null, k), visuel && o('masque', 'Masque', 'masque', null, k), visuel && o('recadrer', 'Recadrer', 'recadrer', null, k),
    o('dupliquer', 'Dupliquer', 'dupliquer', () => { const d = structuredClone(c); d.id = P.nouvelId(); if (piste === 'principale') app.p.principale.splice(app.p.principale.indexOf(c) + 1, 0, d); else { d.debut = P.finClip(c); app.p[piste].push(d); } app.change(); app.selectionner(d.id); }, k),
    son && o('silences', 'Couper les blancs', 'silence', () => couperSilences(app, c), { ...k, non: !!c.courbe, titre: 'Enlève automatiquement les passages sans parole' }),
    video && o('inverser', 'À l’envers', 'inverser', () => mettreAEnvers(app, c, m), { ...k, titre: 'Lit le clip à l’envers (jusqu’en 1080p)' }),
    video && piste === 'principale' && o('figer', 'Figer l’image', 'figer', () => figer(app, c, m), k),
    video && m?.son && o('extraire', 'Séparer le son', 'ondes', () => { const s = P.nouveauClip('son', { media: c.media, de: c.de, a: c.a, debut: c.debut, vitesse: c.vitesse, courbe: c.courbe && structuredClone(c.courbe), volume: c.volume }); c.volume = 0; app.p.sons.push(s); app.change(); app.selectionner(s.id); }, k),
    g === 'son' && o('rythme', 'Trouver le rythme', 'rythme', async () => { const pr = progression('Recherche du rythme', { annulable: false }); pr.avance(null); try { c.rythme = await trouverRythme(m, c.de, c.a); } finally { pr.fermer(); } app.change(); message(c.rythme.length ? `${c.rythme.length} temps marqués. Les autres clips s’y accrochent quand tu les déplaces.` : 'Aucun rythme net dans ce son.'); }, k),
    visuel && o('remplacer', 'Remplacer', 'remplacer', async () => { const [f] = await choisirFichiers('video/*,image/*'); if (!f) return; try { const n = await importer(f); if (n.genre === 'son') return message('Choisis une vidéo ou une photo.'); const d = c.a - c.de; app.oublierVideo(c.id); Object.assign(c, { media: n.id, genre: n.genre, de: 0, a: n.genre === 'image' ? P.dureeClip(c) : Math.min(n.duree, d) }); if (n.genre === 'image') Object.assign(c, { vitesse: 1, courbe: null }); app.change(); app.selectionner(c.id); } catch (e) { message(e.message, { erreur: true }); } }, k),
    visuel && o('changerpiste', piste === 'principale' ? 'Mettre par-dessus' : 'Vers la piste principale', 'calque', () => { app.p[piste] = app.p[piste].filter((x) => x !== c); if (piste === 'principale') { c.transition = null; app.p.calques.push(c); } else { const i = app.p.principale.findIndex((x) => x.debut + P.dureeClip(x) / 2 > c.debut); app.p.principale.splice(i < 0 ? app.p.principale.length : i, 0, c); Object.assign(c, { x: 0, y: 0, echelle: 1 }); } app.change(); app.selectionner(c.id); }, k),
    piste === 'calques' && g !== 'effet' && o('devant', 'Devant', 'devant', () => { app.p.calques = [...app.p.calques.filter((x) => x !== c), c]; app.change(); }, k),
    piste === 'calques' && g !== 'effet' && o('derriere', 'Derrière', 'derriere', () => { app.p.calques = [c, ...app.p.calques.filter((x) => x !== c)]; app.change(); }, k),
  ];
  return l.filter(Boolean);
}

// ---------- Actions longues ----------
async function mettreAEnvers(app, c, m) {
  const pr = progression('Mise à l’envers', { annulable: false });
  try { const f = await inverser(m, c.de, c.a, (v) => pr.avance(v)), n = await importer(f); app.oublierVideo(c.id); Object.assign(c, { media: n.id, de: 0, a: n.duree, courbe: c.courbe && c.courbe.map(([s, v]) => [1 - s, v]).reverse() }); app.change(); app.selectionner(c.id); message('Clip mis à l’envers.'); }
  catch (e) { console.error(e); message(e.message, { erreur: true }); } finally { pr.fermer(); }
}
async function figer(app, c, m) {
  const local = app.t - c.debut, s = P.tempsSource(c, local), v = document.createElement('video'); Object.assign(v, { muted: true, playsInline: true, preload: 'auto', src: m.url });
  await new Promise((ok) => { v.onseeked = ok; v.onloadedmetadata = () => { v.currentTime = Math.max(0.001, s); }; setTimeout(ok, 5000); });
  const t = h('canvas', { width: m.largeur, height: m.hauteur }); t.getContext('2d').drawImage(v, 0, 0, m.largeur, m.hauteur);
  const n = await importer(new File([await new Promise((ok) => t.toBlob(ok, 'image/png'))], 'Image figée.png', { type: 'image/png' })), d = P.diviser(app.p, c.id, app.t);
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

// ---------- Vignettes d'exemple ----------
let mini, miniToile;
/** Rend une petite image avec un traitement donné, pour voir l'effet avant de choisir. */
function exemple(image, clip, transition) {
  if (!mini) { miniToile = document.createElement('canvas'); mini = new Moteur(miniToile); }
  mini.taille(image.width, image.height); mini.source = mini.envoyer(mini.source, image);
  const img = { tex: mini.source, l: image.width, h: image.height }, p = P.nouveauProjet();
  p.principale = [P.nouveauClip('image', { a: 1, ...clip })];
  if (transition) { p.principale[0].transition = { nom: transition, duree: 0.8 }; p.principale.push(P.nouveauClip('image', { a: 1, filtre: { nom: 'nuit', force: 1 }, miroirH: true })); }
  P.enchainer(p); mini.rendre(p, transition ? 0.94 : 0.3, () => img);
  const c = h('canvas', { width: image.width, height: image.height }); c.getContext('2d').drawImage(miniToile, 0, 0); return c;
}
function grille(options, choisi, change, dessin) {
  const d = h('div.grille');
  for (const [v, nom] of options) d.append(h('button', { type: 'button', 'aria-pressed': String(v === choisi), onclick: (e) => { for (const b of d.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); change(v); } }, dessin?.(v) ?? h('span.rien', {}, icone('fermer')), h('span', {}, nom)));
  return d;
}

const regleur = (app) => ({ vif: () => app.rendreBientot(), fin: () => app.change() });
const secondes = (v) => `${v.toFixed(1).replace('.', ',')} s`;

function reglagesCouleur(app, c) {
  const { vif, fin } = regleur(app), l = [['exposition', 'Luminosité'], ['contraste', 'Contraste'], ['saturation', 'Saturation'], ['temperature', 'Chaleur'], ['teinte', 'Teinte'], ['lumieres', 'Zones claires'], ['ombres', 'Zones sombres'], ['nettete', 'Netteté', 0], ['peau', 'Lissage de la peau', 0], ['delave', 'Délavé', 0], ['vignette', 'Bords sombres', 0], ['grain', 'Grain', 0], ['flou', 'Flou', 0]];
  return [...l.filter(([k]) => !(c.genre === 'effet' && k === 'peau')).map(([k, nom, min = -1]) => curseur(nom, { min, max: 1, valeur: c.reglages[k] ?? 0, defaut: 0, change: (v) => { c.reglages[k] = v; vif(); }, fin })),
    bouton('Remettre à zéro', () => { c.reglages = { ...P.REGLAGES_NEUTRES }; fin(); app.panneau(app.ouvert); }, { classe: 'discret' })];
}
function choixFiltre(app, valeur, change) { const im = app.capture(120); return grille([[null, 'Aucun'], ...Object.entries(FILTRES).map(([k, f]) => [k, f.nom])], valeur, change, (v) => v && exemple(im, { filtre: { nom: v, force: 1 } })); }
const vignetteEffet = (im) => (v) => v && exemple(im, { effets: [{ nom: v, force: 0.8 }] });

function positions(app, c) {
  const { vif, fin } = regleur(app), e = P.etatA(c, app.local), mettre = (k) => (v) => { P.regler(c, { [k]: v }, app.local); vif(); };
  return [
    curseur('Taille', { min: 0.05, max: 4, valeur: e.echelle, defaut: 1, lire: (v) => `${Math.round(v * 100)} %`, change: mettre('echelle'), fin }),
    curseur('Rotation', { min: -180, max: 180, pas: 1, valeur: ((e.rot + 540) % 360) - 180, defaut: 0, lire: (v) => `${Math.round(v)}°`, change: mettre('rot'), fin }),
    curseur('Gauche, droite', { min: -1, max: 1, valeur: e.x, defaut: 0, change: mettre('x'), fin }), curseur('Haut, bas', { min: -1, max: 1, valeur: e.y, defaut: 0, change: mettre('y'), fin }),
    curseur('Opacité', { min: 0, max: 1, valeur: e.opacite, defaut: 1, lire: (v) => `${Math.round(v * 100)} %`, change: mettre('opacite'), fin }),
    h('div.actions', {}, bouton('Remplir', () => { const m = medias.get(c.media); if (!m) return; const [l, H] = app.dimensionsApercu(), r = c.recadrage, a = m.largeur * (1 - r.g - r.d), b = m.hauteur * (1 - r.h - r.b); P.regler(c, { x: 0, y: 0, echelle: Math.max(l / a, H / b) / Math.min(l / a, H / b) }, app.local); fin(); app.panneau('position'); }), bouton('Centrer', () => { P.regler(c, { x: 0, y: 0, rot: 0 }, app.local); fin(); app.panneau('position'); }), bouton('Quart de tour', () => { P.regler(c, { rot: P.etatA(c, app.local).rot + 90 }, app.local); fin(); app.panneau('position'); }, { ic: 'tourner' })),
    interrupteur('Miroir horizontal', c.miroirH, (v) => { c.miroirH = v; fin(); }), interrupteur('Miroir vertical', c.miroirV, (v) => { c.miroirV = v; fin(); }),
    h('h3', {}, 'Fusion avec l’image en dessous'), choix([['normal', 'Normale'], ['ecran', 'Écran'], ['produit', 'Produit'], ['incrustation', 'Incrustation'], ['ajout', 'Ajout'], ['douce', 'Douce'], ['clair', 'Plus clair'], ['sombre', 'Plus sombre'], ['difference', 'Différence']], c.melange, (v) => { c.melange = v; fin(); }),
    h('h3', {}, 'Images clés'), h('p.aide', {}, c.cles.length ? 'Ce clip est en mouvement : chaque réglage ci-dessus s’enregistre à l’endroit de la tête de lecture.' : 'Pour créer un mouvement : appuie sur le losange à côté de Lire, avance, puis change la position ou la taille.'),
    c.cles.length > 0 && bouton('Effacer le mouvement', () => { Object.assign(c, P.etatA(c, app.local)); c.cles = []; fin(); app.panneau('position'); }, { classe: 'discret' }),
  ];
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

const AUTOCOLLANTS = '😂 😭 😱 🤯 😎 🥶 🤡 💀 👀 🔥 ❤️ 💯 ✨ 🎉 👑 💸 🎮 🕹️ 🏆 🎯 💥 ⚡ 🚀 🌟 👍 👎 👏 🙏 💪 🤝 👉 👇 ✅ ❌ ❓ ❗ ➡️ ⬇️ 🔴 🎵 🔔 📢 📸 🎬 🍿 🐐 🐸 🌈'.split(' ');

// ---------- Panneaux ----------
export const PANNEAUX = {
  texte: { titre: 'Ajouter un texte', aide: 'Choisis un style. Tu pourras tout changer ensuite.', corps: (app) => h('div.styles', {}, Object.entries(STYLES_TEXTE).map(([, { nom, s }]) => h('button', { type: 'button', style: styleCss(s), onclick: () => app.ajouterTexte(s) }, nom))) },
  soustitres: {
    titre: 'Sous-titres automatiques', aide: 'L’appli écoute ta vidéo et écrit ce qui est dit, mot par mot. La première fois, elle télécharge un outil d’écoute.',
    corps: (app) => {
      const o = { langue: 'french', precis: false, style: 'contour' };
      return [h('h3', {}, 'Langue parlée'), choix([['french', 'Français'], ['english', 'Anglais'], ['spanish', 'Espagnol'], ['arabic', 'Arabe'], ['german', 'Allemand'], ['italian', 'Italien'], ['portuguese', 'Portugais']], o.langue, (v) => { o.langue = v; }),
        h('h3', {}, 'Précision'), choix([[false, 'Rapide', 'environ 80 Mo'], [true, 'Précise', 'environ 250 Mo']], o.precis, (v) => { o.precis = v; }),
        h('h3', {}, 'Style'), choix(['contour', 'tiktok', 'jaune', 'simple'].map((k) => [k, STYLES_TEXTE[k].nom]), o.style, (v) => { o.style = v; }),
        bouton('Créer les sous-titres', () => sousTitrer(app, o), { ic: 'soustitres', classe: 'plein' }),
        app.p.calques.some((c) => c.auto) && bouton('Retirer les sous-titres automatiques', () => { app.p.calques = app.p.calques.filter((c) => !c.auto); app.change(); app.panneau('soustitres'); }, { classe: 'discret' })];
    },
  },
  audio: {
    titre: 'Ajouter un son', corps: (app) => [
      bouton('Importer une musique', () => app.importer('son'), { ic: 'musique', classe: 'plein' }), boutonMicro(app),
      h('h3', {}, 'Bruitages'), h('div.choix', {}, Object.entries(BRUITAGES).map(([k, nom]) => h('button', { type: 'button', onclick: async () => app.ajouter([await importer(await bruitage(k), { nom })], 'son') }, h('span', {}, nom)))),
      h('p.aide', {}, 'Ces bruitages sont fabriqués par l’appli : utilise-les librement, même dans une vidéo monétisée.')],
  },
  autocollants: { titre: 'Autocollants', aide: 'Appuie pour ajouter. Pour une image à toi, utilise « Par-dessus ».', corps: (app) => h('div.emojis', {}, AUTOCOLLANTS.map((e) => h('button', { type: 'button', 'aria-label': e, onclick: () => { app.ajouterCalque('autocollant', { ...TEXTE_BASE, texte: e, taille: 0.28, ombre: 0 }); } }, e))) },
  effets: { titre: 'Effets', aide: 'L’effet s’ajoute sur la frise et couvre toute l’image pendant sa durée.', corps: (app) => { const im = app.capture(120); return grille(EFFETS, null, (v) => { app.ajouterCalque('effet', { nom: EFFETS.find((e) => e[0] === v)[1], effets: [{ nom: v, force: 0.7 }] }); app.panneau('effetsclip'); }, vignetteEffet(im)); } },
  filtres: { titre: 'Filtres', aide: 'Le filtre s’ajoute sur la frise, sur toute la durée.', corps: (app) => choixFiltre(app, undefined, (v) => { if (!v) return; app.ajouterCalque('effet', { nom: FILTRES[v].nom, debut: 0, filtre: { nom: v, force: 0.8 } }, Math.max(1, P.dureeProjet(app.p))); app.panneau('filtreclip'); }) },
  format: {
    titre: 'Format de la vidéo', corps: (app) => { const p = app.p; return [
      h('div.formats', {}, Object.entries(P.FORMATS).map(([k, nom]) => { const [l, H] = k === 'original' ? [3, 3] : k.split(':').map(Number), q = 34 / Math.max(l, H); return h('button', { type: 'button', 'aria-pressed': String(p.format === k), onclick: () => { p.format = k; app.change(); app.panneau('format'); } }, h(`i${k === 'original' ? '.origine' : ''}`, { style: `width:${l * q}px;height:${H * q}px` }), h('strong', {}, k === 'original' ? 'Origine' : k), h('small', {}, nom)); })),
      h('h3', {}, 'Bords vides'), choix([['couleur', 'Couleur'], ['flou', 'Vidéo floutée']], p.fond.type, (v) => { p.fond.type = v; app.change(); app.panneau('format'); }),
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
  volume: { titre: 'Volume', corps: (app) => { const c = app.clip, fin = () => app.change(), d = P.dureeClip(c); return [
    curseur('Volume', { min: 0, max: 3, valeur: c.volume, defaut: 1, lire: (v) => `${Math.round(v * 100)} %`, change: (v) => { c.volume = v; }, fin }),
    curseur('Apparition', { min: 0, max: Math.min(5, d), pas: 0.1, valeur: c.fonduE, defaut: 0, lire: secondes, change: (v) => { c.fonduE = v; }, fin }), curseur('Disparition', { min: 0, max: Math.min(5, d), pas: 0.1, valeur: c.fonduS, defaut: 0, lire: secondes, change: (v) => { c.fonduS = v; }, fin })]; } },
  voix: { titre: 'Voix', corps: (app) => { const c = app.clip; return [
    interrupteur('Réduire le bruit de fond', c.debruiter, (v) => { c.debruiter = v; app.change(); }, 'Souffle, ventilateur, grésillement.'), interrupteur('Rendre la voix plus claire', c.clarifier, (v) => { c.clarifier = v; app.change(); }, 'Voix plus présente et volume plus régulier.'),
    h('h3', {}, 'Changer la voix'), choix(Object.entries(VOIX), c.voix, (v) => { c.voix = v; app.change(); })]; } },
  position: { titre: 'Position', aide: 'Tu peux aussi déplacer et agrandir directement dans l’image.', corps: (app) => positions(app, app.clip) },
  recadrer: { titre: 'Recadrer', corps: (app) => { const c = app.clip, r = c.recadrage, { vif, fin } = regleur(app); return [...[['g', 'Gauche', 'd'], ['d', 'Droite', 'g'], ['h', 'Haut', 'b'], ['b', 'Bas', 'h']].map(([k, nom, o]) => curseur(nom, { min: 0, max: 0.9, valeur: r[k], defaut: 0, lire: (v) => `${Math.round(v * 100)} %`, change: (v) => { r[k] = Math.min(v, 0.95 - r[o]); vif(); }, fin })), bouton('Annuler le recadrage', () => { c.recadrage = { g: 0, d: 0, h: 0, b: 0 }; fin(); app.panneau('recadrer'); }, { classe: 'discret' })]; } },
  animations: {
    titre: 'Animation', corps: (app) => { const c = app.clip, tous = c.genre === 'texte' ? P.ANIMATIONS_TEXTE : P.ANIMATIONS, d = P.dureeClip(c);
      const bloc = (k, nom, liste, duree) => [h('h3', {}, nom), choix([[null, 'Aucune'], ...Object.entries(liste)], c[k]?.nom ?? null, (v) => { c[k] = v && { nom: v, duree: c[k]?.duree ?? Math.min(duree, d / 2) }; app.change(); app.panneau('animations'); if (v && k !== 'animB') app.aller(c.debut + (k === 'animE' ? c[k].duree * 0.5 : d - c[k].duree * 0.5)); }),
        c[k] && curseur('Durée', { min: 0.1, max: Math.max(0.2, k === 'animB' ? 4 : Math.min(3, d)), pas: 0.05, valeur: c[k].duree, lire: secondes, change: (v) => { c[k].duree = v; app.rendreBientot(); }, fin: () => app.change() })];
      return [bloc('animE', 'À l’arrivée', tous, 0.5), bloc('animS', 'Au départ', tous, 0.5), bloc('animB', 'Pendant tout le clip', P.BOUCLES, 1)]; },
  },
  transition: {
    titre: 'Transition', aide: 'Passage de ce clip au suivant.', corps: (app) => { const c = app.clip, im = app.capture(120), i = app.p.principale.indexOf(c), fin = () => { app.change(); app.panneau('transition'); };
      return [c.transition && [curseur('Durée', { min: 0.1, max: 3, pas: 0.05, valeur: c.transition.duree, lire: secondes, change: (v) => { c.transition.duree = v; }, fin }), bouton('Mettre partout', () => { app.p.principale.forEach((x, k) => { if (k < app.p.principale.length - 1) x.transition = { ...c.transition }; }); app.change(); message('Transition ajoutée entre tous les clips.'); })],
        i < app.p.principale.length - 1 && grille([[null, 'Aucune'], ...TRANSITIONS], c.transition?.nom ?? null, (v) => { c.transition = v && { nom: v, duree: c.transition?.duree ?? 0.6 }; fin(); app.aller(P.finClip(c)); }, (v) => v && exemple(im, {}, v))]; },
  },
  masque: {
    titre: 'Masque', aide: 'Ne montre qu’une partie du clip.', corps: (app) => { const c = app.clip, { vif, fin } = regleur(app), m = c.masque, s = (nom, k, min, max, lire) => curseur(nom, { min, max, valeur: m[k], lire, change: (v) => { m[k] = v; vif(); }, fin });
      return [choix([[null, 'Aucun'], ['cercle', 'Cercle'], ['rectangle', 'Rectangle'], ['lineaire', 'Moitié'], ['bande', 'Bande'], ['coeur', 'Cœur'], ['etoile', 'Étoile']], m?.forme ?? null, (v) => { c.masque = v && { x: 0, y: 0, l: 0.35, h: 0.35, rot: 0, douceur: 0.02, inverse: false, ...m, forme: v }; fin(); app.panneau('masque'); }),
        m && [m.forme !== 'lineaire' && m.forme !== 'bande' && s('Largeur', 'l', 0.02, 1), m.forme !== 'lineaire' && s('Hauteur', 'h', 0.02, 1), s('Gauche, droite', 'x', -0.5, 0.5), s('Haut, bas', 'y', -0.5, 0.5), curseur('Rotation', { min: -180, max: 180, pas: 1, valeur: m.rot, defaut: 0, lire: (v) => `${v}°`, change: (v) => { m.rot = v; vif(); }, fin }), s('Bords doux', 'douceur', 0, 1), interrupteur('Inverser', m.inverse, (v) => { m.inverse = v; fin(); })]]; },
  },
  fondvert: {
    titre: 'Fond vert', aide: 'Rend une couleur transparente pour voir ce qu’il y a derrière.', corps: (app) => { const c = app.clip, f = c.fondVert, { vif, fin } = regleur(app);
      return [interrupteur('Enlever une couleur', !!f, (v) => { c.fondVert = v ? { couleur: '#00d03a', tolerance: 0.4, douceur: 0.25 } : null; fin(); app.panneau('fondvert'); }),
        f && [couleur('Couleur à enlever', f.couleur, (v) => { f.couleur = v; vif(); }, fin), bouton('Prendre la couleur dans l’image', () => { message('Touche la couleur à enlever dans l’image.'); const e = document.querySelector('#ecran'), z = document.querySelector('#apercu'); z.addEventListener('pointerdown', (ev) => { ev.stopImmediatePropagation(); ev.preventDefault(); c.fondVert = null; const im = app.capture(640), r = e.getBoundingClientRect(), [a, b, d] = im.getContext('2d').getImageData(P.borner(((ev.clientX - r.left) / r.width) * im.width, 0, im.width - 1), P.borner(((ev.clientY - r.top) / r.height) * im.height, 0, im.height - 1), 1, 1).data; f.couleur = `#${[a, b, d].map((x) => x.toString(16).padStart(2, '0')).join('')}`; c.fondVert = f; fin(); app.panneau('fondvert'); }, { capture: true, once: true }); }, { ic: 'fondvert' }),
          curseur('Force', { min: 0.05, max: 1, valeur: f.tolerance, defaut: 0.4, change: (v) => { f.tolerance = v; vif(); }, fin }), curseur('Bords doux', { min: 0, max: 1, valeur: f.douceur, defaut: 0.25, change: (v) => { f.douceur = v; vif(); }, fin })]]; },
  },
  detourer: {
    titre: 'Détourer', aide: 'Garde la personne et enlève tout le reste, sans fond vert.', corps: (app) => { const c = app.clip; return [
      interrupteur('Garder seulement la personne', c.detourage, async (v) => { if (v) { const pr = progression('Préparation du détourage', { annulable: false }); pr.avance(null); try { await chargerDetourage(); c.detourage = true; } catch (e) { console.error(e); message('Le détourage n’a pas pu se charger. Vérifie ta connexion et réessaie.', { erreur: true }); } pr.fermer(); } else c.detourage = false; app.change(); app.panneau('detourer'); }),
      h('p.aide', {}, 'Pour changer de décor : mets cette vidéo « par-dessus » une autre, ou choisis une couleur de bords dans Format.')]; },
  },
  filtreclip: { titre: 'Filtre', corps: (app) => { const c = app.clip, { vif, fin } = regleur(app), avant = c.filtre; c.filtre = null; const l = choixFiltre(app, avant?.nom ?? null, (v) => { c.filtre = v && { nom: v, force: c.filtre?.force ?? 0.8 }; fin(); app.panneau('filtreclip'); }); c.filtre = avant; app.rendreBientot(); return [avant && curseur('Force', { min: 0, max: 1, valeur: avant.force, defaut: 0.8, change: (v) => { avant.force = v; vif(); }, fin }), l]; } },
  reglagesclip: { titre: 'Couleurs', corps: (app) => reglagesCouleur(app, app.clip) },
  effetsclip: { titre: 'Effets', aide: 'Jusqu’à 4 effets en même temps.', corps: (app) => { const c = app.clip, { vif, fin } = regleur(app), av = c.effets; c.effets = []; const im = app.capture(120); c.effets = av; app.rendreBientot();
    return [c.effets.map((e) => h('div.ligne', {}, curseur(EFFETS.find((x) => x[0] === e.nom)?.[1] ?? e.nom, { min: 0.05, max: 1, valeur: e.force, defaut: 0.7, change: (v) => { e.force = v; vif(); }, fin }), h('button.rond', { type: 'button', 'aria-label': 'Retirer cet effet', onclick: () => { c.effets = c.effets.filter((x) => x !== e); fin(); app.panneau('effetsclip'); } }, icone('supprimer')))),
      grille(EFFETS.filter(([k]) => !c.effets.some((e) => e.nom === k)), null, (v) => { if (c.effets.length > 3) return message('Retire d’abord un effet.'); c.effets.push({ nom: v, force: 0.7 }); fin(); app.panneau('effetsclip'); }, vignetteEffet(im))]; } },
  ecrire: { titre: 'Modifier le texte', corps: (app) => { const c = app.clip, z = h('textarea', { rows: 3, 'aria-label': 'Texte', oninput: () => { c.texte = z.value || ' '; if (c.mots) { const m = c.texte.trim().split(/\s+/); if (m.length === c.mots.length) c.mots.forEach((x, i) => { x.m = m[i]; }); else { const d = P.dureeClip(c) / m.length; c.mots = m.map((x, i) => ({ m: x, t0: i * d, t1: (i + 1) * d })); } } app.rendreBientot(); }, onchange: () => app.change() }); z.value = c.texte; requestAnimationFrame(() => { z.focus({ preventScroll: true }); z.select(); });
    return [z, h('h3', {}, 'Style'), h('div.styles', {}, Object.values(STYLES_TEXTE).map(({ nom, s }) => h('button', { type: 'button', style: styleCss(s), onclick: () => { const { texte, taille, ombreCouleur, ...base } = TEXTE_BASE; appliquerStyle(app, c, { ...base, ombreCouleur: undefined, ...s }); app.panneau('ecrire'); } }, nom)))]; } },
  style: { titre: 'Style du texte', corps: (app) => { const c = app.clip, { vif, fin } = regleur(app), s = (nom, k, min, max, defaut, lire) => curseur(nom, { min, max, valeur: c[k], defaut, lire, change: (v) => { c[k] = v; vif(); }, fin: () => { fin(); groupe(app, c, { [k]: c[k] }); } }), mettre = (k) => (v) => { c[k] = v; vif(); }, tous = (k) => () => { groupe(app, c, { [k]: c[k] }); fin(); };
    return [c.auto && h('p.aide', {}, 'Ces changements s’appliquent à tous les sous-titres automatiques.'),
      h('div.styles.polices', {}, Object.entries(POLICES).map(([k, nom]) => h('button', { type: 'button', style: `font-family:"${k}"`, 'aria-pressed': String(c.police === k), onclick: () => { appliquerStyle(app, c, { police: k }); app.panneau('style'); } }, nom))),
      s('Taille', 'taille', 0.02, 0.5, 0.11), couleur('Couleur du texte', c.couleur, mettre('couleur'), tous('couleur')), c.mots && couleur('Couleur du mot prononcé', c.surligne, mettre('surligne'), tous('surligne')), s('Contour', 'epaisseur', 0, 0.4, 0), c.epaisseur > 0 && couleur('Couleur du contour', c.contour, mettre('contour'), tous('contour')), s('Ombre', 'ombre', 0, 2, 0.4),
      interrupteur('Fond derrière le texte', !!c.boite, (v) => { appliquerStyle(app, c, { boite: v ? '#1b1016' : null }); app.panneau('style'); }), c.boite && couleur('Couleur du fond', c.boite, mettre('boite'), tous('boite')), interrupteur('Tout en majuscules', c.majuscules, (v) => appliquerStyle(app, c, { majuscules: v })),
      h('h3', {}, 'Alignement'), choix([['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']], c.aligne, (v) => appliquerStyle(app, c, { aligne: v })), s('Espace entre les lettres', 'espacement', -0.05, 0.4, 0), s('Espace entre les lignes', 'interligne', 0.8, 2, 1.15)]; } },
};
const styleCss = (s) => { const c = { ...TEXTE_BASE, ...s }; return `font-family:"${c.police}";color:${c.couleur};${c.boite ? `background:${c.boite};` : ''}${c.epaisseur ? `-webkit-text-stroke:${Math.min(5, c.epaisseur * 26)}px ${c.contour};paint-order:stroke fill;` : ''}${c.ombreCouleur ? `text-shadow:0 0 12px ${c.ombreCouleur};` : ''}${c.majuscules ? 'text-transform:uppercase;' : ''}${c.police === 'Press Start' ? 'font-size:.7rem;' : ''}`; };
const groupe = (app, c, v) => { if (c.auto) { for (const x of app.p.calques) if (x.auto) Object.assign(x, v); app.change(); } };
function appliquerStyle(app, c, v) { Object.assign(c, v); groupe(app, c, v); app.change(); }

function boutonMicro(app) {
  let r;
  const b = bouton('Enregistrer ma voix', async () => {
    if (r) { r.stop(); return; }
    let flux; try { flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch { return message('Le micro est bloqué. Autorise-le dans les réglages de ton navigateur pour ce site.', { erreur: true }); }
    const bouts = [], debut = app.t; r = new MediaRecorder(flux); r.ondataavailable = (e) => bouts.push(e.data);
    r.onstop = async () => {
      flux.getTracks().forEach((t) => t.stop()); const type = r.mimeType; r = null; b.classList.remove('enregistre'); b.lastChild.textContent = 'Enregistrer ma voix';
      try { // Repasse en WAV : les enregistrements du navigateur n'indiquent pas toujours leur durée
        const x = new OfflineAudioContext(1, 1, 48000), s = await x.decodeAudioData(await new Blob(bouts, { type }).arrayBuffer()), m = await importer(new File([wav(s)], 'Ma voix.wav', { type: 'audio/wav' }), { nom: 'Ma voix' });
        app.p.sons.push(P.nouveauClip('son', { media: m.id, a: m.duree, debut, parole: true })); app.change(); message('Ta voix est ajoutée sur la frise.');
      } catch (e) { console.error(e); message('L’enregistrement n’a pas pu être lu. Réessaie.', { erreur: true }); }
    };
    r.start(500); b.classList.add('enregistre'); b.lastChild.textContent = 'Arrêter l’enregistrement';
  }, { ic: 'micro', classe: 'plein' });
  return b;
}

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
    for (const g of P.grouperMots(mots)) app.p.calques.push(P.nouveauClip('texte', { ...TEXTE_BASE, ...STYLES_TEXTE[o.style].s, taille: 0.085, auto: true, y: 0.28, debut: g.t0, a: g.t1 - g.t0, texte: g.mots.map((m) => m.m).join(' '), mots: g.mots.map((m) => ({ ...m, t0: m.t0 - g.t0, t1: m.t1 - g.t0 })), surligne: o.style === 'tiktok' ? '#e0483a' : o.style === 'jaune' ? '#ffffff' : '#ffc247' }));
    app.change(); app.fermerPanneau(); message('Sous-titres ajoutés. Touche-en un pour le corriger.');
  } catch (e) { if (e) { console.error(e); message(`Les sous-titres n’ont pas pu être créés. Vérifie ta connexion et réessaie. (${e.message})`, { erreur: true }); } } finally { pr.fermer(); }
}
