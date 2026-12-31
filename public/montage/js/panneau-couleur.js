// Panneaux de couleur : réglages, filtres, roues, courbes, teintes, couleur isolée, LUT et instruments de mesure.
import * as P from './projet.js';
import { h, bouton, curseur, interrupteur, choix, couleur, bloc, message, choisirFichiers } from './ui.js';
import { FILTRES } from './shaders.js';
import { TEINTES, ROUES, ETALON_NEUTRE, couleurAuto, accord, lireCube, courbe } from './etalonnage.js';
import { medias, enregistrer } from './medias.js';
import { parFamille, vignetteFiltre } from './vignettes.js';

const COULEUR = ['reglages', 'filtre', 'etalon'];
const etalon = (c) => (c.etalon ??= ETALON_NEUTRE());
const pixels = (toile) => toile.getContext('2d').getImageData(0, 0, toile.width, toile.height).data;
const outilsDe = (app, id) => ({ vif: () => app.rendreBientot(), fin: () => app.change(), refaire: () => { app.change(); app.panneau(id); } });
/** Met les couleurs d'un clip sur tous les clips de la piste principale. */
function partout(app, c) {
  for (const x of app.p.principale) if (x !== c) for (const k of COULEUR) x[k] = structuredClone(c[k]);
  app.change(); message('Ces couleurs sont sur tous les clips.', { action: ['Annuler', () => app.voyager(-1)] });
}
/** Bouton à maintenir : montre l'image sans les couleurs (ou sans les réglages donnés). */
export function comparer(app, c, neutres = { reglages: { ...P.REGLAGES_NEUTRES }, filtre: null, etalon: null }) {
  const b = h('button', { type: 'button', class: 'comparer' }, h('span', {}, 'Maintenir pour voir l’avant')); let garde;
  const voir = (e) => { e.preventDefault(); if (garde) return; garde = {}; for (const k of Object.keys(neutres)) garde[k] = c[k]; Object.assign(c, neutres); app.rendreBientot(); addEventListener('pointerup', rendre); addEventListener('pointercancel', rendre); }, rendre = () => { removeEventListener('pointerup', rendre); removeEventListener('pointercancel', rendre); if (!garde) return; Object.assign(c, garde); garde = null; app.rendreBientot(); };
  b.addEventListener('pointerdown', voir); b.addEventListener('contextmenu', (e) => e.preventDefault()); return b;
}
const pied = (app, c) => h('div.actions', {}, comparer(app, c), app.p.principale.includes(c) && app.p.principale.length > 1 && bouton('Mettre partout', () => partout(app, c)));

// ---------- Réglages simples ----------
const BASES = [['exposition', 'Luminosité'], ['contraste', 'Contraste'], ['saturation', 'Saturation'], ['temperature', 'Chaleur'], ['teinte', 'Teinte'], ['lumieres', 'Zones claires'], ['ombres', 'Zones sombres'], ['nettete', 'Netteté', 0], ['bruit', 'Enlever le bruit', 0], ['peau', 'Lissage de la peau', 0], ['delave', 'Délavé', 0], ['vignette', 'Bords sombres', -1], ['grain', 'Grain', 0], ['flou', 'Flou', 0]];
export const reglagesclip = {
  titre: 'Couleurs', onglet: 'Réglages', corps: (app) => {
    const c = app.clip, { vif, fin, refaire } = outilsDe(app, 'reglagesclip'), i = app.p.principale.indexOf(c), modele = i > 0 ? app.p.principale[i - 1] : null;
    return [h('div.actions', {}, bouton('Automatique', () => { Object.assign(c.reglages, { ...P.REGLAGES_NEUTRES, nettete: c.reglages.nettete, bruit: c.reglages.bruit ?? 0 }, couleurAuto(pixels(app.captureSans(c, 200)))); refaire(); }, { ic: 'auto' }),
      modele && bouton('Accorder au clip d’avant', () => {
        const t = app.t, ici = pixels(app.captureSans(c, 160)); app.aller(P.finClip(modele) - 0.1);
        app.attendreImage().then(() => { etalon(c).accord = accord(ici, pixels(app.capture(160))); app.aller(t); refaire(); });
      }, { titre: 'Rapproche les couleurs de ce clip de celles du clip précédent' }),
      c.etalon?.accord && bouton('Annuler l’accord', () => { c.etalon.accord = null; refaire(); }, { classe: 'discret' })),
    mesures(app),
    BASES.filter(([k]) => !(c.genre === 'effet' && k === 'peau')).map(([k, nom, min = -1]) => curseur(nom, { min, max: 1, valeur: c.reglages[k] ?? 0, defaut: 0, change: (v) => { c.reglages[k] = v; vif(); }, fin })),
    pied(app, c), bouton('Remettre à zéro', () => { c.reglages = { ...P.REGLAGES_NEUTRES }; if (c.etalon) c.etalon.accord = null; refaire(); }, { classe: 'discret' })];
  },
};

