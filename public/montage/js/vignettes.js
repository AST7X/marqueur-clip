// Vignettes des grilles de choix : filtres, effets, transitions, textes et animations montrés pour de vrai.
import * as P from './projet.js';
import { h, icone, TACTILE } from './ui.js';
import { tuile, familles, favorisParmi, chercher, RIEN, VIDE } from './favoris.js';
import { enMain } from './allure.js';
import { Moteur } from './moteur.js';
import { reveler } from './elan.js';
import { TEXTE_BASE, dessinerTexte, etatTexte } from './texte.js';
import { chargerPolice } from './polices.js';
import { RENDUS, reglagesRendu } from './rendu.js';
import { chargerMatieres } from './matieres.js';

/** Appelle fn une seule fois, quand l'élément approche de l'écran. */
const attentes = new WeakMap(), oeil = new IntersectionObserver((l) => { for (const e of l) if (e.isIntersecting) { oeil.unobserve(e.target); attentes.get(e.target)?.(); attentes.delete(e.target); } }, { rootMargin: '250px' });
export function quandVu(el, fn) { attentes.set(el, fn); oeil.observe(el); return el; }
// Une vignette à la fois entre deux images, pour que le panneau reste fluide
const file = []; let tourne = false;
function tour() { const fin = performance.now() + (enMain(180) ? 2 : 9); while (file.length && performance.now() < fin) file.shift()(); if (file.length) requestAnimationFrame(tour); else tourne = false; }
const plusTard = (fn) => { file.push(fn); if (!tourne) { tourne = true; requestAnimationFrame(tour); } };

