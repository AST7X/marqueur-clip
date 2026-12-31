// Où est le personnage ? Dans le relief d'une image, c'est la forme proche, au milieu, qui se détache du sol et du décor.

/** Plan du sol dans le relief : d = a·x + b·y + c, ajusté sur les bords bas de l'image en ignorant ce qui dépasse. */
function plan(d, l, h) {
  const P = []; for (let y = Math.floor(h * 0.45); y < h; y += 4) for (let x = 0; x < l; x += 5) if (x < l * 0.3 || x > l * 0.68) P.push([x / l - 0.5, y / h - 0.5, d[y * l + x]]);
  let s = null;
  for (let t = 0; t < 8; t++) {
    const m = [0, 0, 0, 0, 0, 0], r = [0, 0, 0]; for (const [x, y, v] of P) { const e = s ? v - s[0] * x - s[1] * y - s[2] : 0, w = s ? 1 / (1 + (e / (e > 0 ? 0.03 : 0.08)) ** 2) : 1; m[0] += w * x * x; m[1] += w * x * y; m[2] += w * x; m[3] += w * y * y; m[4] += w * y; m[5] += w; r[0] += w * x * v; r[1] += w * y * v; r[2] += w * v; }
    const [a, b, c, e, f, g] = m, A = e * g - f * f, B = c * f - b * g, C = b * f - c * e, D = a * A + b * B + c * C; if (Math.abs(D) < 1e-9) return s;
    s = [(A * r[0] + B * r[1] + C * r[2]) / D, (B * r[0] + (a * g - c * c) * r[1] + (b * c - a * f) * r[2]) / D, (C * r[0] + (b * c - a * f) * r[1] + (a * e - b * b) * r[2]) / D];
  }
  return s;
}
/** Cherche le personnage dans un relief d (0 : loin, 1 : tout près) de l × h points. `teinte` : pour chaque point, à quel point sa couleur est celle du personnage (0 à 1). Renvoie { m, x, y, k, tete } : masque 0 à 255, centre, hauteur et tête (centre x, y et rayons), en fraction de l'image ; ou null. */
export function personnage(d, l, h, teinte = null) {
  const large = l >= h, x0 = Math.floor(l * (large ? 0.3 : 0.12)), x1 = Math.ceil(l * (large ? 0.66 : 0.88)), y0 = Math.floor(h * 0.25), y1 = Math.floor(h * 0.92), p = plan(d, l, h), sol = (x, y) => p ? p[0] * (x / l - 0.5) + p[1] * (y / h - 0.5) + p[2] : 0;
  let g = -1, note = 0.3; for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) { const v = d[y * l + x], n = (v - 0.6 * Math.max(0, sol(x, y))) * (1 - 0.7 * Math.abs(x / l - 0.48)) * (teinte ? 0.3 + teinte[y * l + x] : 1) + 0.35 * v; if (n > note) { note = n; g = y * l + x; } }
  if (g < 0) return null;
  const pied = d[g], m = new Uint8Array(l * h), pile = [g]; let n = 0, haut = h, bas = 0, gauche = l, droite = 0, sx = 0, sy = 0; m[g] = 255;
  while (pile.length) { // de proche en proche, sans franchir les marches du relief ni descendre sur le sol
    const o = pile.pop(), x = o % l, y = (o / l) | 0, v = d[o]; n++; sx += x; sy += y; if (y < haut) haut = y; if (y > bas) bas = y; if (x < gauche) gauche = x; if (x > droite) droite = x;
    for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= l || Y >= h) continue; const q = Y * l + X, w = d[q]; if (m[q] || Math.abs(w - v) > 0.03 || w < pied * 0.7) continue; if (w - sol(X, Y) < 0.045 && Y > h * 0.4 && !(teinte?.[q] > 0.75)) continue; if (teinte?.[q] < 0.25) continue; m[q] = 255; pile.push(q); }
  }
  if (n < l * h * 0.008 || n > l * h * 0.42) return null;
  // Trous entourés par la forme et à la même distance qu'elle : ils en font partie
  const vu = m.slice(), file = new Int32Array(l * h);
  for (let y0 = haut; y0 <= bas; y0++) for (let x0 = gauche; x0 <= droite; x0++) {
    if (vu[y0 * l + x0]) continue; let a = 0, b = 1, bord = false, s = 0; file[0] = y0 * l + x0; vu[file[0]] = 1;
    while (a < b) { const q = file[a++], x = q % l, y = (q / l) | 0; s += Math.abs(d[q] - pied); if (x <= gauche || x >= droite || y <= haut || y >= bas) { bord = true; continue; } for (const k of [q + 1, q - 1, q + l, q - l]) if (!vu[k]) { vu[k] = 1; file[b++] = k; } }
    if (!bord && b < n * 0.12 && s / b < pied * 0.25) for (let i = 0; i < b; i++) m[file[i]] = 255;
  }
  // La tête : le haut de la forme, là où elle est encore étroite
  const H = bas - haut + 1; let tx = 0, ty = 0, tn = 0, a = l, b = 0; const fin = haut + Math.max(3, Math.round(Math.min(H * 0.24, l * 0.09))); for (let y = haut; y < fin; y++) for (let x = 0; x < l; x++) if (m[y * l + x]) { tx += x; ty += y; tn++; if (x < a) a = x; if (x > b) b = x; }
  return { m, x: sx / n / l, y: sy / n / h, k: H / h, tete: [tx / tn / l, (haut + fin) / 2 / h, (b - a + 1) / 2 / l, (fin - haut) / 2 / h] };
}

