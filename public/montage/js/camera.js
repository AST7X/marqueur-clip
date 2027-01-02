// Retrouve la caméra du joueur (« facecam ») dans une vidéo de jeu : un visage qui reste au même endroit, puis le bord du cadre autour de lui.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { ouvrirEntree, garder } from './medias.js';

const L = 1280, PETIT = 480, VUES = 14;
let outil;
/** Outil qui repère les visages (MediaPipe, sur l'appareil), chargé à la première utilisation. */
const charger = () => (outil ??= (async () => {
  const { FaceDetector } = await import('../vendor/detourage/vision.js'), ici = new URL('../vendor/detourage/', import.meta.url).href;
  return FaceDetector.createFromOptions({ wasmLoaderPath: `${ici}vision_wasm_internal.js`, wasmBinaryPath: `${ici}vision_wasm_internal.wasm` }, { baseOptions: { modelAssetPath: `${ici}visage.tflite`, delegate: 'CPU' }, runningMode: 'IMAGE', minDetectionConfidence: 0.35 });
})().catch((e) => { outil = null; throw e; }));

/** Morceaux carrés à regarder un par un : un visage de caméra est trop petit pour être vu dans l'image entière. En points d'une image l × h. */
export function morceaux(l, h) {
  const r = []; for (const c of [0.34, 0.55].map((k) => Math.round(Math.max(l, h) * k))) { const n = (d) => Math.max(1, Math.ceil((d - c) / (c * 0.62)) + 1), nx = n(l), ny = n(h); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) r.push([nx > 1 ? Math.round((i * Math.max(0, l - c)) / (nx - 1)) : 0, ny > 1 ? Math.round((j * Math.max(0, h - c)) / (ny - 1)) : 0, c]); } return r;
}
/** Le visage qui reste en place d'une image à l'autre. vues : pour chaque image, [{ x, y, l, note }] (centre et largeur, en fractions de la largeur). Un personnage du jeu, lui, va et vient. */
export function visageFixe(vues) {
  let mieux = null; for (const graine of vues.flat()) {
    const l = []; for (const v of vues) { let q = null; for (const f of v) { const d = Math.hypot(f.x - graine.x, f.y - graine.y); if (d < Math.max(0.03, graine.l * 0.7) && f.l > graine.l * 0.6 && f.l < graine.l * 1.65 && (!q || f.note > q.note)) q = f; } if (q) l.push(q); }
    const note = l.reduce((s, q) => s + q.note, 0); if (note > (mieux?.note ?? 0)) mieux = { l, note };
  }
  if (!mieux || mieux.l.length < Math.max(3, vues.length * 0.45)) return null; const milieu = (k) => mieux.l.map((q) => q[k]).sort((a, b) => a - b)[mieux.l.length >> 1]; return { x: milieu('x'), y: milieu('y'), l: milieu('l'), note: milieu('note'), part: mieux.l.length / vues.length };
}
/** Le cadre de la caméra autour d'un visage : quatre bords droits, toujours au même endroit, avec le jeu qui bouge derrière. vues : images en gris de l × h points. v : centre et largeur du visage, en points. */
export function cadreAutour(vues, l, h, v) {
  const N = l * h, X = new Float32Array(N), Y = new Float32Array(N), A = new Float32Array(N), n = vues.length;
  for (let o = 0; o < N; o++) { let s = 0, s2 = 0, dx = 0, dy = 0; const x = o % l; for (const g of vues) { const a = g[o]; s += a; s2 += a * a; if (x) dx += Math.abs(a - g[o - 1]); if (o >= l) dy += Math.abs(a - g[o - l]); } X[o] = dx / n; Y[o] = dy / n; A[o] = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)); }
  // Une ligne compte là où elle ressort de ce qui l'entoure, et davantage si ça bouge plus dehors que dedans
  const ligne = (G, o, pas, dehors) => { const g = G[o]; if (g < 5) return 0; let autour = 0; for (const d of [-3, -2, 2, 3]) autour = Math.max(autour, G[o + d * pas] ?? 0); const net = Math.max(0, Math.min(1, (g / (autour + 2) - 0.8) / 0.7)), bouge = Math.max(-1, Math.min(1, ((A[o + (dehors < 0 ? -4 : 3) * pas] ?? 0) - (A[o + (dehors < 0 ? 3 : -4) * pas] ?? 0)) / 12)); return net * 0.75 + (net > 0.3 ? 0.25 * bouge : 0); };
  /** Note de chaque ligne candidate, en sommes cumulées pour lire n'importe quel morceau d'un coup. */
  const candidats = (vertical, de, a, dehors, f0, f1) => {
    const long = vertical ? h : l, large = vertical ? l : h, r = []; de = Math.max(0, Math.round(de)); a = Math.min(large, Math.round(a));
    for (let p = de; p <= a; p++) {
      if (p === 0 || p === large) { if ((dehors < 0) === (p === 0)) r.push({ p, bord: true }); continue; } if (p < 4 || p > large - 4) continue;
      const c = new Float32Array(long + 1); for (let q = 0; q < long; q++) c[q + 1] = c[q] + (vertical ? ligne(X, q * l + p, 1, dehors) : ligne(Y, p * l + q, l, dehors)); const m = (c[f1] - c[f0]) / (f1 - f0); if (m > 0.3) r.push({ p, c, m });
    } return r.sort((x, y) => (y.bord ? 9 : y.m) - (x.bord ? 9 : x.m)).slice(0, 14);
  };
  const lire = (c, a, b) => (c.bord ? 0.62 : (c.c[b] - c.c[a]) / (b - a)), w = v.l, bor = (x, m) => Math.max(0, Math.min(m, Math.round(x))), fy0 = bor(v.y - w * 0.6, h - 2), fy1 = bor(v.y + w * 0.6, h), fx0 = bor(v.x - w * 0.5, l - 2), fx1 = bor(v.x + w * 0.5, l);
  const G = candidats(true, v.x - w * 5, v.x - w * 0.55, -1, fy0, fy1), D = candidats(true, v.x + w * 0.55, v.x + w * 5, 1, fy0, fy1), H = candidats(false, v.y - w * 3.5, v.y - w * 0.55, -1, fx0, fx1), B = candidats(false, v.y + w * 0.55, v.y + w * 4, 1, fx0, fx1); let mieux = null;
  for (const g of G) for (const d of D) for (const t of H) for (const b of B) {
    const L = d.p - g.p, T = b.p - t.p, f = L / T; if (f < 0.6 || f > 2.3 || L > l * 0.6 || (g.bord && d.bord) || (t.bord && b.bord && L > l * 0.45)) continue;
    const q = [lire(g, t.p, b.p), lire(d, t.p, b.p), lire(t, g.p, d.p), lire(b, g.p, d.p)], bas = Math.min(...q), note = q.reduce((x, y) => x + y) / 4 + bas * 0.5 + 0.04 * Math.log2((L * T) / (w * w)) + (Math.min(Math.abs(f - 16 / 9), Math.abs(f - 4 / 3), Math.abs(f - 1)) < 0.05 ? 0.03 : 0); if (bas > 0.3 && note > (mieux?.note ?? 0)) mieux = { note, bas, x: g.p, y: t.p, l: L, h: T };
  }
  return mieux && mieux.note > 0.62 ? mieux : null;
}