// ---------- Filtres ----------
export const LISTE_FILTRES = Object.entries(FILTRES).map(([k, f]) => [k, f.nom, f.cat]);
export const poserFiltre = (app, v) => { app.ajouterCalque('effet', { nom: FILTRES[v].nom, debut: 0, filtre: { nom: v, force: 0.8 } }, Math.max(1, P.dureeProjet(app.p))); app.panneau('filtreclip'); };
export const filtres = { titre: 'Filtres', aide: 'Le filtre s’ajoute sur la frise, sur toute la durée.', corps: (app) => parFamille('filtres', LISTE_FILTRES, undefined, (v) => poserFiltre(app, v), vignetteFiltre) };
export const filtreclip = {
  titre: 'Filtre', corps: (app) => {
    const c = app.clip, { vif, fin } = outilsDe(app, 'filtreclip'), z = h('div'), montrer = () => z.replaceChildren(...(c.filtre ? [curseur('Force', { min: 0, max: 1, valeur: c.filtre.force, defaut: 0.8, change: (v) => { c.filtre.force = v; vif(); }, fin })] : [])); montrer();
    return [z, parFamille('filtres', LISTE_FILTRES, c.filtre?.nom ?? null, (v) => { c.filtre = v && { nom: v, force: c.filtre?.force ?? 0.8 }; if (c.genre === 'effet' && v) c.nom = FILTRES[v].nom; fin(); montrer(); }, vignetteFiltre, { aucun: 'Aucun' }), pied(app, c)];
  },
};

// ---------- Roues ----------
function roue(nom, v, change, fin) {
  const point = h('i'), disque = h('div.roue', { tabindex: '0', role: 'slider', 'aria-label': `${nom}, couleur`, 'aria-valuetext': 'neutre' }, point), placer = () => { point.style.left = `${50 + v[0] * 46}%`; point.style.top = `${50 + v[1] * 46}%`; disque.setAttribute('aria-valuetext', v[0] || v[1] ? `${Math.round(Math.hypot(v[0], v[1]) * 100)} %` : 'neutre'); };
  let dernier = 0;
  disque.addEventListener('pointerdown', (e) => {
    e.preventDefault(); disque.setPointerCapture(e.pointerId); if (e.timeStamp - dernier < 320) { v[0] = v[1] = 0; placer(); change(); fin(); dernier = 0; return; } dernier = e.timeStamp;
    const x0 = e.clientX, y0 = e.clientY, a0 = v[0], b0 = v[1], r = disque.clientWidth / 2; // déplacement relatif et ralenti : on ajuste finement sans viser le point
    const bouge = (f) => { let x = a0 + ((f.clientX - x0) / r) * 0.55, y = b0 + ((f.clientY - y0) / r) * 0.55; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } v[0] = x; v[1] = y; placer(); change(); }, stop = () => { disque.removeEventListener('pointermove', bouge); fin(); };
    disque.addEventListener('pointermove', bouge); disque.addEventListener('pointerup', stop, { once: true }); disque.addEventListener('pointercancel', stop, { once: true });
  });
  disque.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-0.04, 0], ArrowRight: [0.04, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key]; if (!d) return; e.preventDefault(); e.stopPropagation(); v[0] = P.borner(v[0] + d[0], -0.7, 0.7); v[1] = P.borner(v[1] + d[1], -0.7, 0.7); placer(); change(); fin(); });
  placer(); return h('div.bloc-roue', {}, h('span', {}, nom), disque, curseur('Lumière', { min: -1, max: 1, valeur: v[2], defaut: 0, change: (x) => { v[2] = x; change(); }, fin }));
}
export const roues = {
  titre: 'Roues de couleur', onglet: 'Roues', aide: 'Glisse dans une roue pour teinter les zones sombres, moyennes ou claires. Appuie deux fois pour revenir au centre.', corps: (app) => {
    const c = app.clip, r = structuredClone(c.etalon?.roues ?? ETALON_NEUTRE().roues), { vif, fin, refaire } = outilsDe(app, 'roues'), change = () => { etalon(c).roues = r; vif(); };
    return [mesures(app), h('div.roues', {}, Object.entries(ROUES).map(([k, nom]) => roue(nom, r[k], change, fin))), pied(app, c), bouton('Remettre à zéro', () => { if (c.etalon) c.etalon.roues = ETALON_NEUTRE().roues; refaire(); }, { classe: 'discret' })];
  },
};

