// Mouvement de caméra : mesure entre deux images, lissage du chemin et correction appliquée à l'affichage. Calculs purs.
import { medias } from './medias.js';
import { tempsSource, borner } from './projet.js';

/** Image en niveaux de gris réduite de moitié. */
export function moitie({ d, l, h }) {
  const L = l >> 1, H = h >> 1, r = new Float32Array(L * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const i = y * 2 * l + x * 2; r[y * L + x] = (d[i] + d[i + 1] + d[i + l] + d[i + l + 1]) / 4; }
  return { d: r, l: L, h: H };
}
export function pyramide(im, n) { const p = [im]; while (p.length < n && Math.min(p.at(-1).l, p.at(-1).h) >= 24) p.push(moitie(p.at(-1))); return p; }

function resoudre(M, v, n) { // élimination de Gauss
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j * n + i]) > Math.abs(M[p * n + i])) p = j;
    if (Math.abs(M[p * n + i]) < 1e-9) return null;
    if (p !== i) { for (let k = 0; k < n; k++) { const t = M[i * n + k]; M[i * n + k] = M[p * n + k]; M[p * n + k] = t; } const t = v[i]; v[i] = v[p]; v[p] = t; }
    for (let j = i + 1; j < n; j++) { const f = M[j * n + i] / M[i * n + i]; for (let k = i; k < n; k++) M[j * n + k] -= f * M[i * n + k]; v[j] -= f * v[i]; }
  }
  for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) v[i] -= M[i * n + k] * v[k]; v[i] /= M[i * n + i]; }
  return v;
}
/**
 * Trouve le déplacement, l'agrandissement et la rotation qui amènent l'image A sur l'image B (pyramides de même taille).
 * zone = [x0, y0, x1, y1] en pixels de la plus grande image ; depart = { a, b, x, y }. Un point X de A se retrouve en
 * c + (1 + a, -b ; b, 1 + a)(X - c) + (x, y), c étant le centre de la zone. Les objets qui bougent à part sont ignorés.
 * centre = true : le milieu de la zone compte plus que ses bords ; haut : niveau de la pyramide où commencer.
 */
export function aligner(A, B, { zone, depart = { a: 0, b: 0, x: 0, y: 0 }, tours = 8, rotation = true, centre = false, haut = 9 } = {}) {
  let { a, b, x: tx, y: ty } = depart, reste = 1;
  for (let n = Math.min(haut, A.length - 1); n >= 0; n--) {
    const k = 2 ** n, { d: da, l, h } = A[n], db = B[n].d, z = zone ?? [0, 0, A[0].l, A[0].h], x0 = Math.max(1, Math.floor(z[0] / k)), y0 = Math.max(1, Math.floor(z[1] / k)), x1 = Math.min(l - 1, Math.ceil(z[2] / k)), y1 = Math.min(h - 1, Math.ceil(z[3] / k)), cx = (z[0] + z[2]) / 2 / k, cy = (z[1] + z[3]) / 2 / k, saut = (x1 - x0) * (y1 - y0) > 26000 ? 2 : 1;
    if (x1 - x0 < 5 || y1 - y0 < 5) continue;
    let ux = tx / k, uy = ty / k, echelle = 0.12;
    for (let tour = 0; tour < tours; tour++) {
      const M = new Float64Array(25), v = new Float64Array(5); let s = 0, S = 0;
      for (let y = y0; y < y1; y += saut) for (let x = x0; x < x1; x += saut) {
        const X = x - cx, Y = y - cy, px = x + a * X - b * Y + ux, py = y + b * X + a * Y + uy, i = Math.floor(px), j = Math.floor(py);
        if (i < 1 || j < 1 || i >= l - 2 || j >= h - 2) continue;
        const f = px - i, g = py - j, o = j * l + i, p00 = db[o], p10 = db[o + 1], p01 = db[o + l], p11 = db[o + l + 1];
        const val = (p00 * (1 - f) + p10 * f) * (1 - g) + (p01 * (1 - f) + p11 * f) * g, gx = (p10 - p00) * (1 - g) + (p11 - p01) * g, gy = (p01 - p00) * (1 - f) + (p11 - p10) * f;
        const r = val - da[y * l + x], q = r / echelle, w = (centre ? Math.exp(-3.2 * ((X / (x1 - x0)) ** 2 + (Y / (y1 - y0)) ** 2) * 2) : 1) / (1 + q * q) ** 2, J = [gx, gy, 1, gx * X + gy * Y, -gx * Y + gy * X];
        s += Math.abs(r) * w; S += w; for (let c = 0; c < 5; c++) { v[c] -= w * J[c] * r; for (let e = c; e < 5; e++) M[c * 5 + e] += w * J[c] * J[e]; }
      }
      if (S < (centre ? 6 : 12)) return null;
      for (let c = 0; c < 5; c++) for (let e = 0; e < c; e++) M[c * 5 + e] = M[e * 5 + c];
      for (let c = 0; c < 5; c++) M[c * 6] += 1e-6 + (c > 2 ? S * 1e-3 : 0); if (!rotation) { for (let e = 0; e < 5; e++) M[20 + e] = M[e * 5 + 4] = 0; M[24] = 1; v[4] = 0; }
      const d = resoudre(M, v, 5); if (!d) break;
      reste = s / S; echelle = borner(reste * 3, 0.012, 0.12); ux += d[0]; uy += d[1]; a += d[3]; b += d[4];
      if (Math.abs(a) > 0.6 || Math.abs(b) > 0.6 || Math.abs(ux) > l || Math.abs(uy) > h) return null;
      if (Math.abs(d[0]) + Math.abs(d[1]) < 0.004 && Math.abs(d[3]) + Math.abs(d[4]) < 1e-5) break;
    }
    tx = ux * k; ty = uy * k;
  }
  return { a, b, x: tx, y: ty, reste };
}

