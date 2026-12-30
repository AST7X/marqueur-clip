// Analyses d'une vidéo : stabilisation, suivi d'un objet, changements de plan, recadrage qui suit la personne.
import * as MB from '../vendor/mediabunny.js';
import { ouvrirEntree, garder } from './medias.js';
import { pyramide, aligner, chercher, lisser } from './stabilisation.js';
import { masquePersonne, chargerDetourage } from './detourage.js';
import { borner } from './projet.js';

export class Arret extends Error {}
/** Parcourt les images d'un passage en petit : fn(toile, temps). Prend la version légère du fichier quand elle existe. */
export async function parcourir(m, de, a, cote, fn, { ips = 30, suivi, signal, gris = true } = {}) {
  const e = ouvrirEntree(m, true), v = await e.getPrimaryVideoTrack(), k = Math.min(1, cote / Math.max(m.largeur, m.hauteur)), l = Math.max(16, Math.round((m.largeur * k) / 2) * 2), h = Math.max(16, Math.round((m.hauteur * k) / 2) * 2);
  const toile = document.createElement('canvas'); toile.width = l; toile.height = h; const x = toile.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'medium';
  let suivante = -Infinity, pause = performance.now();
  try {
    for await (const s of new MB.VideoSampleSink(v).samples(Math.max(de, await v.getFirstTimestamp()), a + 1e-3)) {
      const t = s.timestamp; if (t < suivante) { s.close(); continue; } suivante = t + 1 / ips - 0.004;
      s.draw(x, 0, 0, l, h); s.close();
      let im = null; if (gris) { const p = x.getImageData(0, 0, l, h).data, d = new Float32Array(l * h); for (let i = 0; i < d.length; i++) d[i] = (0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2]) / 255; im = { d, l, h }; }
      if (await fn(im, Math.max(0, t), toile) === false) break;
      if (signal?.aborted) throw new Arret('Arrêté');
      if (performance.now() - pause > 60) { pause = performance.now(); suivi?.(borner((t - de) / Math.max(0.01, a - de), 0, 1)); await new Promise((r) => setTimeout(r)); }
    }
  } finally { e.dispose(); toile.width = 1; }
  return { l, h };
}

/** Mesure le chemin de la caméra sur tout le fichier et le garde avec lui. */
export async function mesurerCamera(m, suivi, signal) {
  if (m.stab) return m.stab;
  const T = [], X = [], Y = [], R = []; let avant = null, x = 0, y = 0, r = 0;
  await parcourir(m, 0, m.duree, 200, (im, t) => {
    const p = pyramide(im, 4);
    if (avant) { const q = aligner(avant, p, { tours: 7 }); if (q && q.reste < 0.09) { x += q.x / im.l; y += q.y / im.h; r += Math.atan2(q.b, 1 + q.a); } }
    avant = p; T.push(t); X.push(x); Y.push(y); R.push(r);
  }, { suivi, signal });
  if (T.length < 3) throw new Error('Cette vidéo est trop courte pour être stabilisée.');
  // Rangé à pas régulier : c'est plus simple à relire ensuite
  const de = T[0], pas = Math.max(1 / 60, (T.at(-1) - de) / (T.length - 1)), n = T.length, regulier = (v) => { let i = 0; return Float32Array.from({ length: n }, (_, k) => { const t = de + k * pas; while (i < n - 2 && T[i + 1] < t) i++; return v[i] + (v[i + 1] - v[i]) * borner((t - T[i]) / (T[i + 1] - T[i] || 1), 0, 1); }); };
  m.stab = { de, pas, x: regulier(X), y: regulier(Y), r: regulier(R) };
  garder(m);
  return m.stab;
}

/**
 * Suit ce qui se trouve dans zone = { x, y, l, h } (fractions de l'image, centre et taille) à partir de l'instant de.
 * Renvoie [{ t, x, y, echelle, rot }]. S'arrête quand l'objet est perdu.
 */