// Une photo choisie pour chaque filtre et chaque effet : on voit ce que ça donne, même sur une image noire.
const PHOTO_FILTRE = { soleil: 'voilier', miel: 'ferme', cinema: 'epave', nuit: 'ile', argentique: 'phare', annees90: 'casquettes', pastel: 'fenetre', vif: 'perroquets', net: 'cote', noirblanc: 'statue', noir: 'avion', sepia: 'maisons', foret: 'riviere', rose: 'regates', cyber: 'motos', desert: 'plage', glace: 'voiles', plat: 'pierre', peche: 'casquettes', porcelaine: 'fenetre', matin: 'phare', cafe: 'pierre', gourmand: 'perroquets', blockbuster: 'motos', thriller: 'statue', matrice: 'fenetre', western: 'plage', drame: 'epave', scifi: 'avion', romance: 'regates', dore: 'ferme', portrait: 'casquettes', verte: 'maisons', tungstene: 'ile', jetable: 'casquettes', instantane: 'voilier', lagon: 'plage', automne: 'riviere', printemps: 'fenetre', orage: 'cote', crepuscule: 'voiles', neonville: 'motos', lampadaire: 'maisons', club: 'casquettes', argent: 'phare', encre: 'cote', charbon: 'epave', selenium: 'riviere', decolore: 'pierre', acide: 'perroquets', lavande: 'regates', menthe: 'plage', rouille: 'ferme' };
const PHOTO_EFFET = { choc: 'motos', eclair: 'ile', brise: 'avion', gerbe: 'motos', vitesse: 'motos', alerte: 'statue', secousse: 'motos', pulse: 'motos', glitch: 'casquettes', rvb: 'cote', vhs: 'casquettes', miroir: 'phare', kaleido: 'fenetre', onde: 'ile', oeil: 'pierre', flash: 'avion', strobe: 'avion', vieux: 'maisons', neon: 'motos', bd: 'casquettes', lueur: 'cote', radial: 'motos', fuite: 'ferme', neige: 'maisons', etincelles: 'ile', cinema: 'epave', negatif: 'voilier', pluie: 'ile', super8: 'casquettes', camescope: 'casquettes', nocturne: 'ile', thermique: 'statue', croquis: 'statue', gravure: 'phare', journal: 'casquettes', popart: 'casquettes', duo: 'statue', pochoir: 'statue', miroirv: 'voilier', brume: 'riviere', petales: 'fenetre', feu: 'motos', projecteur: 'statue', rayons: 'riviere', halation: 'cote', miniature: 'maisons', rouge: 'fenetre' };
const photos = new Map(), rendus = new Map();
export const photo = (nom) => { if (!photos.has(nom)) photos.set(nom, (async () => { const i = new Image(); i.src = new URL(`../exemples/${nom}.webp`, import.meta.url).href; await i.decode(); const c = h('canvas', { width: 240, height: 240 }); c.getContext('2d').drawImage(i, 0, 0, 240, 240); return c; })().catch((e) => { photos.delete(nom); throw e; })); return photos.get(nom); };
/** Vignette d'un filtre, d'un effet ou d'une transition. Calculée une fois, quand elle devient visible, puis gardée. */
function illustration(cle, nom, clip, transition, vers, bouge, relief) {
  let c = rendus.get(cle); if (c) return c;
  c = h('canvas', { width: 180, height: 180 }); rendus.set(cle, c);
  return quandVu(c, () => Promise.all([photo(nom), vers && photo(vers), relief && relief()]).then(([a, b, r]) => plusTard(() => { try { c.getContext('2d').drawImage(exemple(a, clip, transition, b, bouge ? meilleurInstant(a, clip) : undefined, r), 0, 0, 180, 180); reveler(c); } catch (e) { console.warn('Illustration', cle, e); } })).catch((e) => { rendus.delete(cle); console.warn('Illustration', nom, e); }));
}
export const vignetteFiltre = (v) => v && illustration(`f-${v}`, PHOTO_FILTRE[v] ?? 'cote', { filtre: { nom: v, force: 1 } });
export const vignetteEffet = (v) => v && illustration(`e-${v}`, PHOTO_EFFET[v] ?? 'perroquets', { effets: [{ nom: v, force: 0.8 }] }, undefined, undefined, QUI_BOUGENT.has(v));
// Ces effets vont et viennent : leur vignette montre l'instant où on les voit le mieux
const QUI_BOUGENT = new Set(['choc', 'eclair', 'brise', 'gerbe', 'vitesse', 'alerte', 'secousse', 'pulse', 'epaule', 'zoomlent', 'bascule', 'rebondit', 'flash', 'strobe', 'fuite', 'glitch', 'double']);
function meilleurInstant(image, clip) {
  const p = h('canvas', { width: 32, height: 32 }), x = p.getContext('2d', { willReadFrequently: true }), lire = (s) => { x.drawImage(s, 0, 0, 32, 32); return x.getImageData(0, 0, 32, 32).data; }, base = lire(image); let mieux = 0.3, max = 0;
  for (const t of [0.02, 0.09, 0.17, 0.26, 0.4, 0.55, 0.75, 0.95]) { const d = lire(exemple(image, clip, null, null, t)); let s = 0; for (let i = 0; i < d.length; i += 4) s += Math.abs(d[i] - base[i]) + Math.abs(d[i + 1] - base[i + 1]); if (s > max) { max = s; mieux = t; } }
  return mieux;
}
// Relief de la photo d'exemple, mesuré à l'avance : la vignette « Ultra réaliste » montre le vrai résultat sans télécharger le réseau
let relief; const reliefExemple = () => (relief ??= (async () => {
  const i = new Image(); i.src = new URL('../exemples/riviere-relief.webp', import.meta.url).href; await Promise.all([i.decode(), chargerMatieres()]); const n = 160, lire = (s, k) => { const x = h('canvas', { width: k, height: k }).getContext('2d', { willReadFrequently: true }); x.drawImage(s, 0, 0, k, k); return x.getImageData(0, 0, k, k).data; }, g = lire(i, n);
  const D = Uint16Array.from({ length: n * n }, (_, k) => g[k * 4] * 257), t = Float32Array.from(D, (v) => v / 65535).sort(); return { s: 0, k: 0, u: 0, z: { id: 'exemple', de: 0, a: Infinity, T: [0], D: [D], I: [new Uint8Array(lire(await photo('riviere'), 128))], E: [1], bas: [t[Math.floor(n * n * 0.01)]], haut: [t[Math.floor(n * n * 0.995)]], coupes: [0], l: n, h: n, rl: 128, rh: 128, hud: null } };
})().catch((e) => { relief = null; throw e; }));
export const vignetteRendu = (v) => v && illustration(`r-${v}`, 'riviere', { rendu: { ...reglagesRendu(v), agrandir: false } }, undefined, undefined, false, RENDUS[v].reel > 0 && reliefExemple);
export const vignetteTransition = (v) => v && illustration(`t-${v}`, 'perroquets', {}, v, 'cote');
let mini, miniToile;
/** Le petit dessinateur des vignettes, partagé : un seul pour toute l'appli. */
export function petitMoteur(l, H) { if (!mini || mini.gl.isContextLost()) { miniToile = document.createElement('canvas'); mini = new Moteur(miniToile); } mini.taille(l, H); return mini; }
/** Rend une petite image avec un traitement donné, pour voir l'effet avant de choisir. */
export function exemple(image, clip, transition, vers = image, t = transition ? 0.96 : 0.3, relief = null) {
  petitMoteur(image.width, image.height); mini.source = mini.envoyer(mini.source, image); mini.source2 = mini.envoyer(mini.source2, vers ?? image);
  const img = { tex: mini.source, l: image.width, h: image.height, relief }, img2 = { ...img, tex: mini.source2 }, p = P.nouveauProjet();
  p.principale = [P.nouveauClip('image', { a: 1, ...clip })];
  if (transition) { p.principale[0].transition = { nom: transition, duree: 0.8 }; p.principale.push(P.nouveauClip('image', { a: 1 })); }
  P.enchainer(p); mini.rendre(p, t, (c) => (c === p.principale[1] ? img2 : img));
  return miniToile;
}