// ---------- Courbes ----------
const CANAUX = [['m', 'Toutes', '#fffaf4'], ['r', 'Rouge', '#ff6b5e'], ['v', 'Vert', '#6fdc7b'], ['b', 'Bleu', '#6ea8ff']], DROITE = () => [[0, 0], [1, 1]];
const MODELES_COURBE = { 'Contraste doux': [[0, 0], [0.25, 0.2], [0.75, 0.82], [1, 1]], 'Contraste fort': [[0, 0], [0.25, 0.13], [0.75, 0.9], [1, 1]], Mat: [[0, 0.13], [0.3, 0.29], [0.75, 0.78], [1, 0.93]], 'Éclaircir': [[0, 0], [0.45, 0.6], [1, 1]], Assombrir: [[0, 0], [0.55, 0.42], [1, 1]], 'Négatif': [[0, 1], [1, 0]] };
let canal = 'm';
export const courbes = {
  titre: 'Courbes', aide: 'Appuie sur la courbe pour ajouter un point, puis tire-le. Tire un point hors du cadre pour l’enlever.', corps: (app) => {
    const c = app.clip, { vif, fin, refaire } = outilsDe(app, 'courbes'), L = 256, z = structuredClone(c.etalon?.courbes ?? ETALON_NEUTRE().courbes), svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), fond = h('canvas', { width: 256, height: 128 });
    svg.setAttribute('viewBox', `-8 -8 ${L + 16} ${L + 16}`); svg.setAttribute('class', 'trace-courbe');
    const pts = () => (z[canal] ??= DROITE()), teinte = () => CANAUX.find((x) => x[0] === canal)[2], poser = () => { etalon(c).courbes = z; vif(); };
    const chemin = (p) => { const f = courbe(p); let d = ''; for (let i = 0; i <= 64; i++) d += `${i ? 'L' : 'M'}${(i / 64) * L} ${(1 - f(i / 64)) * L}`; return d; };
    const dessiner = () => { svg.innerHTML = `<path class="axe" d="M0 0H${L}V${L}H0ZM${L / 4} 0V${L}M${L / 2} 0V${L}M${(L * 3) / 4} 0V${L}M0 ${L / 4}H${L}M0 ${L / 2}H${L}M0 ${(L * 3) / 4}H${L}"/>${CANAUX.filter(([k]) => k !== canal && z[k]).map(([k, , t]) => `<path d="${chemin(z[k])}" fill="none" stroke="${t}" stroke-width="1.5" opacity=".35"/>`).join('')}<path d="${chemin(pts())}" fill="none" stroke="${teinte()}" stroke-width="2.5"/>${pts().map(([x, y], i) => `<circle cx="${x * L}" cy="${(1 - y) * L}" r="7" data-i="${i}" fill="${teinte()}"/>`).join('')}`; };
    svg.addEventListener('pointerdown', (e) => {
      e.preventDefault(); const r = svg.getBoundingClientRect(), k = (L + 16) / r.width, lire = (f) => [((f.clientX - r.left) * k - 8) / L, 1 - ((f.clientY - r.top) * k - 8) / L]; let [x, y] = lire(e), p = pts(), i = p.reduce((m, q, j) => (Math.hypot(q[0] - x, q[1] - y) < Math.hypot(p[m][0] - x, p[m][1] - y) ? j : m), 0);
      if (Math.hypot(p[i][0] - x, p[i][1] - y) > 0.1) { if (p.length > 9) return; const n = [P.borner(x, 0.02, 0.98), P.borner(y, 0, 1)]; p.push(n); p.sort((a, b) => a[0] - b[0]); i = p.indexOf(n); }
      svg.setPointerCapture(e.pointerId); const garde = p[i]; let hors = false; dessiner(); poser();
      const bouge = (f) => { [x, y] = lire(f); const bord = garde === p[0] || garde === p.at(-1), j = p.indexOf(garde); hors = !bord && (x < -0.12 || x > 1.12 || y < -0.15 || y > 1.15); if (hors) { if (j >= 0) p.splice(j, 1); } else { if (j < 0) { p.push(garde); } garde[0] = bord ? P.borner(x, garde === p[0] ? 0 : p.at(-2)[0] + 0.02, garde === p[0] ? p[1][0] - 0.02 : 1) : P.borner(x, 0.01, 0.99); garde[1] = P.borner(y, 0, 1); p.sort((a, b) => a[0] - b[0]); for (let q = 1; q < p.length; q++) if (p[q][0] - p[q - 1][0] < 0.012) p[q][0] = Math.min(1, p[q - 1][0] + 0.012); } dessiner(); poser(); }, stop = () => { svg.removeEventListener('pointermove', bouge); fin(); };
      svg.addEventListener('pointermove', bouge); svg.addEventListener('pointerup', stop, { once: true }); svg.addEventListener('pointercancel', stop, { once: true });
    });
    dessiner(); surveiller(app, fond, 'histogramme');
    return [choix(CANAUX.map(([k, n]) => [k, n]), canal, (v) => { canal = v; dessiner(); }), h('div.zone-courbe', {}, fond, svg),
      h('div.choix', {}, Object.entries(MODELES_COURBE).map(([n, p]) => h('button', { type: 'button', onclick: () => { z[canal] = structuredClone(p); dessiner(); poser(); fin(); } }, h('span', {}, n)))), pied(app, c),
      bouton('Remettre à zéro', () => { if (c.etalon) c.etalon.courbes = ETALON_NEUTRE().courbes; refaire(); }, { classe: 'discret' })];
  },
};

