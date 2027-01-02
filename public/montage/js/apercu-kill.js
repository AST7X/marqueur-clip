// Les effets de kill montrés pour de vrai : quelques images autour du premier kill, rejouées en petit avec chaque ambiance.
import * as P from './projet.js';
import { h } from './ui.js';
import { enMain } from './allure.js';
import { instantanes } from './parcours.js';
import { petitMoteur, photo } from './vignettes.js';
import { AMBIANCES, elements } from './effets-kills.js';
import { courbeRalenti } from './plan-montage.js';
import { poserElements } from './montage-auto.js';
import { chargerPolicesDe } from './polices.js';

const CALME = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)'), N = 224, PAS = 1 / 15, AVANT = 0.4, LONG = 1.9, films = new Map();
const carre = (dessiner, l, H) => { const c = h('canvas', { width: N, height: N }), k = Math.max(N / l, N / H); dessiner(c.getContext('2d'), (N - l * k) / 2, (N - H * k) / 2, l * k, H * k); return c; };
/** Images autour d'un kill : lues une fois, en petit. Sans vidéo, une photo. */
export function filmDuKill(m, t) {
  const cle = m ? `${m.id}|${t.toFixed(2)}` : '-'; if (films.has(cle)) return films.get(cle); if (films.size > 2) films.delete(films.keys().next().value);
  const f = (async () => {
    const l = []; if (m) try { const T = []; for (let x = -AVANT; x < LONG - AVANT; x += PAS) if (t + x >= 0 && t + x < m.duree) T.push(t + x); const bord = AVANT + (T[0] - t); await instantanes(m, T, (s) => l.push(carre((x, a, b, c, d) => s.draw(x, a, b, c, d), s.displayWidth, s.displayHeight))); for (let x = bord; x > PAS / 2 && l.length; x -= PAS) l.unshift(l[0]); } catch (e) { console.warn('Images du kill', e); }
    return { images: l.length ? l : [await photo('motos')], scenes: {}, toiles: {} };
  })(); films.set(cle, f); f.catch(() => films.delete(cle)); return f;
}
/** Petite scène d'une ambiance : { duree, vue (instant qui la montre le mieux), dessiner(x, t) }. */
export async function sceneKill(images, nom) {
  if (nom === 'melange') { const l = []; for (const n of ['eclair', 'brise', 'mots', 'gerbe']) l.push(await sceneKill(images, n)); return { duree: Math.min(...l.map((s) => s.duree)), vue: AVANT + 0.24, dessiner(x, t) { x.save(); x.scale(0.5, 0.5); l.forEach((s, i) => { x.setTransform(0.5, 0, 0, 0.5, (i % 2) * (N / 2), (i >> 1) * (N / 2)); s.dessiner(x, t); }); x.restore(); } }; }
  const p = P.nouveauProjet(), A = AMBIANCES[nom], r = A.ralenti, c = P.nouveauClip('image', { media: 'film', a: LONG, courbe: r ? courbeRalenti(0, LONG, [AVANT], r) : null }); p.principale = [c]; P.enchainer(p); const t0 = P.tempsFrise(c, AVANT), duree = Math.min(2.4, P.dureeClip(c));
  await poserElements(p, elements([t0], nom, { fin: duree }).filter((x) => !x.son), [N, N]); await Promise.race([chargerPolicesDe(p).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  return { duree, vue: t0 + (A.vue ?? 0.12), dessiner(x, t) { const g = petitMoteur(N, N), im = images[Math.min(images.length - 1, Math.max(0, Math.round(P.tempsSource(c, t) / PAS)))]; g.source = g.envoyer(g.source, im); g.rendre(p, t, (k) => (k === c ? { tex: g.source, l: N, h: N } : null)); x.drawImage(g.gl.canvas, 0, 0); } };
}
let joue = 0;
/** Joue une fois la scène d'une carte. Une seule carte bouge à la fois. */
function jouer(carte) {
  const n = ++joue, { scene, x } = carte; return new Promise((fini) => { let t0 = 0; const pas = (ici) => { if (!x.canvas.isConnected || n !== joue) { if (x.canvas.isConnected) scene.dessiner(x, scene.vue); return fini(false); } t0 ||= ici; const t = (ici - t0) / 1000; if (t >= scene.duree - 0.03) { scene.dessiner(x, scene.vue); return fini(true); } scene.dessiner(x, t); requestAnimationFrame(pas); }; requestAnimationFrame(pas); });
}
/** Cartes des ambiances : chacune montre son effet sur le vrai kill, à tour de rôle tant que rien n'est choisi, puis sous la souris. */
export function cartesAmbiances(m, t, choisie, choisir, lecture = () => false) {
  const film = filmDuKill(m, t), cartes = Object.entries(AMBIANCES).map(([nom, A]) => {
    const toile = h('canvas', { width: N, height: N }), carte = { nom, x: toile.getContext('2d'), scene: null }; carte.b = h('button', { type: 'button', 'aria-pressed': String(choisie === nom), onclick: () => { joue++; choisir(nom); }, onpointerenter: (e) => { if (e.pointerType === 'mouse' && carte.scene) jouer(carte); } }, toile, h('strong', {}, A.nom), h('small', {}, A.aide)); return carte;
  }), z = h('div.ambiances', { role: 'group', 'aria-label': 'Effets sur chaque kill' }, cartes.map((c) => c.b));
  film.then(async (f) => {
    for (const c of cartes) { if (!z.isConnected) return; while (z.isConnected && (lecture() || enMain(200))) await new Promise((r) => setTimeout(r, 120)); const s = f.scenes[c.nom] ??= await sceneKill(f.images, c.nom), deja = f.toiles[c.nom]; if (deja) c.x.drawImage(deja, 0, 0); else { s.dessiner(c.x, s.vue); const g = f.toiles[c.nom] = h('canvas', { width: N, height: N }); g.getContext('2d').drawImage(c.x.canvas, 0, 0); await new Promise((r) => setTimeout(r)); } c.scene = s; }
    if (CALME?.matches || choisie) return; const ecran = z.closest('#panneau') ?? document.body, vue = () => { const e = ecran.getBoundingClientRect(); return cartes.filter((c) => { const r = c.b.getBoundingClientRect(); return r.top > e.top - 40 && r.bottom < e.bottom + 40; }); };
    const vues = new Set(); let suivante; while (z.isConnected && !lecture() && (suivante = vue().find((c) => !vues.has(c)))) { vues.add(suivante); if (!(await jouer(suivante))) return; }
  }).catch((e) => console.warn('Aperçu des effets', e));
  return z;
}
