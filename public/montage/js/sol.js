// Mouvement du sol d'une image à l'autre : on suit quelques centaines de points, puis on cherche la perspective qui les explique tous.
import { pyramide } from './stabilisation.js';
const TOURS = 70, SUR_PLACE = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const produit = (a, b) => { const r = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return r.map((v) => v / r[8]); };

/** Points faciles à suivre : le meilleur coin de chaque case. */
function coins({ d, l, h }) {
  const C = 14, P = [];
  for (let cy = 12; cy < h - 12 - C; cy += C) for (let cx = 12; cx < l - 12 - C; cx += C) {
    let mieux = 0, X = 0, Y = 0;
    for (let y = cy; y < cy + C; y += 2) for (let x = cx; x < cx + C; x += 2) { let a = 0, b = 0, c = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const o = (y + j) * l + x + i, u = d[o + 1] - d[o - 1], v = d[o + l] - d[o - l]; a += u * u; b += u * v; c += v * v; } const q = (a + c) / 2 - Math.sqrt(((a - c) / 2) ** 2 + b * b); if (q > mieux) { mieux = q; X = x; Y = y; } }
    if (mieux > 0.004) P.push([X, Y, mieux]);
  }
  return P.sort((a, b) => b[2] - a[2]).slice(0, 420);
}
/** Retrouve chaque point de A dans B (Lucas-Kanade, du plus petit au plus grand). Renvoie [x, y, X, Y] en pixels. */
function retrouver(A, B, P) {
  const R = 6, N = (2 * R + 1) ** 2, I = new Float32Array(N), gx = new Float32Array(N), gy = new Float32Array(N), sortie = [], lire = ({ d, l, h }, x, y) => { x = x < 0 ? 0 : x > l - 1.001 ? l - 1.001 : x; y = y < 0 ? 0 : y > h - 1.001 ? h - 1.001 : y; const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * l + i; return (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + l] * (1 - u) + d[o + l + 1] * u) * v; };
  for (const [px, py] of P) {
    let dx = 0, dy = 0, bon = true, reste = 0;
    for (let n = A.length - 1; n >= 0 && bon; n--) {
      const a = A[n], b = B[n], k = a.l / A[0].l, x = (px + 0.5) * k - 0.5, y = (py + 0.5) * k - 0.5; if (n < A.length - 1) { dx *= 2; dy *= 2; } let xx = 0, xy = 0, yy = 0, o = 0;
      for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, o++) { I[o] = lire(a, x + i, y + j); const u = gx[o] = (lire(a, x + i + 1, y + j) - lire(a, x + i - 1, y + j)) / 2, v = gy[o] = (lire(a, x + i, y + j + 1) - lire(a, x + i, y + j - 1)) / 2; xx += u * u; xy += u * v; yy += v * v; }
      const D = xx * yy - xy * xy; if (D < 1e-9) { if (n) continue; bon = false; break; }
      for (let t = 0; t < 9; t++) { let ex = 0, ey = 0; o = 0; reste = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, o++) { const e = I[o] - lire(b, x + i + dx, y + j + dy); ex += e * gx[o]; ey += e * gy[o]; reste += Math.abs(e); } const u = (yy * ex - xy * ey) / D, v = (xx * ey - xy * ex) / D; dx += u; dy += v; if (u * u + v * v < 0.0004) break; }
      if (Math.abs(dx) > a.l * 0.25 || Math.abs(dy) > a.l * 0.25) bon = false;
    }
    const X = px + dx, Y = py + dy; if (bon && reste / N < 0.05 && X > 1 && Y > 1 && X < A[0].l - 2 && Y < A[0].h - 2) sortie.push([px, py, X, Y]);
  }
  return sortie;
}
/** Suit les points de l'image courante vers la précédente. Coordonnées rendues entre -0,5 et 0,5. */
export function correspondances(im, avant) { // avant : pyramide de l'image d'avant, ou null
  const p = pyramide(im, 4), l = avant ? retrouver(p, avant, coins(im)) : []; return { p, P: Float32Array.from(l.flatMap(([x, y, X, Y]) => [(x + 0.5) / im.l - 0.5, (y + 0.5) / im.h - 0.5, (X + 0.5) / im.l - 0.5, (Y + 0.5) / im.h - 0.5])) };
}
function resoudre(M) { // pivot de Gauss, une ligne par inconnue
  const N = M.length; for (let i = 0; i < N; i++) { let g = i; for (let k = i + 1; k < N; k++) if (Math.abs(M[k][i]) > Math.abs(M[g][i])) g = k; [M[i], M[g]] = [M[g], M[i]]; if (Math.abs(M[i][i]) < 1e-14) return null; for (let k = i + 1; k < N; k++) { const q = M[k][i] / M[i][i]; for (let n = i; n <= N; n++) M[k][n] -= q * M[i][n]; } }
  const b = new Float64Array(N); for (let i = N - 1; i >= 0; i--) { let q = M[i][N]; for (let k = i + 1; k < N; k++) q -= M[i][k] * b[k]; b[i] = q / M[i][i]; } return b.every(Number.isFinite) ? b : null;
}
/** Perspective (3 × 3) qui envoie les points du sol de l'image courante sur la précédente. Le personnage, les murs et l'affichage du jeu (hud) sont écartés. */
export function ajusterSol(plat, hud = null) {
  const P = []; for (let i = 0; i < plat.length; i += 4) { const [x, y, X, Y] = plat.subarray(i, i + 4); if (hud && hud.d[Math.min(hud.h - 1, Math.floor((y + 0.5) * hud.h)) * hud.l + Math.min(hud.l - 1, Math.floor((x + 0.5) * hud.l))] > 12) continue; P.push([x, y, X, Y, 0.25 + 0.75 * Math.min(1, Math.max(0, (y + 0.12) / 0.25))]); }
  if (P.length < 14) return SUR_PLACE; let g = 7; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647, note = (e, s) => { let n = 0; for (const [x, y, X, Y, w] of P) { const q = e[6] * x + e[7] * y + 1, u = ((1 + e[0]) * x + e[1] * y + e[2]) / q - X, v = (e[3] * x + (1 + e[4]) * y + e[5]) / q - Y; n += w / (1 + (u * u + v * v) / (s * s)); } return n; };
  const lignes = ([x, y, X, Y]) => [[x, y, 1, 0, 0, 0, -x * X, -y * X, X - x], [0, 0, 0, x, y, 1, -x * Y, -y * Y, Y - y]]; let mieux = new Float64Array(8), score = note(mieux, 0.003);
  for (let t = 0; t < TOURS; t++) { // quatre points au hasard : la perspective qui convient au plus grand nombre l'emporte
    const q = new Set(); while (q.size < 4) q.add(Math.floor(alea() * P.length)); const e = resoudre([...q].flatMap((i) => lignes(P[i]))); if (!e || Math.abs(e[6]) > 0.5 || Math.abs(e[7]) > 0.5) continue; const n = note(e, 0.003); if (n > score) { score = n; mieux = e; }
  }
  const total = P.reduce((s, p) => s + p[4], 0), frein = [1e-6, 1e-6, 1e-10, 1e-6, 1e-6, 1e-10, 1e-5, 1e-5].map((x) => x * total); let seuil = 0.005;
  for (let t = 0; t < 6; t++) {
    const M = Array.from({ length: 8 }, (_, i) => { const r = new Float64Array(9); r[i] = frein[i]; return r; });
    for (const p of P) { const L = lignes(p); let s = 0; for (const A of L) { let e = -A[8]; for (let i = 0; i < 8; i++) e += A[i] * mieux[i]; s += e * e; } const w = p[4] / (1 + s / (seuil * seuil)) ** 2; for (const A of L) for (let i = 0; i < 8; i++) for (let k = 0; k < 9; k++) M[i][k] += w * A[i] * A[k]; }
    const e = resoudre(M); if (!e) break; mieux = e; seuil = Math.max(0.0015, seuil * 0.75);
  }
  if (Math.abs(mieux[6]) > 0.6 || Math.abs(mieux[7]) > 0.6) return SUR_PLACE; return [1 + mieux[0], mieux[1], mieux[2], mieux[3], 1 + mieux[4], mieux[5], mieux[6], mieux[7], 1];
}
/** Accroche des matières à l'instant s : deux jeux se relaient chaque seconde, pour ne jamais s'étirer. sol = { T, H, C } : H[i] va de l'image i à la précédente pour le sol, C[i] pour n'importe quel objet, selon son relief d. */
export function accroche(sol, s, d = null) {
  if (!sol?.T.length) return { A: SUR_PLACE, B: SUR_PLACE }; const { T, C } = sol, H = (i) => (d !== null && C?.[i] ? camera(C[i], d) : sol.H[i]); let n = 0, b = T.length - 1; while (n < b) { const c = (n + b + 1) >> 1; if (T[c] <= s + 1e-4) n = c; else b = c - 1; }
  const suivre = (o) => { const debut = Math.floor(s + o) - o; let r = SUR_PLACE; if (n + 1 < T.length && s > T[n] + 1e-4) { const u = (s - T[n]) / (T[n + 1] - T[n]); r = H(n + 1).map((v, i) => SUR_PLACE[i] + (v - SUR_PLACE[i]) * u); } for (let i = n; i > 0 && T[i] > debut; i--) r = produit(H(i), r); return r; };
  return { A: suivre(0), B: suivre(0.5) };
}
/** Mouvement de la caméra d'une image à la précédente quand on connaît la distance de chaque point : une perspective pour l'infini (8 valeurs) et un déplacement (3 valeurs) qui compte d'autant plus que le point est proche.
    P : [x, y, X, Y…] entre -0,5 et 0,5 ; d : relief de chaque point (0 : loin, 1 : tout près) ; poids : importance de chacun. Renvoie 11 valeurs, ou null. */
