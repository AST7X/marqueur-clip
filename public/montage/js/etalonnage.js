// Étalonnage : roues, courbes, teintes une par une, couleur isolée et fichiers LUT. Calculs purs, sans navigateur.
import { borner } from './projet.js';

export const TEINTES = [['Rouges', '#ff4b4b', 0], ['Orange', '#ff9a3d', 30], ['Jaunes', '#ffe14d', 60], ['Verts', '#4fd45a', 120], ['Cyans', '#45dbe0', 180], ['Bleus', '#4b7bff', 230], ['Violets', '#a05bff', 275], ['Roses', '#ff5bc0', 320]];
export const ROUES = { ombres: 'Ombres', moyens: 'Tons moyens', hautes: 'Lumières', tout: 'Ensemble' };
export const ETALON_NEUTRE = () => ({ roues: { ombres: [0, 0, 0], moyens: [0, 0, 0], hautes: [0, 0, 0], tout: [0, 0, 0] }, courbes: { m: null, r: null, v: null, b: null }, hsl: null, isoler: null, lut: null });

/** Position dans une roue (x vers la droite, y vers le bas, rayon 1) → écart de rouge, vert, bleu de somme nulle. */
export function ecartRoue([x, y]) {
  const a = Math.atan2(-y, x), f = Math.min(1, Math.hypot(x, y)); // rouge à droite, puis jaune, vert, cyan… dans le sens inverse des aiguilles
  return [0, -2 * Math.PI / 3, 2 * Math.PI / 3].map((d) => Math.cos(a + d) * f);
}
export function valeursRoues(r) {
  const o = ecartRoue(r.ombres), m = ecartRoue(r.moyens), h = ecartRoue(r.hautes), t = ecartRoue(r.tout);
  return { uLift: o.map((v) => v * 0.16 + r.ombres[2] * 0.3), uGamma: m.map((v) => 2 ** (v * 0.45 + r.moyens[2] * 1.1)), uGain: h.map((v) => 2 ** (v * 0.45 + r.hautes[2] * 0.9)), uOffset: t.map((v) => v * 0.12 + r.tout[2] * 0.3) };
}

/** Courbe lisse et sans dépassement qui passe par les points [x, y] (de 0 à 1). */
export function courbe(points) {
  const p = [...points].sort((a, b) => a[0] - b[0]), n = p.length;
  if (n < 2) return () => p[0]?.[1] ?? 0;
  const d = [], t = []; for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / Math.max(1e-5, p[i + 1][0] - p[i][0]));
  t[0] = d[0]; t[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) t[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (!d[i]) { t[i] = t[i + 1] = 0; continue; } const a = t[i] / d[i], b = t[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * d[i]; t[i + 1] = k * b * d[i]; } }
  return (x) => {
    if (x <= p[0][0]) return p[0][1]; if (x >= p[n - 1][0]) return p[n - 1][1];
    let i = 0; while (x > p[i + 1][0]) i++;
    const l = p[i + 1][0] - p[i][0], u = (x - p[i][0]) / l, u2 = u * u, u3 = u2 * u;
    return borner((2 * u3 - 3 * u2 + 1) * p[i][1] + (u3 - 2 * u2 + u) * l * t[i] + (-2 * u3 + 3 * u2) * p[i + 1][1] + (u3 - u2) * l * t[i + 1], 0, 1);
  };
}
const droite = (pts) => !pts || pts.every(([x, y]) => Math.abs(x - y) < 1e-3);
export const courbesUtiles = (c) => !!c && !['m', 'r', 'v', 'b'].every((k) => droite(c[k]));
/** Table de 256 couleurs : la courbe générale, puis celle de chaque couleur. */
export function tableCourbes(c) {
  const f = (k) => (droite(c[k]) ? (x) => x : courbe(c[k])), m = f('m'), t = [f('r'), f('v'), f('b')], r = new Uint8Array(1024);
  for (let i = 0; i < 256; i++) { const x = m(i / 255); for (let k = 0; k < 3; k++) r[i * 4 + k] = Math.round(borner(t[k](x), 0, 1) * 255); r[i * 4 + 3] = 255; }
  return r;
}
export const rouesUtiles = (r) => !!r && Object.values(r).some((v) => v.some(Boolean));

