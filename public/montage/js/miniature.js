// Miniature (couverture TikTok ou YouTube) : la bonne image, le personnage détaché, un gros titre.
import * as P from './projet.js';
import { h, bouton, choix, interrupteur, message, progression, enregistrerFichier } from './ui.js';
import { naitre } from './elan.js';
import { medias, importer } from './medias.js';
import { TEXTE_BASE, dessinerTexte } from './texte.js';
import { chargerPolice } from './polices.js';
import { STICKERS, chargerSticker, calqueSticker } from './stickers.js';
import { killsDuMontage } from './effets-kills.js';
import { chargerDecoupe, segmenter, coeur, COTE } from './decoupe.js';
import { chargerDetourage, masquePersonne } from './detourage.js';

const STYLES = {
  bord: ['Blanc', { police: 'Anton', couleur: '#ffffff', contour: '#0c0a0c', epaisseur: 0.2, ombre: 0.5 }],
  jaune: ['Jaune', { police: 'Luckiest Guy', couleur: '#ffe135', contour: '#17060a', epaisseur: 0.2, ombre: 0.5 }],
  bande: ['Bande', { police: 'Archivo Black', couleur: '#ffffff', boite: '#e3202e', boiteRond: 0, ombre: 0 }],
  feu: ['Flammes', { police: 'Bowlby One', degrade: { angle: 90, couleurs: ['#fff7a8', '#ffb01f', '#ff4b12'] }, contour: '#2c0400', epaisseur: 0.16, lueur: 0.45, lueurCouleur: '#ff5a10' }],
};
const DECOS = [['', 'Rien'], ['e1f480', '💀'], ['e1f525', '🔥'], ['e1f631', '😱'], ['e1f451', '👑'], ['regarde', 'Flèche'], ['entoure', 'Cercle'], ['viseur', 'Viseur']];
const FILTRES = [[null, 'Normales'], ['vif', 'Vives'], ['blockbuster', 'Cinéma'], ['neonville', 'Néon']];
const toile = (l, H) => { const c = h('canvas', { width: l, height: H }); return [c, c.getContext('2d')]; };