const appris = new WeakMap(), couleur = (I, o) => ((I[o] >> 4) << 8) | ((I[o + 1] >> 4) << 4) | (I[o + 2] >> 4);
const niveaux = new WeakMap();
/** Échelle du relief à la mesure i : [bas, haut]. Une mesure isolée dont tout le lointain remonte (éclair, effet) est recalée sur ses voisines. */
export function echelle(z, i) {
  let v = niveaux.get(z); if (!v) niveaux.set(z, v = new Map()); const n = z.T.length;
  const loin = (k) => { if (!v.has(k)) { const D = z.D[k], t = Uint16Array.from({ length: Math.ceil(D.length / 9) }, (_, o) => D[o * 9]).sort(); v.set(k, (t[Math.floor(t.length * 0.03)] / 65535 * z.E[k] - z.bas[k]) / (z.haut[k] - z.bas[k])); } return v.get(k); };
  const autour = []; for (let k = Math.max(0, i - 3); k <= Math.min(n - 1, i + 3); k++) if (k !== i) autour.push(loin(k)); if (autour.length < 3) return [z.bas[i], z.haut[i]];
  const m = autour.sort((a, b) => a - b)[autour.length >> 1], e = loin(i) - m; return [z.bas[i] + (e > 0.08 ? e * (z.haut[i] - z.bas[i]) : 0), z.haut[i]];
}
const relief = (z, i) => { const D = z.D[i], e = z.E[i] / 65535, [b, h] = echelle(z, i), k = 1 / (h - b), d = new Float32Array(D.length); for (let o = 0; o < d.length; o++) d[o] = (D[o] * e - b) * k; return d; };
const lisser = (t) => { const s = new Float32Array(4096); let total = 0; for (let q = 0; q < 4096; q++) if (t[q]) { const a = q >> 8, b = (q >> 4) & 15, c = q & 15; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const x = a + i, y = b + j, w = c + k; if (x >= 0 && y >= 0 && w >= 0 && x < 16 && y < 16 && w < 16) { const v = t[q] / (1 + 2 * (i * i + j * j + k * k)); s[(x << 8) | (y << 4) | w] += v; total += v; } } } return total ? s.map((v) => v / total) : s; };
/** Apprend les couleurs du personnage et celles du décor sur l'ensemble du clip. Une couleur du personnage revient sur presque toutes les images ; celle d'une planche qui le touche, non. */
function apprendre(z) {
  const { l, h, rl, rh } = z, n = z.T.length, dans = new Float32Array(4096), hors = new Float32Array(4096), souvent = new Float32Array(4096), pas = Math.max(1, Math.floor(n / 60)); let vues = 0;
  const ou = Int32Array.from({ length: l * h }, (_, o) => (Math.min(rh - 1, Math.floor((((o / l) | 0) + 0.5) / h * rh)) * rl + Math.min(rl - 1, Math.floor(((o % l) + 0.5) / l * rl))) * 4);
  for (let i = 0; i < n; i += pas) { const p = personnage(relief(z, i), l, h); if (!p) continue; vues++; const ici = new Float32Array(4096); let t = 0; for (let o = 0; o < p.m.length; o += 3) { const c = couleur(z.I[i], ou[o]); if (p.m[o]) { ici[c]++; t++; } else hors[c]++; } const v = lisser(ici); for (let c = 0; c < 4096; c++) { if (ici[c]) dans[c] += ici[c] / t; if (v[c] > 0.0012) souvent[c]++; } }
  const A = lisser(dans), B = lisser(hors); return { ou, part: A.map((v, i) => { const f = Math.min(1, Math.max(0, (souvent[i] / Math.max(1, vues) - 0.4) / 0.3)); return (v * f + 1e-7) / (v * f + B[i] + 2e-7); }), faits: new Map(), seuls: new Map(), sols: new Map() };
}
/** Le personnage dans la mesure i du relief z, ou null. Caché par un effet : on reprend l'image d'avant tant que le relief y est encore. */
export function personnageA(z, i) {
  if (z.estime) return z.qui;
  let a = appris.get(z); if (!a) appris.set(z, a = apprendre(z)); if (a.faits.has(i)) return a.faits.get(i); const { l, h } = z;
  const teinte = (k) => { const t = new Float32Array(l * h); for (let o = 0; o < t.length; o++) t[o] = a.part[couleur(z.I[k], a.ou[o])]; return t; }, seul = (k) => { if (!a.seuls.has(k)) a.seuls.set(k, personnage(relief(z, k), l, h, teinte(k))); return a.seuls.get(k); }; let p = seul(i);
  if (!p && i > 0 && !z.coupes[i] && z.T[i] - z.T[i - 1] < 0.4) { const v = personnageA(z, i - 1); if (v) { const d = relief(z, i), e = relief(z, i - 1), m = v.m.map((x, o) => (Math.abs(d[o] - e[o]) < 0.09 ? x : 0)); let x = 0, y = 0; for (let o = 0; o < m.length; o++) { if (m[o]) x++; if (v.m[o]) y++; } if (x > y * 0.7) p = { ...v, m }; } }
  a.faits.set(i, p); return p;
}
/** Plan du sol à la mesure i : relief attendu = a·x + b·y + c, avec x et y entre -0,5 et 0,5. */
export function solA(z, i) { let a = appris.get(z); if (!a) appris.set(z, a = apprendre(z)); if (!a.sols.has(i)) a.sols.set(i, plan(relief(z, i), z.l, z.h) ?? [0, 0, 0]); return a.sols.get(i); }