export async function suivreObjet(m, de, a, zone, suivi, signal) {
  const l = []; let modele, avant, z0, c0, etat = { a: 0, b: 0, x: 0, y: 0 }, pertes = 0, elan = [0, 0];
  const { l: L, h: H } = await parcourir(m, de, a, 480, (im, t) => {
    const p = pyramide(im, 4);
    if (!modele) { const X = zone.x * im.l, Y = zone.y * im.h, rl = Math.max(9, (zone.l * im.l) / 2), rh = Math.max(9, (zone.h * im.h) / 2); modele = p; c0 = [X, Y]; z0 = [X - rl, Y - rh, X + rl, Y + rh]; avant = p; l.push({ t, x: zone.x, y: zone.y, echelle: 1, rot: 0 }); return; }
    // D'une image à l'autre, puis recalé sur l'image de départ pour ne pas dériver
    const s = Math.hypot(1 + etat.a, etat.b), cx = c0[0] + etat.x, cy = c0[1] + etat.y, zone1 = [cx + (z0[0] - c0[0]) * s, cy + (z0[1] - c0[1]) * s, cx + (z0[2] - c0[0]) * s, cy + (z0[3] - c0[1]) * s], la = chercher(avant, p, zone1, elan), pas = aligner(avant, p, { zone: zone1, tours: 10, centre: true, haut: la.n, depart: { a: 0, b: 0, x: la.x, y: la.y } });
    if (!pas || pas.reste > 0.16 || Math.hypot(pas.x - la.x, pas.y - la.y) > 3 * 2 ** la.n + 2) { if (++pertes > 4) return false; return; }
    const u = 1 + pas.a, w = pas.b, e = { a: (1 + etat.a) * u - etat.b * w - 1, b: (1 + etat.a) * w + etat.b * u, x: etat.x + pas.x, y: etat.y + pas.y };
    const juste = aligner(modele, p, { zone: z0, depart: e, tours: 6, centre: true, haut: 1 }); etat = juste && juste.reste < 0.07 && Math.hypot(juste.x - e.x, juste.y - e.y) < 0.02 * im.l && Math.abs(juste.a - e.a) < 0.15 ? juste : e;
    const X = c0[0] + etat.x, Y = c0[1] + etat.y; if (X < -20 || Y < -20 || X > im.l + 20 || Y > im.h + 20) return false;
    elan = [pas.x, pas.y]; pertes = 0; avant = p; l.push({ t, x: X / im.l, y: Y / im.h, echelle: Math.hypot(1 + etat.a, etat.b), rot: (Math.atan2(etat.b, 1 + etat.a) * 180) / Math.PI });
  }, { suivi, signal });
  if (l.length > 6) for (const k of ['x', 'y', 'echelle', 'rot']) { const v = lisser(Float32Array.from(l, (q) => q[k]), 1.1); l.forEach((q, i) => { q[k] = v[i]; }); }
  return l;
}

/** Instants où l'image change complètement (changements de plan). */
export async function trouverPlans(m, de, a, suivi, signal) {
  const D = [], T = []; let avant = null;
  await parcourir(m, de, a, 64, (im, t, toile) => {
    const p = toile.getContext('2d').getImageData(0, 0, im.l, im.h).data, h = new Float32Array(48); for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) h[k * 16 + (p[i + k] >> 4)]++;
    let d = 0; if (avant) { let e = 0; for (let i = 0; i < im.d.length; i++) e += Math.abs(im.d[i] - avant.d[i]); let g = 0; for (let i = 0; i < 48; i++) g += Math.abs(h[i] - avant.h[i]); d = e / im.d.length + (g / (im.d.length * 6)) * 0.6; }
    D.push(d); T.push(t); avant = { d: im.d, h };
  }, { ips: 60, suivi, signal });
  const l = [];
  for (let i = 1; i < D.length; i++) { const autour = D.slice(Math.max(1, i - 8), i + 9).filter((_, k) => k !== Math.min(8, i - 1)), moy = autour.reduce((s, v) => s + v, 0) / Math.max(1, autour.length); if (D[i] > 0.14 && D[i] > moy * 2.8 && (!l.length || T[i] - l.at(-1) > 0.35) && T[i] - de > 0.2 && a - T[i] > 0.2) l.push(T[i]); }
  return l;
}

/** Position de la personne dans l'image au fil du temps : [{ t, x, y }] (centre, fractions), lissée. */
export async function suivrePersonne(m, de, a, suivi, signal) {
  await chargerDetourage(); const l = [];
  await parcourir(m, de, a, 256, (_, t, toile) => {
    const k = masquePersonne(toile).getContext('2d').getImageData(0, 0, 256, 256).data; let s = 0, x = 0, y = 0, haut = 256;
    for (let j = 0; j < 256; j += 2) { let ligne = 0; for (let i = 0; i < 256; i += 2) { const v = k[(j * 256 + i) * 4]; if (v > 140) { const w = 1 + (1 - j / 256); s += w; x += i * w; y += j * w; ligne++; } } if (ligne > 3 && haut === 256) haut = j; }
    if (s > 120) l.push({ t, x: x / s / 256, y: (y / s * 0.55 + haut * 0.45) / 256 });
  }, { ips: 5, suivi, signal, gris: false });
  if (l.length > 3) for (const k of ['x', 'y']) { const v = lisser(Float32Array.from(l, (q) => q[k]), 3); l.forEach((q, i) => { q[k] = v[i]; }); }
  return l;
}