/** Image en gris réduite à pl × ph, chaque point étant la moyenne de ceux qu'il remplace. Faite ici : chaque navigateur réduit à sa façon, et un bord fin s'y perd. */
export function reduire(d, l, h, pl, ph) {
  const poids = (n, m) => Array.from({ length: m }, (_, i) => { const a = (i * n) / m, b = ((i + 1) * n) / m, r = []; for (let q = Math.floor(a); q < b && q < n; q++) r.push([q, (Math.min(b, q + 1) - Math.max(a, q)) / (b - a)]); return r; }), px = poids(l, pl), py = poids(h, ph), t = new Float32Array(pl * h), r = new Uint8Array(pl * ph);
  for (let y = 0; y < h; y++) for (let i = 0; i < pl; i++) { let s = 0; for (const [q, w] of px[i]) { const o = (y * l + q) * 4; s += w * (d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11); } t[y * pl + i] = s; }
  for (let j = 0; j < ph; j++) for (let i = 0; i < pl; i++) { let s = 0; for (const [q, w] of py[j]) s += w * t[q * pl + i]; r[j * pl + i] = Math.round(s); } return r;
}

/** Cherche la caméra dans le fichier m : { x, y, l, h, sur } en fractions de l'image (coin en haut à gauche), ou null s'il n'y en a pas. Le résultat est gardé avec le fichier. */
export async function trouverCamera(m, { suivi = () => {}, signal } = {}) {
  if (m.camera !== undefined) return m.camera; if (m.genre !== 'video') return null; const o = await charger();
  const k = L / Math.max(m.largeur, m.hauteur), W = Math.round(m.largeur * Math.min(1, k)), H = Math.round(m.hauteur * Math.min(1, k)), kp = PETIT / Math.max(W, H), pl = Math.round(W * kp), ph = Math.round(H * kp), toile = (l, h) => { const c = document.createElement('canvas'); c.width = l; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const [c, x] = toile(W, H), [t, z] = toile(256, 256), coins = morceaux(W, H), vues = [], grises = [], e = ouvrirEntree(m, true), n = Math.max(6, Math.min(VUES, Math.round(m.duree * 6)));
  try {
    const s = new MB.VideoSampleSink(await e.getPrimaryVideoTrack()); let i = 0;
    for await (const q of s.samplesAtTimestamps(Array.from({ length: n }, (_, i) => ((i + 0.5) / n) * m.duree))) {
      if (signal?.aborted) throw new Error('Arrêté'); if (q) {
        q.draw(x, 0, 0, W, H); q.close(); grises.push(reduire(x.getImageData(0, 0, W, H).data, W, H, pl, ph));
        const l = []; for (const [X, Y, C] of coins) { z.drawImage(c, X, Y, C, C, 0, 0, 256, 256); for (const { boundingBox: b, categories: [{ score }] } of o.detect(t).detections) l.push({ x: (X + ((b.originX + b.width / 2) * C) / 256) / W, y: (Y + ((b.originY + b.height / 2) * C) / 256) / W, l: (b.width * C) / 256 / W, note: score }); } vues.push(l);
      }
      suivi(++i / n); await new Promise((r) => setTimeout(r));
    }
  } finally { e.dispose(); }
  const v = visageFixe(vues); let r = null; if (v && v.l < 0.3 && v.note > 0.6) {
    const q = cadreAutour(grises, pl, ph, { x: v.x * pl, y: v.y * pl, l: v.l * pl });
    if (q) r = { x: q.x / pl, y: q.y / ph, l: q.l / pl, h: q.h / ph, sur: true }; else if (v.note > 0.72 && v.part > 0.6) { // caméra détourée ou ronde : pas de cadre à trouver. La tête d'un personnage du jeu, elle, est toujours moins sûre
      const R = W / H, l = Math.min(0.6, v.l * 2.8), h = Math.min(0.9, l * R * 0.8); r = { x: Math.max(0, Math.min(1 - l, v.x - l / 2)), y: Math.max(0, Math.min(1 - h, v.y * R - h * 0.45)), l, h, sur: false }; }
    if (r) Object.assign(r, { vx: v.x, vy: v.y * (W / H) });
  }
  c.width = t.width = 1; m.camera = r; garder(m); return r;
}
