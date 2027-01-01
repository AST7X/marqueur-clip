// Relief estimé en quelques millisecondes d'après l'image seule, sans réseau de neurones ni téléchargement : le style réaliste se voit dès qu'on le touche.
// Le relief mesuré (relief.js) prend sa place dès qu'il est prêt. Mêmes champs que lui, pour une seule image.
const borner = (v, a, b) => (v < a ? a : v > b ? b : v), doux = (v, a, b) => { const t = borner((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Moyenne sur un carré de côté 2r + 1, en deux passages. */
function moyenne(v, l, h, r) {
  const t = new Float32Array(v.length), s = new Float32Array(v.length);
  for (let y = 0; y < h; y++) { let n = 0, q = 0; const o = y * l; for (let x = -r; x < l; x++) { if (x + r < l) { q += v[o + x + r]; n++; } if (x - r - 1 >= 0) { q -= v[o + x - r - 1]; n--; } if (x >= 0) t[o + x] = q / n; } }
  for (let x = 0; x < l; x++) { let n = 0, q = 0; for (let y = -r; y < h; y++) { if (y + r < h) { q += t[(y + r) * l + x]; n++; } if (y - r - 1 >= 0) { q -= t[(y - r - 1) * l + x]; n--; } if (y >= 0) s[y * l + x] = q / n; } }
  return s;
}
const gris = (px, n) => Float32Array.from({ length: n }, (_, o) => (px[o * 4] * 0.2126 + px[o * 4 + 1] * 0.7152 + px[o * 4 + 2] * 0.0722) / 255);
/** Écart de luminosité autour de chaque point : presque rien dans un ciel ou un pré, beaucoup dans un feuillage. */
function texture(g, l, h) { const m = moyenne(g, l, h, 3); return moyenne(g.map((v) => v * v), l, h, 3).map((v, o) => Math.sqrt(Math.max(0, v - m[o] * m[o]))); }
/** Le ciel : ce qui touche le haut de l'image, sans bord franc, clair, bleu, mauve ou blanc. Renvoie { c, vrai } : 1 pour chaque point de ciel, 2 s'il en a l'air mais ne touche pas le reste ; vrai est faux si ce qu'on trouve est trop déchiqueté ou trop chargé pour en être un (neige, mur, sol vu d'en haut). */
export function trouverCiel(px, l, h, tex = texture(gris(px, l * h), l, h), sauf = null) {
  const n = l * h, c = new Uint8Array(n), pile = new Int32Array(n * 2), pre = (o) => { const r = px[o * 4], v = px[o * 4 + 1], b = px[o * 4 + 2], m = Math.max(r, v, b); return m > 82 && b >= v - 14 && b >= r - 22 && !(v > r + 10 && v > b); };
  let p = 0; for (let y = 0; y < Math.max(2, h * 0.16); y++) for (let x = 0; x < l; x++) { const o = y * l + x; if (!c[o] && pre(o)) { c[o] = 1; pile[p++] = o; } }
  while (p) { const o = pile[--p], x = o % l, y = (o / l) | 0; for (let k = 0; k < 4; k++) { const X = x + (k === 0) - (k === 1), Y = y + (k === 2) - (k === 3); if (X < 0 || Y < 0 || X >= l || Y >= h) continue; const q = Y * l + X; if (c[q] || !pre(q)) continue; if (Math.abs(px[q * 4] - px[o * 4]) + Math.abs(px[q * 4 + 1] - px[o * 4 + 1]) + Math.abs(px[q * 4 + 2] - px[o * 4 + 2]) > 26) continue; c[q] = 1; pile[p++] = q; } }
  if (sauf) for (let o = 0; o < n; o++) if (sauf[o]) c[o] = 0;
  const dedans = moyenne(c, l, h, 3), plats = []; let aire = 0, bord = 0; for (let o = 0; o < n; o++) if (c[o]) { aire++; if (dedans[o] > 0.98) plats.push(tex[o]); if (o >= l && o < n - l && !(c[o - 1] && c[o + 1] && c[o - l] && c[o + l])) bord++; }
  // Le même ciel vu entre deux poutres ou sous une barre : lisse, et de la même couleur que le ciel d'à côté. Noté 2 : à confirmer par la distance
  const teinte = [0, 0, 0]; let N = 0; for (let o = 0; o < n; o++) if (c[o] && dedans[o] > 0.98) { N++; for (let i = 0; i < 3; i++) teinte[i] += px[o * 4 + i]; } if (N) for (let o = 0; o < n; o++) if (!c[o] && !sauf?.[o] && tex[o] < 0.05 && pre(o) && Math.abs(px[o * 4] - teinte[0] / N) + Math.abs(px[o * 4 + 1] - teinte[1] / N) + Math.abs(px[o * 4 + 2] - teinte[2] / N) < 130 && px[o * 4 + 2] > px[o * 4] + 24) c[o] = 2;
  return { c, vrai: aire > n * 0.04 && plats.length > aire * 0.6 && bord < 9.2 * Math.sqrt(aire) && Float32Array.from(plats).sort()[plats.length >> 1] < 0.032 };
}
/** Le personnage : au milieu, ce qu'on ne peut pas atteindre depuis les bords de l'image sans franchir un trait. Renvoie la même chose que personnage.js, ou null s'il n'est pas net. */
function trouverPerso(px, l, h) {
  const n = l * h, large = l >= h, x0 = Math.floor(l * (large ? 0.26 : 0.1)), x1 = Math.ceil(l * (large ? 0.6 : 0.9)), y0 = Math.floor(h * 0.22), dedans = (x, y) => x >= x0 && x < x1 && y >= y0, c = new Uint8Array(n), pile = new Int32Array(n * 2); let p = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) if (!dedans(x, y)) { c[y * l + x] = 1; if ((x === x0 - 1 || x === x1) && y >= y0) pile[p++] = y * l + x; else if (y === y0 - 1 && x >= x0 && x < x1) pile[p++] = y * l + x; }
  while (p) { const o = pile[--p], x = o % l, y = (o / l) | 0; for (let k = 0; k < 4; k++) { const X = x + (k === 0) - (k === 1), Y = y + (k === 2) - (k === 3); if (X < 0 || Y < 0 || X >= l || Y >= h) continue; const q = Y * l + X; if (c[q] || Math.abs(px[q * 4] - px[o * 4]) + Math.abs(px[q * 4 + 1] - px[o * 4 + 1]) + Math.abs(px[q * 4 + 2] - px[o * 4 + 2]) > 30) continue; c[q] = 1; pile[p++] = q; } }
  // Les petits trous et les fils disparaissent, puis on garde la forme la plus grosse
  const plein = moyenne(c.map((v) => 1 - v), l, h, 2), m = Uint8Array.from(plein, (v) => (v > 0.5 ? 1 : 0)), vu = new Uint8Array(n); let mieux = null;
  for (let o = 0; o < n; o++) { if (!m[o] || vu[o]) continue; const z = [o]; vu[o] = 1; for (let i = 0; i < z.length; i++) { const q = z[i], x = q % l; for (const r of [x ? q - 1 : -1, x < l - 1 ? q + 1 : -1, q - l, q + l]) if (r >= 0 && r < n && m[r] && !vu[r]) { vu[r] = 1; z.push(r); } } if (!mieux || z.length > mieux.length) mieux = z; }
  if (!mieux || mieux.length < n * 0.008 || mieux.length > n * 0.14) return null;
  // Ce qui touche le personnage (arbre, mur) déborde sur les côtés : on ne garde que ce qui est autour de son axe
  const bas = mieux.filter((o) => o >= n * 0.55).map((o) => o % l).sort((a, b) => a - b), axe = (bas.length > 40 ? bas : mieux.map((o) => o % l).sort((a, b) => a - b)), xc = axe[axe.length >> 1], portee = l * (large ? 0.085 : 0.2); mieux = mieux.filter((o) => Math.abs((o % l) - xc) < portee);
  let a = l, b = 0, g = h, d = 0, sx = 0, sy = 0; for (const o of mieux) { const x = o % l, y = (o / l) | 0; sx += x; sy += y; a = Math.min(a, x); b = Math.max(b, x); g = Math.min(g, y); d = Math.max(d, y); } const L = b - a + 1, H = d - g + 1; if (H < h * 0.2 || L > H * 1.5 || (a <= x0 && b >= x1 - 1) || mieux.length < L * H * 0.3) return null;
  const M = new Uint8Array(n); for (const o of mieux) M[o] = 255; const forme = M.slice(), porte = (x, y) => { while (y <= d && !forme[y * l + x]) y++; return y <= d; };
  for (let y = g; y <= d; y++) { let x = 0; while (x < l && !M[y * l + x]) x++; for (let v = x; x < l; x++) if (M[y * l + x]) { const e = x - v; if (e < l * 0.1) for (let k = v; k < x; k++) if (e < l * 0.05 || porte(k, y)) M[y * l + k] = 255; v = x; } } // un sac ou un dos de la couleur du ciel fait partie du personnage ; l'écart entre les jambes, non
  const fin = g + Math.max(3, Math.round(Math.min(H * 0.24, l * 0.09))); let tx = 0, tn = 0, ta = l, tb = 0; for (const o of mieux) { const x = o % l; if (((o / l) | 0) < fin) { tx += x; tn++; ta = Math.min(ta, x); tb = Math.max(tb, x); } }
  return { m: M, x: sx / mieux.length / l, y: sy / mieux.length / h, k: H / h, tete: [tx / tn / l, (g + fin) / 2 / h, (tb - ta + 1) / 2 / l, (fin - g) / 2 / h] };
}
/** Horizon : une courbe régulière (colline, vallée) qui passe par les points [x, y] où le ciel touche le sol. Un arbre ou un mur dépasse au-dessus : il compte peu. */
function courbe(pts, base, assez) {
  const n = pts.length, f = Math.min(1, n / assez); if (n < 8) return () => base; let c = [pts.map((p) => p[1]).sort((a, b) => a - b)[Math.floor(n * 0.6)], 0, 0];
  for (let tour = 0; tour < 6; tour++) {
    const M = [[1e-6, 0, 0, 0], [0, n * 0.02, 0, 0], [0, 0, n * 0.02, 0]]; for (const [x, y] of pts) { const e = y - (c[0] + c[1] * x + c[2] * x * x), w = (e < 0 ? 0.4 : 1) / (1 + (e / 0.025) ** 2), v = [1, x, x * x]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) M[i][j] += w * v[i] * v[j]; M[i][3] += w * v[i] * y; } }
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if (k !== i) { const q = M[k][i] / M[i][i]; for (let j = i; j < 4; j++) M[k][j] -= q * M[i][j]; } c = [0, 1, 2].map((i) => M[i][3] / M[i][i]);
  }
  return (x) => base + (c[0] + c[1] * x + c[2] * x * x - base) * f;
}
let compte = 0;
/** px : image de l × h points (RVBA). hud : affichage du jeu, s'il est connu. */
export function estimer(px, l, h, t = 0, hud = null) {
  const n = l * h, qui = trouverPerso(px, l, h), tex = texture(gris(px, n), l, h), vue = trouverCiel(px, l, h, tex, qui?.m), ciel = vue.vrai ? vue.c.map((v) => +(v === 1)) : new Uint8Array(n), plein = moyenne(ciel, l, h, 2), vert = new Float32Array(n);
  for (let o = 0; o < n; o++) { const r = px[o * 4], v = px[o * 4 + 1], b = px[o * 4 + 2]; vert[o] = v > b + 8 && v > r - 4 && v > 28 && !qui?.m[o] ? 1 : 0; }
  // Horizon, colonne par colonne : là où le ciel s'arrête sur un sol lisse. Un arbre ou un mur le cache : on prolonge alors ce que montrent les colonnes voisines
  const fins = [], bout = new Float32Array(l).fill(-1); let haut = 0;
  for (let x = 0; x < l; x++) { let y = h - 1; while (y >= 0 && plein[y * l + x] < 0.6) y--; if (y > h * 0.06) { bout[x] = y / h; fins.push(y / h); haut++; } } fins.sort((a, b) => a - b);
  const vu = haut > l * 0.16, base = vu ? borner(fins[Math.floor(fins.length * 0.75)], 0.18, 0.96) : -0.55, pts = [];
  if (vu) for (let x = 0; x < l; x++) { if (bout[x] < 0) continue; const y = Math.min(h - 1, Math.round((bout[x] + 0.05) * h)), o = y * l + x; if (vert[o] && tex[o] < 0.035) pts.push([(x / l) * 2 - 1, bout[x]]); }
  const H = courbe(pts, base, l * 0.3), masse = moyenne(vert, l, h, Math.round(l * 0.045)), d = new Float32Array(n);
  for (let x = 0; x < l; x++) { const z = vu ? borner(H((x / l) * 2 - 1), 0.05, 0.96) : base, pente = vu ? 0.66 / Math.max(0.35, 1 - z) : 0.42; for (let y = 0; y < h; y++) { const o = y * l + x, bas = (y + 0.5) / h - z, sol = bas * pente, objet = 0.03 + (0.04 + 0.1 * masse[o] ** 2) * (vu ? Math.max(1 - doux(bas, 0, 0.03), doux(tex[o], 0.04, 0.08)) : 1); d[o] = (1 - (vu ? doux(plein[o], 0.35, 0.65) : 0)) * Math.max(sol, objet, qui?.m[o] ? 0.5 : 0); } }
  const horizon = Float32Array.from({ length: l }, (_, x) => (vu ? borner(H((x / l) * 2 - 1), 0.05, 0.96) : base)), D = new Uint16Array(n), lisse = moyenne(d, l, h, 1); for (let o = 0; o < n; o++) D[o] = borner(ciel[o] && vu ? 0 : lisse[o], 0, 1) * 65535;
  return { id: `estime-${++compte}`, estime: true, de: t, a: t, T: [t], D: [D], I: [new Uint8Array(px.buffer, px.byteOffset, px.length)], E: [1], bas: [0], haut: [1], coupes: [0], l, h, rl: l, rh: h, qui, vu: vu ? ciel : null, horizon, hud, sol: { T: [], H: [] } };
}
/** Ce qu'il faut à la lecture pour poser les matières (matieres-vives.js), une valeur par canal : distance, personnage, arbre ou buisson, ciel. */
export function carteVive(px, l, h, hud = null) {
  const n = l * h, z = estimer(px, l, h, 0, hud), tex = texture(gris(px, n), l, h), a = new Float32Array(n), r = new Uint8Array(n * 4);
  // Le sol commence là où le ciel s'arrête entre les arbres : chaque creux que fait un arbre dans ce bord est comblé, mais la pente d'une colline reste
  const bord = new Float32Array(l), plier = (a, w, f) => a.map((_, x) => { let v = a[x]; for (let i = Math.max(0, x - w); i <= Math.min(l - 1, x + w); i++) v = f(v, a[i]); return v; }); if (z.vu) for (let x = 0; x < l; x++) for (let y = 0, vide = 0; y < h && vide < h * 0.07; y++) if (z.vu[y * l + x] > 0.5) { bord[x] = (y + 1) / h; vide = 0; } else vide++;
  const w = Math.round(l * 0.15), sol = plier(plier(bord, w, Math.max), w, Math.min); for (let x = 0; x < l; x++) z.horizon[x] = Math.max(z.horizon[x], sol[x]);
  for (let o = 0; o < n; o++) { const R = px[o * 4], V = px[o * 4 + 1], B = px[o * 4 + 2]; if (!z.qui?.m[o]) a[o] = Math.max(1 - doux((((o / l) | 0) + 0.5) / h - z.horizon[o % l], -0.01, 0.03), V > B + 8 && V > R - 22 && V > 28 ? doux(tex[o], 0.045, 0.08) : 0); }
  const arbre = moyenne(a, l, h, 2), perso = z.qui ? moyenne(Float32Array.from(z.qui.m, (v) => v / 255), l, h, 1) : null, ciel = z.vu ? moyenne(z.vu, l, h, 1) : null;
  for (let o = 0; o < n; o++) { r[o * 4] = z.D[0][o] >> 8; r[o * 4 + 1] = perso ? perso[o] * 255 : 0; r[o * 4 + 2] = arbre[o] * 255; r[o * 4 + 3] = ciel ? ciel[o] * 255 : 0; } return r;
}
/** Taille de l'image regardée pour l'estimation. */
export const tailleEstimee = (l, h) => { const k = 256 / Math.max(l, h); return [Math.max(8, Math.round(l * k)), Math.max(8, Math.round(h * k))]; };
