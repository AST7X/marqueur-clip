// Panneau « Supprimer l'arrière-plan » : automatique (la personne), personnalisé (au pinceau) ou par couleur (chroma key).
import * as P from './projet.js';
import { h, bouton, curseur, interrupteur, choix, couleur, message, progression } from './ui.js';
import { medias } from './medias.js';
import { chargerDetourage } from './detourage.js';
import { chargerDecoupe, imageA, segmenter, decouper, peindre } from './decoupe.js';
import { calcul, versImage } from './panneau-image.js';

const outilsDe = (app, id) => ({ vif: () => app.rendreBientot(), fin: () => app.change(), refaire: () => { app.change(); app.panneau(id); } });
const DECOR = { mode: 'enlever', force: 0.5, contour: 0, contourCouleur: '#ffffff', couleur: '#ffb26b' };
/** Ce qu'on fait du décor une fois l'objet séparé, et le contour autour de l'objet. */
function decor(app, c, id) {
  const { vif, fin, refaire } = outilsDe(app, id), f = { ...DECOR, ...c.fondPers }, regler = (v, tout) => { c.fondPers = Object.assign(f, v); if (tout) refaire(); else vif(); };
  return [h('h3', {}, 'Le décor derrière'), choix([['enlever', 'Enlever'], ['flou', 'Flouter'], ['sombre', 'Assombrir'], ['couleur', 'Couleur']], f.mode, (v) => regler({ mode: v }, true), { classe: 'large' }),
    ['flou', 'sombre'].includes(f.mode) && curseur('Force', { min: 0.05, max: 1, valeur: f.force, defaut: 0.5, change: (v) => regler({ force: v }), fin }), f.mode === 'couleur' && couleur('Couleur du décor', f.couleur, (v) => regler({ couleur: v }), fin),
    curseur('Contour', { min: 0, max: 1, valeur: f.contour, defaut: 0, change: (v) => regler({ contour: v }), fin }), couleur('Couleur du contour', f.contourCouleur, (v) => regler({ contourCouleur: v, contour: f.contour || 0.4 }), fin),
    f.mode === 'enlever' && h('p.aide', {}, 'Pour mettre un autre décor : place cette vidéo « par-dessus » une autre.')];
}

export const detourer = {
  titre: 'Supprimer l’arrière-plan', onglet: 'Automatique', aide: 'L’IA garde la personne et enlève le décor.', corps: (app) => {
    const c = app.clip, { refaire } = outilsDe(app, 'detourer'), oui = c.detourage && !c.decoupe;
    return [interrupteur('Suppression automatique', oui, async (v) => {
      if (v) { const pr = progression('Préparation', { annulable: false }); pr.avance(null); try { await chargerDetourage(); c.detourage = true; c.decoupe = null; } catch (e) { console.error(e); message('L’outil n’a pas pu se charger. Vérifie ta connexion et réessaie.', { erreur: true }); } pr.fermer(); } else c.detourage = false; refaire(); }, 'Pour une vraie personne filmée. Pour un personnage de jeu ou un objet, choisis « Personnalisée ».'),
    oui && decor(app, c, 'detourer')];
  },
};