// ---------- Teintes une par une ----------
let teinteChoisie = 0;
export const hsl = {
  titre: 'Couleur par couleur', onglet: 'Teintes', aide: 'Change une seule couleur de l’image sans toucher aux autres.', corps: (app) => {
    const c = app.clip, { vif, fin, refaire } = outilsDe(app, 'hsl'), v = structuredClone(c.etalon?.hsl ?? TEINTES.map(() => [0, 0, 0])), z = h('div.pile'), s = (nom, k) => curseur(nom, { min: -1, max: 1, valeur: v[teinteChoisie][k], defaut: 0, change: (x) => { v[teinteChoisie][k] = x; etalon(c).hsl = v; vif(); }, fin });
    const montrer = () => z.replaceChildren(h('h3', {}, TEINTES[teinteChoisie][0]), s('Teinte', 0), s('Saturation', 1), s('Luminosité', 2)), rang = h('div.pastilles', { role: 'group' }, TEINTES.map(([nom, hex], i) => h('button', { type: 'button', 'aria-label': nom, title: nom, class: i === teinteChoisie ? 'choisie' : '', style: `--c:${hex}`, onclick: (e) => { teinteChoisie = i; for (const b of rang.children) b.classList.toggle('choisie', b === e.currentTarget); montrer(); } }))); montrer();
    return [rang, z, pied(app, c), bouton('Remettre à zéro', () => { if (c.etalon) c.etalon.hsl = null; refaire(); }, { classe: 'discret' })];
  },
};