// ---------- Textes ----------
/** Petite image d'un ou plusieurs textes, avec leurs polices. calques : [texte, style, x, y, taille]. Un seul texte est agrandi pour remplir. */
export function vignetteTexte(calques, { l = 200, h: H = 120, remplir = false } = {}) {
  const c = h('canvas', { width: l, height: H });
  return quandVu(c, async () => {
    await Promise.all(calques.map(([, s]) => chargerPolice(s.police ?? TEXTE_BASE.police)));
    plusTard(() => {
      const x = c.getContext('2d'), u = H * 1.4, l0 = calques.map(([texte, s, px = 0, py = 0, taille = 0.11]) => ({ t: dessinerTexte({ ...TEXTE_BASE, taille: remplir ? 0.5 : taille, ...s, texte }, remplir ? H : u, remplir ? 4000 : u * 1.78, remplir ? H : u), x: remplir ? 0 : px * u * 1.78, y: remplir ? 0 : py * u }));
      // Tout le groupe de textes remplit la vignette, en gardant ses proportions
      const bord = (f, k, i, s) => f(...l0.map((q) => q[k] + (s * (q.t.visible ?? q.t.utile)[i]) / 2)), g = bord(Math.min, 'x', 0, -1), d = bord(Math.max, 'x', 0, 1), h0 = bord(Math.min, 'y', 1, -1), b = bord(Math.max, 'y', 1, 1), k = Math.min((l * 0.88) / (d - g), (H * 0.82) / (b - h0), 1.6);
      for (const { t, x: tx, y: ty } of l0) { x.drawImage(t, l / 2 + (tx - (g + d) / 2) * k - (t.width * k) / 2, H / 2 + (ty - (h0 + b) / 2) * k - (t.height * k) / 2, t.width * k, t.height * k); t.width = 1; }
      reveler(c);
    });
  });
}