// ---------- Suppression personnalisée ----------
let traits = [], outilPinceau = 'garder', taille = 0.05, pour = null; // pour : clip et instant des traits en cours
export const decouperfond = {
  titre: 'Supprimer l’arrière-plan', onglet: 'Personnalisée', aide: 'Peins ce que tu veux garder : l’IA trouve ses bords et le suit dans toute la vidéo.', corps: (app) => {
    const c = app.clip, m = medias.get(c.media), { refaire } = outilsDe(app, 'decouperfond'), s = c.genre === 'image' ? 0 : P.tempsSource(c, app.local), ici = `${c.id}|${s.toFixed(3)}`; if (pour?.cle !== ici) { traits = []; pour = { cle: ici, image: null, masque: null }; }
    if (c.detourage && c.decoupe && m?.decoupes?.[c.decoupe] && !pour.refaire) return [interrupteur('Suppression personnalisée', true, () => { c.detourage = false; c.decoupe = null; refaire(); }), h('div.actions', {}, bouton('Refaire la sélection', () => { pour.refaire = true; app.panneau('decouperfond'); }, { ic: 'pinceau' })), decor(app, c, 'decouperfond')];
    const etat = pour, voile = h('canvas.voile', { 'aria-label': 'Peins ici l’objet à garder' }), appliquer = bouton('Appliquer au clip', () => lancer(), { classe: 'principal' }), scene = document.querySelector('#scene'); let trait = null; appliquer.disabled = !etat.masque;
    const dessiner = () => {
      const b = scene.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); voile.width = Math.round(b.width * d); voile.height = Math.round(b.height * d); const x = voile.getContext('2d'); x.clearRect(0, 0, voile.width, voile.height);
      if (etat.masque) { const [W, H] = app.dimensionsApercu(), q = app.moteur.boite(c, app.t - c.debut, m.largeur, m.hauteur), r = c.recadrage, k = voile.width / W, t = peindre(etat.masque, undefined, [255, 178, 107], true), n = t.width; x.save(); x.scale(k, voile.height / H); x.translate(q.cx, q.cy); x.rotate(q.rot); x.scale(!c.miroirH === !q.retourne[0] ? 1 : -1, !c.miroirV === !q.retourne[1] ? 1 : -1); x.globalAlpha = 0.55; x.drawImage(t, r.g * n, r.h * n, (1 - r.g - r.d) * n, (1 - r.h - r.b) * n, -q.l / 2, -q.h / 2, q.l, q.h); x.restore(); }
      if (trait) { x.lineCap = x.lineJoin = 'round'; x.lineWidth = taille * voile.width; x.strokeStyle = trait.gomme ? '#ff5a4dcc' : '#ffb26bcc'; x.beginPath(); trait.scene.forEach(([u, v], i) => x[i ? 'lineTo' : 'moveTo'](u * voile.width, v * voile.height)); if (trait.scene.length === 1) x.lineTo(trait.scene[0][0] * voile.width + 0.1, trait.scene[0][1] * voile.height); x.stroke(); }
    };
    const chercher = async () => {
      const pret = progression('Recherche des bords', { annulable: false }); pret.avance(null, 'La première fois, l’outil est téléchargé (30 Mo).');
      try { await chargerDecoupe((v) => pret.avance(v < 1 ? v : null, 'La première fois, l’outil est téléchargé (30 Mo).')); etat.image ??= await imageA(m, s); await new Promise((r) => setTimeout(r, 30)); etat.masque = segmenter(etat.image, traits); if (!etat.masque.some((v) => v > 127)) { etat.masque = null; message('Rien trouvé ici. Peins un peu plus sur l’objet.'); } }
      catch (e) { console.error(e); traits.pop(); message('La recherche n’a pas marché. Vérifie ta connexion et réessaie.', { erreur: true }); } finally { pret.fermer(); appliquer.disabled = !etat.masque; dessiner(); }
    };
    const lancer = async () => {
      const id = await calcul('Suppression de l’arrière-plan', 'L’IA suit ton objet dans tout le clip. Garde cette page ouverte.', (v, a) => decouper(m, c.de, c.a, s, etat.masque, v, a)); if (!id) return;
      traits = []; pour = null; c.decoupe = id; c.detourage = true; refaire();
    };
    voile.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); voile.setPointerCapture(e.pointerId); const r = voile.getBoundingClientRect(), pt = (f) => [(f.clientX - r.left) / r.width, (f.clientY - r.top) / r.height]; trait = { gomme: outilPinceau === 'gommer', scene: [pt(e)] }; dessiner();
      const bouge = (f) => { trait.scene.push(pt(f)); dessiner(); }, fin = () => {
        voile.removeEventListener('pointermove', bouge); const t = trait; trait = null; const l = t.scene.filter((_, i) => i % Math.max(1, Math.ceil(t.scene.length / 40)) === 0).map((q) => versImage(app, c, app.t - c.debut, q)).filter(([x, y]) => x > 0 && y > 0 && x < 1 && y < 1);
        if (!l.length || (t.gomme && !etat.masque)) return dessiner(); traits.push({ points: l, gomme: t.gomme }); chercher(); };
      voile.addEventListener('pointermove', bouge); voile.addEventListener('pointerup', fin, { once: true }); voile.addEventListener('pointercancel', () => { voile.removeEventListener('pointermove', bouge); trait = null; dessiner(); }, { once: true });
    });
    app.viseur?.remove(); app.viseur = voile; scene.append(voile); requestAnimationFrame(dessiner);
    return [choix([['garder', 'Pinceau'], ['gommer', 'Gomme']], outilPinceau, (v) => { outilPinceau = v; }, { classe: 'large' }), curseur('Taille', { min: 0.015, max: 0.15, valeur: taille, defaut: 0.05, change: (v) => { taille = v; } }),
      h('div.actions', {}, appliquer, bouton('Recommencer', () => { traits = []; etat.masque = null; appliquer.disabled = true; dessiner(); })),
      h('p.aide', {}, 'Un trait sur l’objet suffit souvent. S’il manque un morceau, repasse dessus. La gomme enlève ce qui dépasse.')];
  },
};