let fil = Promise.resolve();
/** Une seule photo à la fois : chacune déplace la tête de lecture. */
const photo = (...a) => (fil = fil.catch(() => {}).then(() => prendre(...a)));
/** Grande image du montage à l'instant t, sans textes ni stickers. */
async function prendre(app, t, [L, H], filtre) {
  const p = app.p, avant = p.calques; app.aller(t, false); await app.attendreImage();
  p.calques = avant.filter((c) => c.genre === 'video' || c.genre === 'image'); if (filtre) p.calques.push(P.nouveauClip('effet', { nom: 'Miniature', filtre: { nom: filtre, force: 0.75 }, debut: 0, a: t + 10 }));
  try { return app.photographier(L, H); } finally { p.calques = avant; app.rendreBientot(); }
}
/** Part de l'image prise par un masque, et place de son centre. */
export function etendue(m) { let n = 0, x = 0, y = 0, bord = 0; for (let i = 0; i < m.length; i++) if (m[i] > 127) { n++; x += i % COTE; y += Math.floor(i / COTE); if (i < COTE || i >= m.length - COTE) bord++; } return { part: n / m.length, x: n ? x / n / COTE : 0, y: n ? y / n / COTE : 0, bord: bord / COTE / 2 }; }
/** La tache la plus grande près de l'endroit attendu ; null si aucune ne convient (un chemin, un mur dans un coin…). */
export function silhouette(m, [ax, ay]) {
  const vu = new Uint8Array(m.length); let mieux = null;
  for (let o = 0; o < m.length; o++) {
    if (vu[o] || m[o] < 128) continue; const l = [o]; vu[o] = 1; let sx = 0, sy = 0; for (let i = 0; i < l.length; i++) { const q = l[i], x = q % COTE; sx += x; sy += (q / COTE) | 0; for (const v of [x ? q - 1 : -1, x < COTE - 1 ? q + 1 : -1, q - COTE, q + COTE]) if (v >= 0 && v < m.length && !vu[v] && m[v] > 127) { vu[v] = 1; l.push(v); } }
    const part = l.length / m.length, loin = Math.hypot(sx / l.length / COTE - ax, sy / l.length / COTE - ay), note = part * Math.exp(-((loin / 0.2) ** 2) / 2); if (part > 0.012 && part < 0.5 && loin < 0.3 && note > (mieux?.note ?? 0)) mieux = { l, note };
  }
  if (!mieux) return null; const s = new Uint8Array(m.length); for (const o of mieux.l) s[o] = m[o]; return s;
}
/** Netteté d'une petite image : une image prise en plein mouvement fait une mauvaise miniature. */
function nettete(c) { const l = 96, H = Math.round((96 * c.height) / c.width), x = toile(l, H)[1]; x.drawImage(c, 0, 0, l, H); const d = x.getImageData(0, 0, l, H).data; let s = 0; for (let o = l + 1; o < l * H - l; o++) s += Math.abs(4 * d[o * 4 + 1] - d[o * 4 - 3] - d[o * 4 + 5] - d[(o - l) * 4 + 1] - d[(o + l) * 4 + 1]); return s; }
/** Où est le personnage ? Un outil rapide repère les silhouettes ; sinon, l'endroit où les jeux le placent presque toujours. */
export async function pointsPersonnage(q) {
  try {
    await chargerDetourage(); const y = masquePersonne(q).getContext('2d').getImageData(0, 0, COTE, COTE).data, m = new Uint8Array(COTE * COTE); for (let i = 0; i < m.length; i++) m[i] = y[i * 4]; const s = silhouette(m, q.width > q.height ? [0.42, 0.58] : [0.34, 0.62]), p = s ? coeur(s, 5) : []; if (p.length) return p;
  } catch (e) { console.warn('Silhouette', e); }
  return q.width > q.height ? [[0.42, 0.6]] : [[0.28, 0.62]];
}
/** Image floue, sans passer par un filtre que l'iPhone ne connaît pas : on réduit puis on agrandit par étapes. */
function flou(c, n) { let a = c; const tailles = []; for (let k = 2; k <= n; k *= 2) tailles.push(k); for (const k of [...tailles, ...tailles.slice(0, -1).reverse(), 1]) { const [b, x] = toile(Math.max(1, Math.round(c.width / k)), Math.max(1, Math.round(c.height / k))); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, b.width, b.height); a = b; } return a; }
/** Le personnage seul, sur fond transparent. */
function detacher(c, masque) {
  const [petit, y] = toile(COTE, COTE), im = y.createImageData(COTE, COTE); for (let i = 0; i < masque.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; im.data[i * 4 + 3] = Math.max(0, Math.min(255, (masque[i] - 90) * 3.4)); } y.putImageData(im, 0, 0);
  const [seul, x] = toile(c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(petit, 0, 0, c.width, c.height); const [blanc, z] = toile(c.width, c.height); z.drawImage(seul, 0, 0); x.globalCompositeOperation = 'source-in'; x.drawImage(c, 0, 0); return { seul, blanc };
}
/** Compose la miniature : fond, personnage au contour blanc, sticker, titre. */
export function composer(c, { titre, style, place, deco, masque, contour = '#ffffff' }) {
  const L = c.width, H = c.height, petit = Math.min(L, H), [s, x] = toile(L, H);
  if (masque) {
    const { seul, blanc } = detacher(c, masque), r = petit * 0.012; x.drawImage(flou(c, 8), 0, 0); x.fillStyle = '#0b0710'; x.globalAlpha = 0.42; x.fillRect(0, 0, L, H); x.globalAlpha = 1;
    if (contour !== '#ffffff') { const y = blanc.getContext('2d'); y.globalCompositeOperation = 'source-in'; y.fillStyle = contour; y.fillRect(0, 0, L, H); }
    const ombre = petit * 0.012; x.save(); x.shadowColor = '#000000b0'; x.shadowBlur = petit * 0.05; x.shadowOffsetY = ombre; x.drawImage(blanc, 0, 0); x.restore(); for (let i = 0; i < 24; i++) { const a = (i / 24) * 2 * Math.PI; x.drawImage(blanc, Math.cos(a) * r, Math.sin(a) * r); } x.drawImage(seul, 0, 0);
  } else x.drawImage(c, 0, 0);
  // Un voile derrière le titre, pour qu'il se lise sur n'importe quelle image
  const haut = place === 'haut', yt = haut ? 0.17 : 0.8; if (titre.trim()) { const g = x.createLinearGradient(0, haut ? 0 : H, 0, haut ? H * 0.42 : H * 0.55); g.addColorStop(0, '#000000a8'); g.addColorStop(1, '#00000000'); x.fillStyle = g; x.fillRect(0, 0, L, H); }
  if (deco) { const d = calqueSticker(deco, L, H), t = dessinerTexte({ ...TEXTE_BASE, ombre: 0, ...d, taille: d.taille * 1.15 }, petit, L, H, { s: { t: STICKERS.get(deco).code ? 4 : 1.6, d: 3 } }); const cible = deco === 'entoure' || deco === 'viseur' || deco === 'regarde'; x.save(); x.translate(cible ? L * 0.5 : L * 0.76, H * (cible ? 0.5 : haut ? 0.4 : 0.24)); if (!cible) x.rotate(0.2); x.drawImage(t, -t.width / 2, -t.height / 2); x.restore(); }
  if (titre.trim()) {
    const texte = titre.trim().toLocaleUpperCase('fr'), mots = texte.split(/\s+/), lignes = []; const large = L > H ? 22 : 12; for (const m of mots) if (lignes.length && (lignes.at(-1) + ' ' + m).length <= large) lignes[lignes.length - 1] += ` ${m}`; else lignes.push(m);
    let taille = 0.22; const dessine = () => dessinerTexte({ ...TEXTE_BASE, ...STYLES[style][1], texte: lignes.join('\n'), taille, interligne: 1.02, aligne: 'center' }, petit, 1e5, 1e5); let t = dessine(), u = t.visible ?? t.utile ?? [t.width, t.height]; const k = Math.min((L * 0.9) / u[0], (H * (L > H ? 0.42 : 0.27)) / u[1]); taille *= k; t = dessine(); u = t.visible ?? t.utile ?? [t.width, t.height];
    x.save(); x.translate(L / 2, H * yt); x.rotate(-0.035); x.drawImage(t, -t.width / 2, -t.height / 2); x.restore();
  } return s;
}
const enFichier = (c, type, q) => new Promise((ok, non) => c.toBlob((b) => (b ? ok(b) : non(new Error('Image impossible à enregistrer.'))), type, q));

/** Fenêtre de la miniature du montage ouvert. */
export function dialogueMiniature(app) {
  const p = app.p, total = P.dureeProjet(p); if (!p.principale.length) return message('Ajoute d’abord une vidéo.'); app.pause(); app.fermerPanneau(); const retour = app.t;
  const R = P.rapport(p, medias), base = R > 1 ? [1920, Math.round(1920 / R / 2) * 2] : [1080, Math.round(1080 / R / 2) * 2], o = { titre: '', style: 'bord', place: 'haut', deco: '', filtre: 'vif', detache: false, point: null };
  const kills = killsDuMontage(p, (id) => medias.get(id)).map((k) => k.t + 0.12), debut = p.principale[0]?.marque === 'couverture' ? P.dureeClip(p.principale[0]) : 0, instants = [...new Set([retour, ...kills.slice(0, 3), ...Array.from({ length: 6 }, (_, i) => debut + ((i + 0.5) * (total - debut)) / 6)].map((t) => Math.round(P.borner(t, debut, total - 0.05) * 100) / 100))].slice(0, 8);
  let image = null, choisi = 0, tour = 0; const vue = h('canvas.miniature-vue', { role: 'img', 'aria-label': 'Aperçu de la miniature', onclick: (e) => { if (!o.detache) return; const r = vue.getBoundingClientRect(); o.point = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; o.masque = null; refaire(); } });
  const dessiner = () => { if (!image) return; const c = composer(image, { ...o, masque: o.detache ? o.masque : null }); vue.width = c.width; vue.height = c.height; vue.getContext('2d').drawImage(c, 0, 0); return c; };
  const refaire = async (neuve = false) => {
    const n = ++tour; d.classList.add('attend'); try {
      if (neuve || !image) { image = await photo(app, instants[choisi], base, o.filtre); if (n !== tour) return; if (neuve === 'autre') { o.masque = null; o.point = null; } }
      await Promise.all([chargerPolice(STYLES[o.style][1].police), o.deco && chargerSticker(o.deco)]);
      if (o.detache && !o.masque) { const pr = progression('Découpe du personnage', { annulable: false }); pr.avance(null); try { await chargerDecoupe((v) => pr.avance(v < 1 ? v : null, 'La première fois, l’outil est téléchargé (30 Mo).')); await new Promise((r) => setTimeout(r, 30)); const [q, x] = toile(Math.round((512 * image.width) / Math.max(...base)), Math.round((512 * image.height) / Math.max(...base))); x.drawImage(image, 0, 0, q.width, q.height); const m = segmenter(q, [{ points: o.point ? [o.point] : await pointsPersonnage(q) }]), { part } = etendue(m); if (part < 0.004 || part > 0.85) { o.detache = false; reglages(); o.point = null; message('Je n’ai pas trouvé de personnage ici. Essaie une autre image.', { duree: 6000 }); } else o.masque = m; } catch (e) { console.error(e); o.detache = false; reglages(); message('Le personnage n’a pas pu être détaché.', { erreur: true }); } finally { pr.fermer(); } }
      if (n === tour) dessiner();
    } finally { if (n === tour) d.classList.remove('attend'); }
  };
  const bande = h('div.miniature-images', { role: 'group', 'aria-label': 'Image' }), zone = h('div.miniature-reglages'), idees = [kills.length > 1 && `${kills.length} kills`, '-200 au SPAS', 'Regarde la fin', 'Il a rien compris', '1 contre 4', 'Le clutch'].filter(Boolean);
  const titre = h('input', { type: 'text', maxlength: '36', placeholder: 'Ton titre', 'aria-label': 'Titre de la miniature', oninput: () => { o.titre = titre.value; dessiner(); } });
  const reglages = () => zone.replaceChildren(titre, h('div.idees', {}, idees.map((t) => h('button', { type: 'button', onclick: () => { titre.value = o.titre = t; dessiner(); } }, t))), choix(Object.entries(STYLES).map(([k, [n]]) => [k, n]), o.style, (v) => { o.style = v; refaire(); }), choix([['haut', 'Titre en haut'], ['bas', 'Titre en bas']], o.place, (v) => { o.place = v; dessiner(); }),
    interrupteur('Détacher le personnage', o.detache, (v) => { o.detache = v; refaire(); reglages(); }, o.detache ? 'Mauvais personnage ? Touche le bon sur l’image.' : 'Contour blanc autour de lui, fond assombri.'), h('h3', {}, 'Couleurs'), choix(FILTRES, o.filtre, (v) => { o.filtre = v; refaire(true); }), h('h3', {}, 'Sticker'), choix(DECOS, o.deco, (v) => { o.deco = v; refaire(); }, { classe: 'large' }));
  const fermer = () => { tour++; d.close(); app.aller(retour); };
  const garder = async (quoi) => { const c = dessiner(); if (!c) return; try { if (quoi === 'fichier') return enregistrerFichier(await enFichier(c, 'image/jpeg', 0.93), `${p.nom || 'Miniature'} miniature.jpg`); const m = await importer(new File([await enFichier(c, 'image/jpeg', 0.95)], 'Miniature.jpg', { type: 'image/jpeg' })); fermer(); poserCouverture(app, m); } catch (e) { console.error(e); message(e.message, { erreur: true }); } };
  const d = h('dialog.fenetre.miniature', { onclose: () => { tour++; d.remove(); }, oncancel: () => app.aller(retour) }, h('h2', {}, 'Miniature'), vue, bande, zone, h('div.actions', {}, bouton('Fermer', fermer, { classe: 'discret' }), bouton('Mettre au début', () => garder('debut'), { title: 'TikTok te laisse choisir la couverture dans la vidéo' }), bouton('Enregistrer', () => garder('fichier'), { classe: 'principal', ic: 'telecharger' })));
  document.body.append(d); reglages(); naitre(d);
  (async () => { // les images à choisir arrivent une par une, puis la première est mise en grand
    for (const [i, t] of instants.entries()) { if (!d.open) return; const petite = [Math.round(base[0] / 8), Math.round(base[1] / 8)]; let c = await photo(app, t, petite, null); if (i) { const t2 = Math.min(total - 0.05, t + 0.17), c2 = await photo(app, t2, petite, null); if (nettete(c2) > nettete(c) * 1.08) { c = c2; instants[i] = t2; } } bande.append(h('button', { type: 'button', 'aria-pressed': String(i === choisi), 'aria-label': `Image à ${P.duree(t)}`, onclick: (e) => { choisi = i; for (const b of bande.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); refaire('autre'); } }, c)); if (!i) await refaire('autre'); }
  })();
}
/** Met l'image au tout début de la vidéo (remplace l'ancienne) : on peut alors la choisir comme couverture dans TikTok. */
export function poserCouverture(app, m, duree = 0.2) {
  const p = app.p, vieille = p.principale[0]?.marque === 'couverture' ? p.principale.shift() : null, ecart = duree - (vieille ? P.dureeClip(vieille) : 0); p.principale.unshift(P.nouveauClip('image', { media: m.id, a: duree, marque: 'couverture' })); for (const c of [...p.calques, ...p.sons]) c.debut = Math.max(0, c.debut + ecart);
  P.enchainer(p); app.change(); app.aller(0); message('Miniature placée au début. Dans TikTok, choisis la première image comme couverture.', { duree: 7000, action: ['Annuler', () => app.voyager(-1)] });
}