export function ajusterCamera(P, d, poids) {
  const n = d.length; if (n < 12) return null; const total = poids.reduce((s, v) => s + v, 0), milieu = (c) => { let s = 0; for (const [v, w] of d.map((_, i) => [P[i * 4 + 2 + c] - P[i * 4 + c], poids[i]]).sort((a, b) => a[0] - b[0])) if ((s += w) >= total / 2) return v; return 0; };
  const L = d.map((z, i) => { const [x, y, X, Y] = P.slice(i * 4, i * 4 + 4); return [[x, y, 1, 0, 0, 0, -x * X, -y * X, z, 0, -z * X, X - x], [0, 0, 0, x, y, 1, -x * Y, -y * Y, 0, z, -z * Y, Y - y]]; }), frein = [5e-4, 5e-4, 1e-7, 5e-4, 5e-4, 1e-7, 5e-4, 5e-4, 1e-6, 1e-6, 1e-5].map((v) => v * total);
  let r = [0, 0, milieu(0), 0, 0, milieu(1), 0, 0, 0, 0, 0], seuil = 0.02;
  for (let t = 0; t < 12; t++) {
    const M = frein.map((v, i) => { const l = new Float64Array(12); l[i] = v; return l; });
    for (let j = 0; j < n; j++) { const [A, B] = L[j]; let e = -A[11], f = -B[11]; for (let i = 0; i < 11; i++) { e += A[i] * r[i]; f += B[i] * r[i]; } const w = poids[j] / (1 + (e * e + f * f) / (seuil * seuil)) ** 2; for (const q of [A, B]) for (let i = 0; i < 11; i++) if (q[i]) for (let k = i; k < 12; k++) M[i][k] += w * q[i] * q[k]; }
    for (let i = 0; i < 11; i++) for (let k = 0; k < i; k++) M[i][k] = M[k][i]; const e = resoudre(M); if (!e) return null; r = e; seuil = Math.max(0.0012, seuil * 0.72);
  }
  return Math.abs(r[6]) > 0.6 || Math.abs(r[7]) > 0.6 ? null : Array.from(r);
}
/** Perspective à appliquer à un objet dont le relief vaut d. */
export const camera = (c, d) => [1 + c[0], c[1], c[2] + d * c[8], c[3], 1 + c[4], c[5] + d * c[9], c[6], c[7], 1 + d * c[10]];
