// Mouvement des arbres : les feuilles ajoutées par le rendu réaliste doivent rester collées à l'arbre, qui ne bouge pas comme le sol.
import { ajusterCamera } from './sol.js';
import { personnageA, solA, echelle } from './personnage.js';
const lineaire = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const borner = (v, a, b) => Math.min(b, Math.max(a, v));
/** Vrai si la couleur (0 à 255) est celle d'un feuillage. */
export function feuillage(r, v, b) {
  const R = lineaire[r], V = lineaire[v], B = lineaire[b], l = Math.cbrt(0.4122214708 * R + 0.5363325363 * V + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * V + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * V + 0.6299787005 * B);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s, h = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; return h > 80 && h < 200 && Math.hypot(x, y) > 0.03;
}
/** Pour chaque image, le mouvement de la caméra calé d'abord sur les arbres. z : relief d'un passage ; P : points suivis image par image (voir correspondances). */
export function suivreArbres(z, P) {
  const n = z.T.length, aire = (l, h, x, y) => borner(Math.floor((y + 0.5) * h), 0, h - 1) * l + borner(Math.floor((x + 0.5) * l), 0, l - 1); let k = 0; if (!n) return [];
  const mesure = (i) => { const [bas, haut] = echelle(z, i), D = z.D[i], e = z.E[i] / 65535, q = 1 / (haut - bas); return (x, y) => (D[aire(z.l, z.h, x, y)] * e - bas) * q; };
  return P.map((p, f) => {
    const t = z.sol.T[f]; while (k + 1 < n && z.T[k + 1] <= t) k++; const m = Math.min(k + 1, n - 1), u = m > k ? borner((t - z.T[k]) / (z.T[m] - z.T[k]), 0, 1) : 0, pres = u > 0.5 ? m : k, a = mesure(k), b = mesure(m), qui = personnageA(z, pres)?.m, plan = solA(z, pres), I = z.I[pres], G = [], d = [], w = [];
    for (let i = 0; i < p.length; i += 4) {
      const x = p[i], y = p[i + 1]; if (z.hud && z.hud.d[aire(z.hud.l, z.hud.h, x, y)] > 12) continue; if (qui && qui[aire(z.l, z.h, x, y)] > 90) continue;
      const o = aire(z.rl, z.rh, x, y) * 4, r = Math.max(0, a(x, y) * (1 - u) + b(x, y) * u), s = plan[0] * x + plan[1] * y + plan[2], haut = s < 0 || (r - s) / (r + 0.02) > 0.3; G.push(x, y, p[i + 2], p[i + 3]); d.push(r); w.push(haut && feuillage(I[o], I[o + 1], I[o + 2]) ? 1 : 0.02);
    }
    return ajusterCamera(G, d, w);
  });
}