// ---------- Chroma key ----------
const places = new WeakMap(), CHROMA = { tolerance: 0.4, douceur: 0.25, ombre: 0, fondu: 0, nettoyer: 0 };
/** Loupe à promener sur l'image : elle montre de près la couleur visée et l'enlève en direct. */
function loupe(app, c, f) {
  const scene = document.querySelector('#scene'), N = 11, vue = h('canvas', { width: N * 9, height: N * 9 }), e = h('div.loupe', { tabindex: 0, role: 'slider', 'aria-label': 'Loupe : fais-la glisser sur la couleur à enlever', 'aria-valuetext': f.couleur }, vue, h('i')), x = vue.getContext('2d'); let im = null; const o = places.get(c) ?? { x: 0.5, y: 0.5 }; places.set(c, o);
  const lire = (choisir) => {
    im ??= app.captureSans(c, 960); const X = Math.round(P.borner(o.x * im.width, 2, im.width - 3)), Y = Math.round(P.borner(o.y * im.height, 2, im.height - 3)); x.imageSmoothingEnabled = false; x.fillStyle = '#000'; x.fillRect(0, 0, vue.width, vue.height); x.drawImage(im, X - N / 2, Y - N / 2, N, N, 0, 0, vue.width, vue.height);
    const d = im.getContext('2d').getImageData(X - 1, Y - 1, 3, 3).data, t = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < 9; i++) s += d[i * 4 + k]; return Math.round(s / 9); }), hex = `#${t.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
    if (choisir) { f.couleur = hex; e.setAttribute('aria-valuetext', hex); app.rendreBientot(); } e.style.cssText = `left:${o.x * 100}%;top:${o.y * 100}%;--couleur:${choisir ? hex : f.couleur}`;
  };
  const fini = () => { const clavier = document.activeElement === e; app.change(); app.panneau('fondvert'); if (clavier) scene.querySelector('.loupe')?.focus(); };
  e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); app.pause(); im = null; e.setPointerCapture(ev.pointerId); const r = scene.getBoundingClientRect(), x0 = ev.clientX, y0 = ev.clientY, d = { ...o }, bouge = (g) => { o.x = P.borner(d.x + (g.clientX - x0) / r.width, 0, 1); o.y = P.borner(d.y + (g.clientY - y0) / r.height, 0, 1); lire(true); }, fin = () => { e.removeEventListener('pointermove', bouge); fini(); }; lire(true); e.addEventListener('pointermove', bouge); e.addEventListener('pointerup', fin, { once: true }); e.addEventListener('pointercancel', fin, { once: true }); });
  e.addEventListener('keydown', (ev) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!d) return; ev.preventDefault(); ev.stopPropagation(); o.x = P.borner(o.x + d[0] * 0.01, 0, 1); o.y = P.borner(o.y + d[1] * 0.01, 0, 1); lire(true); fini(); });
  app.viseur?.remove(); app.viseur = e; scene.append(e); lire(false);
}
export const fondvert = {
  titre: 'Supprimer l’arrière-plan', onglet: 'Chroma key', aide: 'Rend une couleur transparente : fond vert, fond bleu ou autre.', corps: (app) => {
    const c = app.clip, f = c.fondVert, { vif, fin, refaire } = outilsDe(app, 'fondvert'), s = (nom, k, defaut = 0, min = 0) => curseur(nom, { min, max: 1, valeur: f[k] ?? defaut, defaut, change: (v) => { f[k] = v; vif(); }, fin });
    if (f) loupe(app, c, f);
    return [interrupteur('Chroma key', !!f, (v) => { c.fondVert = v ? { couleur: '#00d03a', ...CHROMA } : null; refaire(); }),
      f && [h('p.aide', {}, 'Fais glisser la loupe sur la couleur à enlever.'), couleur('Couleur à enlever', f.couleur, (v) => { f.couleur = v; vif(); }, fin),
        s('Intensité', 'tolerance', 0.4, 0.02), s('Ombre', 'ombre'), s('Adoucir le bord', 'fondu'), s('Nettoyer le bord', 'nettoyer'), s('Transition des couleurs', 'douceur', 0.25),
        h('div.actions', {}, bouton('Réinitialiser', () => { Object.assign(f, CHROMA); refaire(); }))]];
  },
};