/** Lit un fichier .cube (LUT 3D, ou 1D convertie) : { n, donnees: RGBA 8 bits }. */
export function lireCube(texte) {
  let n = 0, un = 0, min = [0, 0, 0], max = [1, 1, 1]; const v = [];
  for (const brute of texte.split(/\r?\n/)) {
    const l = brute.trim(); if (!l || l[0] === '#') continue;
    const m = l.split(/\s+/);
    if (/^LUT_3D_SIZE$/i.test(m[0])) n = +m[1]; else if (/^LUT_1D_SIZE$/i.test(m[0])) un = +m[1]; else if (/^DOMAIN_MIN$/i.test(m[0])) min = m.slice(1, 4).map(Number); else if (/^DOMAIN_MAX$/i.test(m[0])) max = m.slice(1, 4).map(Number);
    else if (/^[-+.\d]/.test(l) && m.length >= 3) { const c = m.slice(0, 3).map(Number); if (c.some(Number.isNaN)) throw new Error('Ce fichier .cube est abîmé.'); v.push(c); }
  }
  if (un && !n) { if (v.length < un) throw new Error('Ce fichier .cube est incomplet.'); n = 33; const lire = (k, x) => { const q = x * (un - 1), i = Math.min(un - 2, Math.floor(q)); return v[i][k] + (v[i + 1][k] - v[i][k]) * (q - i); }, w = []; for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) w.push([lire(0, r / 32), lire(1, g / 32), lire(2, b / 32)]); return { n, donnees: octets(w) }; }
  if (!n || n > 129 || v.length < n ** 3) throw new Error('Ce fichier n’est pas une LUT .cube complète.');
  if (min.some((x) => Math.abs(x) > 1e-3) || max.some((x) => Math.abs(x - 1) > 1e-3)) throw new Error('Cette LUT utilise une plage de valeurs que Braise ne sait pas lire.');
  return { n, donnees: octets(v.slice(0, n ** 3)) };
}
const octets = (v) => { const d = new Uint8Array(v.length * 4); v.forEach((c, i) => { for (let k = 0; k < 3; k++) d[i * 4 + k] = Math.round(borner(c[k], 0, 1) * 255); d[i * 4 + 3] = 255; }); return d; };

const moyennes = (px) => { const s = [0, 0, 0], c = [0, 0, 0], n = px.length / 4; for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) { const v = px[i + k] / 255; s[k] += v; c[k] += v * v; } return { m: s.map((v) => v / n), e: c.map((v, k) => Math.sqrt(Math.max(1e-5, v / n - (s[k] / n) ** 2))) }; };
/** Accorde les couleurs d'un clip à celles d'un autre : gain et décalage par couleur. */
export function accord(px, modele) {
  const a = moyennes(px), b = moyennes(modele), g = a.e.map((e, k) => borner(b.e[k] / e, 0.6, 1.7)), moy = (g[0] + g[1] + g[2]) / 3, G = g.map((v) => v * 0.5 + moy * 0.5);
  return { g: G, o: G.map((v, k) => borner(b.m[k] - a.m[k] * v, -0.3, 0.3)) };
}
/** Correction automatique à partir des pixels (RVBA) d'une image : exposition, contraste, balance des blancs. */
export function couleurAuto(px) {
  const h = new Uint32Array(256); let n = 0; const s = [0, 0, 0]; let ns = 0;
  for (let i = 0; i < px.length; i += 4) { const l = Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]); h[l]++; n++; const M = Math.max(px[i], px[i + 1], px[i + 2]), m = Math.min(px[i], px[i + 1], px[i + 2]); if (l > 40 && l < 235 && M - m < 60) { ns++; for (let k = 0; k < 3; k++) s[k] += px[i + k]; } }
  const q = (f) => { let c = 0; for (let i = 0; i < 256; i++) { c += h[i]; if (c >= n * f) return i / 255; } return 1; }, bas = q(0.01), haut = q(0.99), milieu = q(0.5), r = {};
  const etendue = Math.max(0.2, haut - bas); r.contraste = borner((0.96 / etendue - 1) / 0.8 * 0.75, -0.1, 0.6);
  r.exposition = borner(Math.log2(0.46 / borner(milieu, 0.08, 0.9)) * 0.35, -0.4, 0.55);
  r.lumieres = borner(haut > 0.98 ? -0.2 : 0, -1, 1); r.ombres = borner(bas < 0.02 && milieu < 0.35 ? 0.25 : 0, -1, 1);
  if (ns > n * 0.05) { const g = (s[0] + s[1] + s[2]) / 3 / ns / 255, d = s.map((v) => v / ns / 255 - g); r.temperature = borner((d[2] - d[0]) / 0.32, -0.5, 0.5); r.teinte = borner((d[1] - (d[0] + d[2]) / 2) / 0.12 * 0.6, -0.4, 0.4); }
  r.saturation = 0.08;
  for (const k of Object.keys(r)) r[k] = Math.round(r[k] * 100) / 100;
  return r;
}
