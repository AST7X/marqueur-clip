// Où est le ciel ? Dans le relief d'une image, c'est ce qui est au plus loin et qui ne se rapproche pas quand on monte vers le haut de l'image.
// Une mer ou une île vues d'en haut sont loin aussi, mais ce sont elles qui touchent le haut de l'image et elles se rapprochent dès qu'on descend : ce n'est pas du ciel.
import { trouverCiel } from './relief-vite.js';
export const COLS = 40;
const LIGNES = 45, entre = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Cherche le ciel dans un relief d (0 : à l'infini, 1 : tout près) de l × h points. vu : les points de ciel déjà reconnus dans l'image, s'il y en a. Renvoie { sur, bas } : certitude de 0 à 1, et pour chacune des COLS colonnes la hauteur (0 en haut, 1 en bas) où il s'arrête. */
export function ciel(d, l, h, vu = null) {
  // Une petite carte où chaque case est une moyenne : le bruit et les fils fins n'y sont plus
  const g = new Float32Array(COLS * LIGNES), X = (x) => Math.floor((x * l) / COLS), Y = (y) => Math.floor((y * h) / LIGNES);
  for (let y = 0; y < LIGNES; y++) for (let x = 0; x < COLS; x++) { let s = 0, n = 0; for (let j = Y(y); j < Math.max(Y(y) + 1, Y(y + 1)); j++) for (let i = X(x); i < Math.max(X(x) + 1, X(x + 1)); i++) { s += d[j * l + i]; n++; } g[y * COLS + x] = s / n; }
  const relier = (vus) => { const bas = new Float32Array(COLS); for (let x = 0; x < COLS; x++) { let a = vus[0], b = vus.at(-1); for (const v of vus) { if (v[0] <= x) a = v; else { b = v; break; } } if (b[0] < a[0]) b = a; bas[x] = a[1] + (b[1] - a[1]) * (b[0] > a[0] ? Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0]))) : 0); } return bas; };
  if (vu) { const vus = []; for (let x = 0; x < COLS; x++) { let fin = -1; for (let y = 0; y < LIGNES; y++) { let s = 0, n = 0; for (let j = Y(y); j < Math.max(Y(y) + 1, Y(y + 1)); j++) for (let i = X(x); i < Math.max(X(x) + 1, X(x + 1)); i++) { s += vu[j * l + i] ? 1 : 0; n++; } if (s > n * 0.5) fin = y; } if (fin >= 0) vus.push([x, (fin + 1) / LIGNES]); } if (vus.length > COLS * 0.12) return { sur: 1, bas: relier(vus), vu: 1 }; } // une bannière ou un arbre au milieu du ciel ne l'arrête pas
  let bon = 0, utiles = 0, vide = 0; const vus = [], fond = g.reduce((a, b) => Math.min(a, b));
  for (let x = 0; x < COLS; x++) {
    let m = 0; for (let y = 1; y < LIGNES * 0.8; y++) if (g[y * COLS + x] < g[m * COLS + x]) m = y; const v = g[m * COLS + x]; if (v > fond + 0.12) continue; // colonne bouchée par un mur ou un toit
    utiles++; let haut = 0, n = 0; for (let y = 0; y < m && y < 4; y++) { haut += g[y * COLS + x]; n++; } haut = n ? haut / n : v;
    const rien = v < 0.004; if (!rien && !(m >= 4 && haut - v > Math.max(0.004, v * 0.1))) continue; if (rien) vide++; bon++; // rien au fond, ou plus loin à l'horizon qu'au-dessus
    let y = m; while (y + 1 < LIGNES && g[(y + 1) * COLS + x] < v + 0.01 + v * 0.12) y++; vus.push([x, (y + 1) / LIGNES]);
  }
  if (!vus.length) return { sur: 0, bas: new Float32Array(COLS) };
  return { sur: Math.max(entre(vide / COLS, 0.06, 0.16), entre(bon / COLS, 0.2, 0.42) * entre(bon / utiles, 0.25, 0.5) * (1 - entre(fond, 0.1, 0.16))), bas: relier(vus) };
}
const gardes = new WeakMap(), images = new WeakMap();
/** Points de ciel vus dans l'image à la mesure i d'un relief z (l × h, 0 si ce n'en est pas), ou null. Les mesures voisines du même plan votent : le ciel ne clignote pas d'une image à l'autre. */
export function cielVu(z, i) {
  if (z.estime) return z.vu; let v = images.get(z); if (!v) images.set(z, v = new Map()); const seul = (k) => { let c = v.get(k); if (!c) { for (const q of v.keys()) if (Math.abs(q - k) > 24) v.delete(q); v.set(k, c = trouverCiel(z.I[k], z.rl, z.rh)); } return c; };
  let oui = 0, n = 0; for (const sens of [1, -1]) for (let k = sens > 0 ? i : i - 1; Math.abs(k - i) <= 3 && k >= 0 && k < z.T.length; k += sens) { if (k !== i && z.coupes[sens > 0 ? k : k + 1]) break; n++; if (seul(k).vrai) oui++; } if (oui * 2 <= n) return null;
  const { l, h, rl, rh } = z, { c } = seul(i), m = new Uint8Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) m[y * l + x] = c[Math.min(rh - 1, Math.floor(((y + 0.5) / h) * rh)) * rl + Math.min(rl - 1, Math.floor(((x + 0.5) / l) * rl))];
  const d = z.D[i], b = z.bas?.[i] ?? 0, q = z.E[i] / 65535, e = Math.max(1e-6, z.haut[i] - b); for (let o = 0; o < m.length; o++) if (m[o] && (d[o] * q - b) / e > (m[o] === 2 ? 0.16 : 0.5)) m[o] = 0; return m; // un mur lisse tout près n'en est pas ; la distance compte par rapport au reste de l'image, car le réseau prend parfois un ciel uni pour un mur
}
const lineaire = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** Le ciel de l'image I (rl × rh, RVBA) est-il déjà bleu, de 0 à 1 ? Un ciel violet ou mauve ne l'est pas. */
function dejaBleu(I, rl, rh, bas) {
  let bleu = 0, viol = 0; for (let y = 1; y < rh; y += 2) for (let x = 0; x < rl; x += 2) {
    if ((y + 0.5) / rh > bas[Math.min(COLS - 1, Math.floor((x * COLS) / rl))] - 0.02) continue; const o = (y * rl + x) * 4, r = lineaire[I[o]], g = lineaire[I[o + 1]], b = lineaire[I[o + 2]];
    const L = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0514 * b), M = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), S = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b), p = 1.978 * L - 2.4286 * M + 0.4506 * S, q = 0.0259 * L + 0.7828 * M - 0.8087 * S; if (Math.hypot(p, q) < 0.03) continue;
    const t = ((Math.atan2(q, p) * 180) / Math.PI + 360) % 360; if (t > 195 && t < 259) bleu++; else if (t >= 288 && t < 345) viol++;
  }
  return bleu + viol > 20 ? 1 - entre(viol / (bleu + viol), 0.12, 0.35) : 0;
}
/** Le ciel à la mesure i d'un relief z, adouci avec ses voisines du même plan pour qu'il ne change pas d'un coup : { sur, bas, bleu, vu }. */
export function cielA(z, i) {
  let v = gardes.get(z); if (!v) gardes.set(z, v = new Map()); const seul = (k) => { let c = v.get(k); if (!c) { const D = z.D[k], q = z.E[k] / 65535 / z.haut[k], vu = cielVu(z, k); c = ciel(Float32Array.from(D, (x, o) => (vu?.[o] ? 0 : x * q)), z.l, z.h, vu); c.bleu = c.sur ? dejaBleu(z.I[k], z.rl, z.rh, c.bas) : 0; v.set(k, c); } return c; };
  let sur = 0, bleu = 0, vu = 0, n = 0, p = 0; const bas = new Float32Array(COLS);
  for (const sens of [1, -1]) for (let k = sens > 0 ? i : i - 1; Math.abs(k - i) <= 3 && k >= 0 && k < z.T.length; k += sens) { if (k !== i && z.coupes[sens > 0 ? k : k + 1]) break; const c = seul(k), w = 1 - Math.abs(k - i) * 0.22; sur += c.sur * w; vu += (c.vu ?? 0) * w; n += w; if (c.sur > 0) { for (let x = 0; x < COLS; x++) bas[x] += c.bas[x] * c.sur * w; bleu += c.bleu * c.sur * w; p += c.sur * w; } }
  return { sur: sur / n, vu: vu / n, bleu: p ? bleu / p : 0, bas: p ? bas.map((x) => x / p) : bas };
}