// ---------- Couleur isolée ----------
/** Attend un appui dans l'image et donne la couleur touchée, telle qu'elle est dans la vidéo d'origine. */
export function pipette(app, c, fait) {
  message('Touche la couleur voulue dans l’image.'); const e = document.querySelector('#ecran'), z = document.querySelector('#apercu'); z.classList.add('vise');
  z.addEventListener('pointerdown', (ev) => {
    ev.stopImmediatePropagation(); ev.preventDefault(); z.classList.remove('vise'); const im = app.captureSans(c, 640), r = e.getBoundingClientRect(), x = P.borner(Math.round(((ev.clientX - r.left) / r.width) * im.width), 1, im.width - 2), y = P.borner(Math.round(((ev.clientY - r.top) / r.height) * im.height), 1, im.height - 2), d = im.getContext('2d').getImageData(x - 1, y - 1, 3, 3).data, m = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < 9; i++) s += d[i * 4 + k]; return Math.round(s / 9); });
    fait(`#${m.map((v) => v.toString(16).padStart(2, '0')).join('')}`);
  }, { capture: true, once: true });
}
export const isoler = {
  titre: 'Isoler une couleur', onglet: 'Isoler', aide: 'Garde une couleur et passe le reste en noir et blanc, ou change seulement cette couleur.', corps: (app) => {
    const c = app.clip, q = c.etalon?.isoler, { vif, fin, refaire } = outilsDe(app, 'isoler'), prendre = () => pipette(app, c, (hex) => { etalon(c).isoler = { couleur: hex, tolerance: 0.3, douceur: 0.3, gris: true, voir: false, inverse: false, teinte: 0, saturation: 0, exposition: 0, temperature: 0, ...c.etalon.isoler, couleur: hex }; refaire(); });
    if (!q) return bouton('Prendre une couleur dans l’image', prendre, { ic: 'pipette', classe: 'plein' });
    const s = (nom, k, min, defaut) => curseur(nom, { min, max: 1, valeur: q[k], defaut, change: (v) => { q[k] = v; vif(); }, fin });
    return [h('div.actions', {}, bouton('Prendre une autre couleur', prendre, { ic: 'pipette' }), bouton('Arrêter', () => { c.etalon.isoler = null; refaire(); }, { classe: 'discret' })), couleur('Couleur isolée', q.couleur, (v) => { q.couleur = v; vif(); }, fin),
      s('Étendue', 'tolerance', 0.02, 0.3), s('Bords doux', 'douceur', 0, 0.3), interrupteur('Le reste en noir et blanc', q.gris, (v) => { q.gris = v; fin(); }), interrupteur('Voir ce qui est pris', q.voir, (v) => { q.voir = v; fin(); }, 'Pense à l’enlever avant d’exporter.'), interrupteur('Inverser', q.inverse, (v) => { q.inverse = v; fin(); }),
      h('h3', {}, 'Changer cette couleur'), s('Teinte', 'teinte', -1, 0), s('Saturation', 'saturation', -1, 0), s('Luminosité', 'exposition', -1, 0), s('Chaleur', 'temperature', -1, 0)];
  },
};

// ---------- LUT ----------
export const lut = {
  titre: 'LUT', aide: 'Un fichier .cube reprend l’ambiance de couleur d’un film ou d’une caméra. Il est gardé avec ton montage.', corps: (app) => {
    const c = app.clip, { vif, fin, refaire } = outilsDe(app, 'lut'), liste = [...medias.values()].filter((m) => m.genre === 'lut' && app.p.medias?.includes(m.id)), l = c.etalon?.lut;
    return [bouton('Importer un fichier .cube', async () => {
      const [f] = await choisirFichiers('.cube'); if (!f) return;
      try { const m = { id: P.nouvelId(), nom: f.name.replace(/\.cube$/i, ''), fichier: f, genre: 'lut', duree: 0, son: false, lut: lireCube(await f.text()) }; medias.set(m.id, m); (app.p.medias ??= []).push(m.id); await enregistrer(m).catch((e) => console.warn('LUT non gardée', e)); etalon(c).lut = { media: m.id, force: 1 }; refaire(); } catch (e) { message(e.message, { erreur: true }); }
    }, { ic: 'importer', classe: 'plein' }),
    liste.length > 0 && choix([[null, 'Aucune'], ...liste.map((m) => [m.id, m.nom])], l?.media ?? null, (v) => { etalon(c).lut = v && { media: v, force: l?.force ?? 1 }; refaire(); }, { classe: 'large' }),
    l && curseur('Force', { min: 0, max: 1, valeur: l.force, defaut: 1, change: (v) => { l.force = v; vif(); }, fin }), pied(app, c)];
  },
};