/** Cherche dans B, autour du déplacement prévu, où est passée la zone de A : [x, y], au pixel près d'un niveau réduit. Résiste aux déplacements rapides et au décor autour de l'objet. */
export function chercher(A, B, zone, prevu = [0, 0], rayon = 0.7) {
  const L = zone[2] - zone[0], H = zone[3] - zone[1]; let n = 0; while (n < A.length - 1 && Math.min(L, H) / 2 ** (n + 1) >= 11) n++;
  const k = 2 ** n, { d: da, l, h } = A[n], db = B[n].d, x0 = Math.max(0, Math.round(zone[0] / k)), y0 = Math.max(0, Math.round(zone[1] / k)), x1 = Math.min(l, Math.round(zone[2] / k)), y1 = Math.min(h, Math.round(zone[3] / k)), cx = (zone[0] + zone[2]) / 2 / k, cy = (zone[1] + zone[3]) / 2 / k, saut = (x1 - x0) * (y1 - y0) > 900 ? 2 : 1;
  const P = []; for (let y = y0; y < y1; y += saut) for (let x = x0; x < x1; x += saut) P.push([x, y, da[y * l + x], Math.exp(-6 * (((x - cx) * k / L) ** 2 + ((y - cy) * k / H) ** 2))]); if (P.length < 20) return { n, x: prevu[0], y: prevu[1] };
  const R = Math.min(16, Math.ceil((Math.max(L, H) * rayon) / k) + 2), px = Math.round(prevu[0] / k), py = Math.round(prevu[1] / k); let mieux = Infinity, bx = px, by = py;
  for (let dy = py - R; dy <= py + R; dy++) for (let dx = px - R; dx <= px + R; dx++) {
    let s = 0, S = 0; for (const [x, y, v, w] of P) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= l || Y >= h) { s += 0.12 * w; S += w; continue; } s += Math.min(0.3, Math.abs(db[Y * l + X] - v)) * w; S += w; if (s > mieux * 60 && s / S > mieux * 4) break; }
    s = s / S + 0.0015 * Math.hypot(dx - px, dy - py); if (s < mieux) { mieux = s; bx = dx; by = dy; }
  }
  return { n, x: bx * k, y: by * k };
}

// ---------- Correction ----------
/** Lisse un chemin : droite ajustée autour de chaque point, le voisinage proche comptant le plus. Un déplacement régulier est gardé, jusqu'aux deux bouts. */
export function lisser(p, sigma) {
  const n = p.length, R = Math.min(n - 1, Math.ceil(sigma * 3)), r = new Float32Array(n), w = Float32Array.from({ length: R + 1 }, (_, i) => Math.exp((-i * i) / (2 * sigma * sigma)));
  for (let i = 0; i < n; i++) {
    let S = 0, X = 0, XX = 0, Y = 0, XY = 0; for (let k = Math.max(-R, -i); k <= R && i + k < n; k++) { const q = w[Math.abs(k)], v = p[i + k]; S += q; X += q * k; XX += q * k * k; Y += q * v; XY += q * k * v; }
    const D = S * XX - X * X; r[i] = D > 1e-9 ? (Y * XX - XY * X) / D : p[i];
  }
  return r;
}
const chemins = new WeakMap(), marges = new Map();
/** Écart à corriger pour chaque point du chemin mesuré : [x, y, rotation]. */
function ecarts(stab, force) {
  let t = chemins.get(stab); if (!t) chemins.set(stab, t = new Map()); const f = Math.round(force * 50) / 50; if (t.has(f)) return t.get(f);
  const sigma = (0.1 + f * f * 1.4) / stab.pas, r = [stab.x, stab.y, stab.r].map((p) => { const m = lisser(p, sigma); return p.map((v, i) => v - m[i]); }); t.set(f, r); return r;
}
const besoin = (x, y, r, asp) => { const c = Math.cos(r), s = Math.abs(Math.sin(r)); return Math.min((1 - 2 * Math.abs(x)) / (c + s / asp), (1 - 2 * Math.abs(y)) / (c + s * asp)); };
/** Correction à appliquer au clip à l'instant t : [décalage x, y, angle, inverse du zoom], ou null. */
export function correction(clip, t) {
  if (!clip.stab) return null; const m = medias.get(clip.media), z = m?.stab; if (!z) return null;
  const [X, Y, R] = ecarts(z, clip.stab), asp = m.largeur / m.hauteur, mini = 0.94 - 0.22 * clip.stab, cle = `${m.id}|${clip.stab}|${clip.de}|${clip.a}`, n = X.length;
  let zi = marges.get(cle); if (zi === undefined) { zi = 1; for (let i = Math.max(0, Math.floor((clip.de - z.de) / z.pas)); i < n && z.de + i * z.pas <= clip.a + z.pas; i++) zi = Math.min(zi, besoin(X[i], Y[i], R[i], asp)); zi = Math.max(mini, zi); if (marges.size > 40) marges.clear(); marges.set(cle, zi); }
  const q = borner((tempsSource(clip, t) - z.de) / z.pas, 0, n - 1), i = Math.min(n - 2, Math.floor(q)), f = q - i; if (i < 0) return null;
  let x = X[i] + (X[i + 1] - X[i]) * f, y = Y[i] + (Y[i + 1] - Y[i]) * f, r = R[i] + (R[i + 1] - R[i]) * f; const b = besoin(x, y, r, asp);
  if (b < zi) { const k = (1 - zi) / (1 - b); x *= k; y *= k; r *= k; }
  return [-x, -y, -r, zi];
}
