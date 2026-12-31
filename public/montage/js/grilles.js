// Calculs sur de petites images et des grilles de nombres. Marche dans la page et dans un ouvrier.
import { borner } from './projet.js';

/** Toile hors écran quand le navigateur sait le faire, sinon toile ordinaire. */
export const toileDe = (l, h) => { if (globalThis.OffscreenCanvas) return new OffscreenCanvas(l, h); const c = document.createElement('canvas'); c.width = l; c.height = h; return c; };
export const pinceau = (l, h) => { const g = toileDe(l, h).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return g; };
/** Agrandit ou réduit une grille de nombres. */
export function reduire(d, l, h, L, H) {
  const r = new Float32Array(L * H), kx = l / L, ky = h / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    let s = 0; for (const oy of [0.25, 0.75]) for (const ox of [0.25, 0.75]) {
      const X = borner((x + ox) * kx - 0.5, 0, l - 1), Y = borner((y + oy) * ky - 0.5, 0, h - 1), i = Math.min(l - 2, X | 0), j = Math.min(h - 2, Y | 0), u = X - i, v = Y - j, o = j * l + i;
      s += (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + l] * (1 - u) + d[o + l + 1] * u) * v;
    } r[y * L + x] = s / 4;
  }
  return r;
}
const elargir = (b, l, h, r, max = true) => { // disque approché par deux passages
  const f = max ? Math.max : Math.min; let a = b;
  for (const [dx, dy] of [[1, 0], [0, 1]]) { const c = new Uint8Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { let v = a[y * l + x]; for (let k = -r; k <= r; k++) { const X = x + dx * k, Y = y + dy * k; if (X >= 0 && Y >= 0 && X < l && Y < h) v = f(v, a[Y * l + X]); } c[y * l + x] = v; } a = c; }
  return a;
};
/** Zones de l'image dont les contours ne bougent jamais : c'est l'affichage du jeu. Renvoie un masque 0-255, ou null. */
export function zonesFixes(vues, l, h) {
  if (vues.length < 6) return null; const n = vues.length, m = n >> 1, b = new Uint8Array(l * h), vx = new Float32Array(n), vy = new Float32Array(n); let mouvement = 0;
  for (let i = 0; i < l * h; i += 7) { let a = 1, z = 0; for (const v of vues) { a = Math.min(a, v[i]); z = Math.max(z, v[i]); } mouvement += z - a; } if (mouvement / (l * h / 7) < 0.12) return null; // plan fixe : impossible de savoir
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < l - 1; x++) { const o = y * l + x; for (let k = 0; k < n; k++) { const v = vues[k]; vx[k] = v[o + 1] - v[o]; vy[k] = v[o + l] - v[o]; } vx.sort(); vy.sort(); if (Math.hypot(vx[m], vy[m]) > 0.035) b[o] = 1; }
  const f = elargir(elargir(b, l, h, 5), l, h, 5, false), vu = new Uint8Array(l * h), r = new Uint8Array(l * h), pile = [];
  const remplir = (d, test) => { pile.length = 0; pile.push(d); vu[d] = 1; const z = []; while (pile.length) { const o = pile.pop(), x = o % l; z.push(o); for (const q of [x > 0 ? o - 1 : -1, x < l - 1 ? o + 1 : -1, o - l, o + l]) if (q >= 0 && q < l * h && !vu[q] && test(q)) { vu[q] = 1; pile.push(q); } } return z; };
  for (let i = 0; i < l * h; i++) if (f[i] && !vu[i]) { const z = remplir(i, (q) => f[q]); if (z.length > 14) for (const o of z) r[o] = 1; }
  vu.fill(0); for (let i = 0; i < l * h; i++) { const x = i % l; if ((x && x < l - 1 && i >= l && i < l * (h - 1)) || r[i] || vu[i]) continue; remplir(i, (q) => !r[q]); }
  const g = new Uint8Array(l * h); let part = 0; for (let i = 0; i < l * h; i++) if (r[i] || !vu[i]) { g[i] = 1; part++; } // l'intérieur des cadres compte aussi
  if (!part || part / (l * h) > 0.4) return null;
  let a = Float32Array.from(elargir(g, l, h, 2)); for (const [dx, dy] of [[1, 0], [0, 1], [1, 0], [0, 1]]) { const c = new Float32Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { let s = 0; for (let k = -1; k <= 1; k++) s += a[borner(y + dy * k, 0, h - 1) * l + borner(x + dx * k, 0, l - 1)]; c[y * l + x] = s / 3; } a = c; }
  return Uint8Array.from(a, (v) => v * 255);
}