// ---------- Instruments de mesure ----------
const INSTRUMENTS = [['histogramme', 'Histogramme'], ['ondes', 'Niveaux'], ['parade', 'Parade RVB'], ['vecteurs', 'Vecteurs']]; let instrument = 'histogramme';
function tracer(toile, px, l, H, quoi) {
  const x = toile.getContext('2d'), W = toile.width, T = toile.height; x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, W, T);
  if (quoi === 'histogramme') {
    const b = [0, 1, 2].map(() => new Float32Array(64)); for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) b[k][px[i + k] >> 2]++;
    const max = Math.max(...b.map((v) => Math.max(...v.slice(1, 63)))) || 1; x.globalCompositeOperation = 'lighter';
    ['#c8453a', '#3f9a4a', '#3a66c8'].forEach((c, k) => { x.fillStyle = c; x.beginPath(); x.moveTo(0, T); b[k].forEach((v, i) => x.lineTo((i / 63) * W, T - Math.min(1, Math.sqrt(v / max)) * (T - 4))); x.lineTo(W, T); x.fill(); }); return;
  }
  const im = x.getImageData(0, 0, W, T), d = im.data, ajoute = (a, b, r, v, bl) => { const o = (Math.min(T - 1, Math.max(0, b | 0)) * W + Math.min(W - 1, Math.max(0, a | 0))) * 4; d[o] += r; d[o + 1] += v; d[o + 2] += bl; };
  for (let j = 0; j < H; j++) for (let i = 0; i < l; i++) {
    const o = (j * l + i) * 4, r = px[o], v = px[o + 1], b = px[o + 2];
    if (quoi === 'ondes') ajoute((i / l) * W, T - 1 - ((0.2126 * r + 0.7152 * v + 0.0722 * b) / 255) * (T - 1), 46, 42, 34);
    else if (quoi === 'parade') { const p = (i / l) * (W / 3 - 6); ajoute(p, T - 1 - (r / 255) * (T - 1), 70, 16, 12); ajoute(W / 3 + p, T - 1 - (v / 255) * (T - 1), 14, 64, 20); ajoute((2 * W) / 3 + p, T - 1 - (b / 255) * (T - 1), 16, 28, 76); }
    else { const cb = -0.115 * r - 0.385 * v + 0.5 * b, cr = 0.5 * r - 0.454 * v - 0.046 * b; ajoute(W / 2 + (cb / 128) * (T / 2), T / 2 - (cr / 128) * (T / 2), 20 + r / 6, 20 + v / 6, 20 + b / 6); }
  }
  x.putImageData(im, 0, 0); x.strokeStyle = '#ffffff30'; x.lineWidth = 1; x.beginPath();
  if (quoi === 'vecteurs') { x.arc(W / 2, T / 2, T / 2 - 2, 0, 7); x.moveTo(W / 2 - 6, T / 2); x.lineTo(W / 2 + 6, T / 2); x.moveTo(W / 2, T / 2 - 6); x.lineTo(W / 2, T / 2 + 6); x.stroke(); x.strokeStyle = '#ffb26b90'; x.beginPath(); x.moveTo(W / 2, T / 2); x.lineTo(W / 2 - 0.26 * T, T / 2 - 0.4 * T); x.stroke(); /* repère des tons chair */ } else { for (const q of [0.1, 0.5, 0.9]) { x.moveTo(0, T * q); x.lineTo(W, T * q); } x.stroke(); }
}
/** Tient un instrument à jour tant qu'il est affiché. */
function surveiller(app, toile, quoi) {
  let vu = -1, ne = performance.now(); const tour = () => { if (!toile.isConnected) { if (performance.now() - ne < 1500) setTimeout(tour, 100); return; } if (toile.offsetParent && app.numeroImage !== vu) { const c = app.capture(170); vu = app.numeroImage; tracer(toile, pixels(c), c.width, c.height, typeof quoi === 'function' ? quoi() : quoi); } setTimeout(tour, 110); };
  toile.refaire = () => { vu = -1; }; setTimeout(tour, 30);
}
function mesures(app) {
  const t = h('canvas.mesure', { width: 320, height: 140 }); surveiller(app, t, () => instrument);
  return bloc('Instruments de mesure', [choix(INSTRUMENTS, instrument, (v) => { instrument = v; t.refaire(); }), t], { cle: 'mesures' });
}