// ---------- Vignettes animées ----------
/** Téléphone posé, panneau resté ouvert : les vignettes animées s'arrêtent jusqu'au prochain contact. */
export const assoupi = () => TACTILE && !enMain(15000);
const vivantes = new Set(); let horloge = 0;
function battre() {
  horloge = 0; if (!vivantes.size) return; const t = performance.now() / 1000;
  for (const v of vivantes) { if (!v.c.isConnected) { if (v.vu) vivantes.delete(v); continue; } v.vu = true; if (v.visible && !document.hidden && !assoupi()) dessinerVivante(v, t); }
  horloge = setTimeout(() => requestAnimationFrame(battre), assoupi() ? 300 : 55);
}
const oeil2 = new IntersectionObserver((l) => { for (const e of l) if (e.target.vivante) e.target.vivante.visible = e.isIntersecting; }, { rootMargin: '40px' });
function dessinerVivante(v, t) {
  const { c, clip } = v, x = c.getContext('2d'), l = c.width, H = c.height, d = P.dureeClip(clip), local = (t - v.t0) % d, e = P.apparence(clip, local); let im = v.image;
  if (clip.genre === 'texte') im = v.tmp = dessinerTexte(clip, H, l * 3, H, etatTexte(clip, local), v.tmp);
  x.clearRect(0, 0, l, H); if (!im || e.opacite <= 0) return; const q = clip.genre === 'texte' ? 1 : (H * 0.62) / im.height, w = im.width * q, hh = im.height * q;
  x.save(); x.translate(l * (0.5 + e.x * 0.8), H * (0.5 + e.y * 0.8)); x.rotate((e.rot * Math.PI) / 180); x.globalAlpha = Math.min(1, e.opacite) * (1 - 0.6 * Math.min(1, e.flou)); x.scale(e.echelle * e.ex, e.echelle * e.ey);
  if (e.volet[0] < 1 || e.volet[1] < 1) { x.beginPath(); x.rect(-w / 2, -hh / 2, w * e.volet[0], hh * e.volet[1]); x.clip(); }
  x.drawImage(im, -w / 2, -hh / 2, w, hh); x.restore();
}
/** Vignette qui joue une animation en boucle. k : 'animE', 'animS' ou 'animB'. */
export function vignetteAnimation(k, nom, modele) {
  if (!nom) return null; const texte = modele.genre === 'texte', c = h('canvas', { width: 150, height: 96 }), duree = k === 'animB' ? 1.2 : 0.8, { animE, animS, animB, cles, forme, ...style } = modele;
  const clip = P.nouveauClip(texte ? 'texte' : 'image', { ...(texte ? { ...style, id: undefined, texte: 'Texte', taille: Math.min(0.36, 0.36), mots: undefined, espacement: 0, courbure: 0, bulle: null, boite: null } : {}), de: 0, a: k === 'animB' ? 4.8 : 1.7, vitesse: 1, courbe: null, x: 0, y: 0, echelle: 1, rot: 0, opacite: 1, [k]: { nom, duree } });
  const v = { c, clip, t0: performance.now() / 1000, visible: false }; c.vivante = v; if (!texte) photo('casquettes').then((i) => { v.image = i; }); else chargerPolice(clip.police);
  vivantes.add(v); oeil2.observe(c); horloge ||= setTimeout(() => requestAnimationFrame(battre), 30); return c;
}

// ---------- Grilles ----------
/** Grille de choix. groupe : nom sous lequel les favoris sont gardés ; sans lui, pas d'étoile. */
export function grille(options, choisi, change, dessin, classe = '', groupe = null) {
  const d = h(`div.grille${classe ? `.${classe}` : ''}`);
  for (const [v, nom] of options) d.append(tuile(h('button.choisir', { type: 'button', 'aria-pressed': String(v === choisi), onclick: (e) => { for (const b of d.querySelectorAll('.choisir')) b.setAttribute('aria-pressed', String(b === e.currentTarget)); change(v); } }, dessin?.(v) || h('span.rien', {}, icone('fermer')), h('span', {}, nom)), groupe, v, nom));
  return d;
}
const derniere = new Map();
/** Grille rangée par familles, avec recherche et favoris. liste : [id, nom, famille]. */
export function parFamille(cle, liste, choisi, change, dessin, { aucun, classe, groupe = cle } = {}) {
  const noms = [...new Set(liste.map((x) => x[2]).filter(Boolean))], z = h('div'), rien = aucun ? [[null, aucun]] : [];
  const poser = (l, vide) => { z.replaceChildren(l.length ? grille(l, choisi, (v) => { choisi = v; change(v); }, dessin, classe, groupe) : h('p.aide', {}, vide)); };
  const montrer = (f) => { derniere.set(cle, f); poser(f === 'Tout' ? [...rien, ...liste] : f === 'Favoris' ? favorisParmi(groupe, liste) : [...rien, ...liste.filter((x) => x[2] === f)], VIDE); };
  const f0 = derniere.get(cle), f = f0 === 'Favoris' || noms.includes(f0) ? f0 : 'Tout'; montrer(f);
  return h('div.par-famille', {}, familles(['Tout', ...noms], f, montrer, (q) => poser(chercher(q, liste), RIEN)), z);
}
