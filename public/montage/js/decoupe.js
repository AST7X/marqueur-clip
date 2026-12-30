// Suppression personnalisée de l'arrière-plan : on peint l'objet à garder, l'IA trouve ses bords, puis le retrouve image après image.
import * as MB from '../vendor/mediabunny.js';
import { medias, garder, ouvrirEntree } from './medias.js';
import { parcourir } from './analyse.js';
import { borner, nouvelId } from './projet.js';

export const COTE = 256; // côté des masques gardés
let outil, chargement, vue;
/** Prépare l'outil (30 Mo la première fois, en deux morceaux). suivi(0 à 1) pendant le téléchargement. */
export function chargerDecoupe(suivi) {
  return chargement ??= (async () => {
    const ici = new URL('../vendor/detourage/', import.meta.url).href, { InteractiveSegmenter } = await import('../vendor/detourage/vision.js'); let recu = 0;
    const l = await Promise.all([0, 1].map(async (i) => { const r = await fetch(`${ici}objet-${i}.bin`); if (!r.ok) throw new Error(`Modèle de découpe : ${r.status}`); const p = [], f = r.body.getReader(); for (let x; !(x = await f.read()).done;) { p.push(x.value); recu += x.value.length; suivi?.(Math.min(1, recu / 30525312)); } return new Blob(p); }));
    outil = await InteractiveSegmenter.createFromOptions({ wasmLoaderPath: `${ici}vision_wasm_internal.js`, wasmBinaryPath: `${ici}vision_wasm_internal.wasm` }, { baseOptions: { modelAssetBuffer: new Uint8Array(await new Blob(l).arrayBuffer()), delegate: 'CPU' } });
  })().catch((e) => { chargement = null; throw e; });
}
/** Image du fichier à l'instant source s, en petit. */
export async function imageA(m, s, cote = 512) {
  const k = Math.min(1, cote / Math.max(m.largeur, m.hauteur)), c = document.createElement('canvas'); c.width = Math.round(m.largeur * k); c.height = Math.round(m.hauteur * k); const x = c.getContext('2d', { willReadFrequently: true });
  if (m.genre === 'image') { x.drawImage(m.image, 0, 0, c.width, c.height); return c; }
  const e = ouvrirEntree(m, true); try { const q = await new MB.VideoSampleSink(await e.getPrimaryVideoTrack()).getSample(s + 1e-3); if (!q) throw new Error('Image illisible à cet endroit du clip.'); q.draw(x, 0, 0, c.width, c.height); q.close(); } finally { e.dispose(); } return c;
}
/** Objet désigné par des traits { points: [[x, y]] de 0 à 1, gomme }. Renvoie COTE × COTE valeurs 0-255. */
export function segmenter(toile, traits) {
  if (vue !== toile) { outil.setImage(toile); vue = toile; } // l'image n'est analysée qu'une fois : chaque trait suivant est presque immédiat
  const r = outil.segment(traits.map((t) => ({ brushMode: t.gomme ? 2 : 1, point: t.points.map(([x, y]) => ({ x, y })), isCompleted: true }))), k = r.confidenceMasks?.at(-1) ?? r, d = k.getAsFloat32Array(), { width: l, height: h } = k, s = new Uint8Array(COTE * COTE);
  for (let y = 0; y < COTE; y++) for (let x = 0; x < COTE; x++) { const X = borner(((x + 0.5) * l) / COTE - 0.5, 0, l - 1.001), Y = borner(((y + 0.5) * h) / COTE - 0.5, 0, h - 1.001), i = X | 0, j = Y | 0, u = X - i, v = Y - j, o = j * l + i; s[y * COTE + x] = 255 * borner((d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + l] * (1 - u) + d[o + l + 1] * u) * v, 0, 1); }
  (r.close ?? k.close)?.call(r.close ? r : k); return s;
}
/** Points bien à l'intérieur d'un masque, répartis sur tout l'objet : ils servent à le retrouver dans l'image suivante. */
export function coeur(m, n = 8) {
  let b = Uint8Array.from(m, (v) => v > 140), P = [], a = b; const mini = Math.max(12, b.reduce((s, v) => s + v, 0) * 0.14); // on ronge les bords : ce qui reste est loin du décor, même si l'objet a bougé
  for (let tour = 0; tour < 24; tour++) { const c = new Uint8Array(b.length); let reste = 0; for (let y = 1; y < COTE - 1; y++) for (let x = 1; x < COTE - 1; x++) { const o = y * COTE + x; if (a[o] && a[o - 1] && a[o + 1] && a[o - COTE] && a[o + COTE]) { c[o] = 1; reste++; } } if (reste < mini) break; a = c; }
  for (let i = 0; i < a.length; i++) if (a[i]) P.push([((i % COTE) + 0.5) / COTE, (Math.floor(i / COTE) + 0.5) / COTE]); if (!P.length) return [];
  return eloignes(P, n);
}
/** n points bien écartés les uns des autres. */
function eloignes(P, n) {
  if (!P.length) return []; const r = [P[P.length >> 1]], d = P.map(() => Infinity); while (r.length < Math.min(n, P.length)) { const [x, y] = r.at(-1); let mieux = 0, k = 0; P.forEach(([u, v], i) => { d[i] = Math.min(d[i], (u - x) ** 2 + (v - y) ** 2); if (d[i] > mieux) { mieux = d[i]; k = i; } }); if (!mieux) break; r.push(P[k]); } return r;
}
/** Distance signée au bord de l'objet (128 = le bord) : entre deux mesures, la forme peut ainsi glisser et se déformer en douceur. */
export function contour(m) {
  const n = COTE, passer = (f) => { // distance au carré jusqu'au point allumé le plus proche, ligne par ligne puis colonne par colonne
    const d = new Float32Array(n * n), v = new Int16Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
    for (const [pas, saut] of [[1, n], [n, 1]]) for (let q = 0; q < n; q++) { const o = q * saut; for (let i = 0; i < n; i++) g[i] = pas === 1 ? f(o + i) : d[o + i * pas]; let k = 0; v[0] = 0; z[0] = -1e9; z[1] = 1e9;
      for (let i = 1; i < n; i++) { let s; while ((s = (g[i] + i * i - g[v[k]] - v[k] * v[k]) / (2 * i - 2 * v[k])) <= z[k]) k--; v[++k] = i; z[k] = s; z[k + 1] = 1e9; } k = 0; for (let i = 0; i < n; i++) { while (z[k + 1] < i) k++; d[o + i * pas] = (i - v[k]) ** 2 + g[v[k]]; } }
    return d; };
  const dehors = passer((i) => (m[i] > 127 ? 0 : 1e6)), dedans = passer((i) => (m[i] > 127 ? 1e6 : 0)); return Uint8Array.from(m, (_, i) => borner(128 + 3 * (Math.sqrt(dedans[i]) - Math.sqrt(dehors[i])), 0, 255));
}
const centre = (m) => { let x = 0, y = 0, n = 0; for (let i = 0; i < m.length; i++) if (m[i] > 127) { x += i % COTE; y += Math.floor(i / COTE); n++; } return n ? [x / n, y / n] : null; };
const aire = (m) => { let s = 0; for (const v of m) s += v > 127; return s; };
/** Autour du masque d'avant : l'objet ne peut pas sauter à l'autre bout de l'image. */
function voisinage(m, r = 40) { let a = Uint8Array.from(m, (v) => v > 100); for (const pas of [1, COTE]) { const c = new Uint8Array(a.length); for (let y = 0; y < COTE; y++) for (let x = 0; x < COTE; x++) { let v = 0; const p = pas === 1 ? x : y; for (let k = Math.max(0, p - r); k <= Math.min(COTE - 1, p + r) && !v; k += 2) v = a[pas === 1 ? y * COTE + k : k * COTE + x]; c[y * COTE + x] = v; } a = c; } return a; }
const PETIT = 128, loupe = document.createElement('canvas'); loupe.width = loupe.height = PETIT;
/** Image réduite à 128 × 128, pour mesurer les déplacements. */
export function reduire(toile) { const x = loupe.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(toile, 0, 0, PETIT, PETIT); return x.getImageData(0, 0, PETIT, PETIT).data; }
/** Déplacement de l'objet entre deux images réduites : on cherche où ses couleurs se retrouvent le mieux. En points du masque. */
export function glisse(A, B, masque, r = 20) {
  const Q = []; for (let y = 1; y < PETIT; y++) for (let x = 1; x < PETIT; x++) if (masque[2 * y * COTE + 2 * x] > 140) Q.push([x, y]); if (Q.length < 8) return [0, 0];
  const pas = Math.max(1, Math.floor(Q.length / 220)), P = Q.filter((_, i) => i % pas === 0); let mieux = Infinity, R = [0, 0];
  const essayer = (dx, dy) => { let s = 0, n = 0; for (const [x, y] of P) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= PETIT || Y >= PETIT) continue; const o = (y * PETIT + x) * 4, q = (Y * PETIT + X) * 4; s += Math.min(120, Math.abs(A[o] - B[q]) + Math.abs(A[o + 1] - B[q + 1]) + Math.abs(A[o + 2] - B[q + 2])); n++; } if (n < P.length * 0.5) return; const c = s / n + Math.hypot(dx, dy) * 0.25; if (c < mieux) { mieux = c; R = [dx, dy]; } };
  for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) essayer(dx, dy); const [x, y] = R; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) essayer(x + i, y + j); return [R[0] * 2, R[1] * 2];
}
const deplacer = (m, [dx, dy]) => { if (!dx && !dy) return m; const r = new Uint8Array(m.length); for (let y = Math.max(0, dy); y < Math.min(COTE, COTE + dy); y++) for (let x = Math.max(0, dx); x < Math.min(COTE, COTE + dx); x++) r[y * COTE + x] = m[(y - dy) * COTE + x - dx]; return r; };
/** Points de décor autour du masque, à bonne distance : ils empêchent la découpe de déborder. */
function autour(m, n = 8) {
  const d = contour(m), P = []; for (let y = 2; y < COTE; y += 3) for (let x = 2; x < COTE; x += 3) { const e = (128 - d[y * COTE + x]) / 3; if (e > 14 && e < 24) P.push([(x + 0.5) / COTE, (y + 0.5) / COTE]); }
  return eloignes(P, n);
}
/** Couleurs de l'objet (part de chaque teinte) : une découpe qui a glissé sur le décor n'a plus les mêmes. */
export function teintes(I, m) { const h = new Float32Array(216); let n = 0; for (let y = 0; y < PETIT; y++) for (let x = 0; x < PETIT; x++) if (m[2 * y * COTE + 2 * x] > 127) { const o = (y * PETIT + x) * 4; h[Math.min(5, I[o] / 43 | 0) * 36 + Math.min(5, I[o + 1] / 43 | 0) * 6 + Math.min(5, I[o + 2] / 43 | 0)]++; n++; } return h.map((v) => v / (n || 1)); }
const pareil = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.sqrt(a[i] * b[i]); return s; };
/** Garde les points dont la couleur est restée celle de l'objet : ailleurs, il n'y est plus. */
function trier(P, I, av) {
  const [, , , dx, dy] = av, moy = (T, x, y) => { const c = [0, 0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const o = (borner(y + j, 0, PETIT - 1) * PETIT + borner(x + i, 0, PETIT - 1)) * 4; for (let k = 0; k < 3; k++) c[k] += T[o + k] / 9; } return c; }, ecart = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  return P.filter((p) => { const x = Math.floor(p[0] * PETIT), y = Math.floor(p[1] * PETIT), c = moy(I, x, y), e = ecart(c, moy(av[0], x - Math.round(dx / 2), y - Math.round(dy / 2))); let o = 999, f = 999; for (const q of av[1]) o = Math.min(o, ecart(c, q)); for (const q of av[2]) f = Math.min(f, ecart(c, q)); return e < 40 || (e < 110 && o <= f); });
}
/** Ce qu'il faut retenir d'une image découpée : ses couleurs dans l'objet et juste autour. */
function memoire(I, m) { const d = contour(m), O = [], F = []; for (let y = 1; y < PETIT; y += 2) for (let x = 1; x < PETIT; x += 2) { const v = (d[2 * y * COTE + 2 * x] - 128) / 3, o = (y * PETIT + x) * 4, c = [I[o], I[o + 1], I[o + 2]]; if (v > 3) O.push(c); else if (v < -5 && v > -36) F.push(c); } return [I, O, F, 0, 0]; }
/** Masque suivant : l'objet retrouvé dans la nouvelle image à partir du précédent, déjà déplacé. I : image réduite, ref : couleurs de départ. */
export function suivant(toile, avant, I, ref, av) {
  vue = null; // la même toile sert à toutes les images de la vidéo : il faut la relire
  let P = coeur(avant, 12); if (!P.length) return avant; const surs = trier(P, I, av); if (surs.length > 2) P = surs; P = P.slice(0, 8); const v = voisinage(avant), a = Math.max(1, aire(avant)), non = autour(avant).map((p) => ({ points: [p], gomme: true })), garde = pareil(ref, teintes(I, avant));
  for (const l of [P, P.slice(0, 3)]) { // chaque point est un trait à part : un seul long trait déborderait sur le décor
    const m = segmenter(toile, [...l.map((p) => ({ points: [p] })), ...non]); for (let i = 0; i < m.length; i++) if (!v[i]) m[i] = 0; const q = aire(m) / a, t = pareil(ref, teintes(I, m)); if (q > 0.45 && q < 2.1 && t > garde - 0.12) return m;
  }
  return avant;
}
/** Suit l'objet dans tout le passage, vers l'avant puis vers l'arrière à partir de l'instant s0. Renvoie l'identifiant gardé avec le fichier. */
export async function decouper(m, de, a, s0, depart, suivi, signal) {
  await chargerDecoupe(); const id = nouvelId(); m.decoupes ??= {};
  if (m.genre === 'image') { m.decoupes[id] = { de: 0, a: Infinity, T: [0], M: [contour(depart)], C: [null] }; garder(m); return id; }
  const ips = 15, cles = a - de > 25 ? 5 : a - de > 12 ? 4 : 3, T = [], M = [], vues = [], total = Math.max(0.01, a - de), base = reduire(await imageA(m, s0)); let cour = depart, vu = base, k = 0; const ref = teintes(base, depart); let av = memoire(base, depart);
  // Le déplacement est mesuré à chaque image, la forme n'est redécoupée que 3 à 5 fois par seconde (c'est la partie lente)
  const avancer = (c) => { const n = reduire(c); const [x, y] = glisse(vu, n, cour); cour = deplacer(cour, [x, y]); av[3] += x; av[4] += y; vu = n; if (++k % cles) return false; cour = suivant(c, cour, n, ref, av); av = memoire(n, cour); return true; };
  const petit = (c) => { const p = document.createElement('canvas'); p.width = c.width; p.height = c.height; p.getContext('2d').drawImage(c, 0, 0); return p; };
  // Avant l'image peinte : on range des petits morceaux, puis on les remonte à l'envers
  for (let fin = s0; fin > de + 0.02 && s0 - de > 0.04;) { const debut = Math.max(de, fin - 2); vues.length = 0; await parcourir(m, debut, fin, 512, (_, t, c) => { if (t < fin - 0.01) vues.push([t, petit(c)]); }, { ips, signal, gris: false }); const l = []; while (vues.length) { const [t, c] = vues.pop(); if (avancer(c) || !vues.length) l.push([t, cour]); c.width = 1; suivi?.((s0 - t) / total); await new Promise((r) => setTimeout(r)); } T.unshift(...l.map((x) => x[0]).reverse()); M.unshift(...l.map((x) => x[1]).reverse()); fin = debut; if (debut === de) break; }
  cour = depart; vu = base; av = memoire(base, depart); k = 0; let premier = true; await parcourir(m, s0, a, 512, async (_, t, c) => { const cle = premier || avancer(c); premier = false; if (cle || t > a - 1.5 / ips) { T.push(t); M.push(cour); } suivi?.((t - de) / total); }, { ips, signal, gris: false });
  if (!T.length) { T.push(s0); M.push(depart); } m.decoupes[id] = { de, a, T, M: M.map(contour), C: M.map(centre) }; garder(m); return id;
}
const toile = document.createElement('canvas'); let montre = '';
/** Toile du masque à l'instant source s, ou null si ce clip n'a pas de découpe gardée. */
export function masqueDecoupe(clip, s) {
  const z = medias.get(clip.media)?.decoupes?.[clip.decoupe]; if (!z) return null; const { T, M, C } = z; let k = 0; while (k + 1 < T.length && T[k + 1] <= s) k++;
  const n = Math.min(k + 1, T.length - 1), u = n > k ? borner((s - T[k]) / (T[n] - T[k]), 0, 1) : 0, cle = `${clip.decoupe}|${k}|${u.toFixed(2)}`; if (montre === cle) return toile; montre = cle;
  const [dx, dy] = C[k] && C[n] ? [C[n][0] - C[k][0], C[n][1] - C[k][1]] : [0, 0], r = new Uint8Array(COTE * COTE), lire = (m, x, y) => { x = borner(x, 0, COTE - 1.001); y = borner(y, 0, COTE - 1.001); const i = x | 0, j = y | 0, a = x - i, b = y - j, o = j * COTE + i; return (m[o] * (1 - a) + m[o + 1] * a) * (1 - b) + (m[o + COTE] * (1 - a) + m[o + COTE + 1] * a) * b; };
  for (let y = 0; y < COTE; y++) for (let x = 0; x < COTE; x++) { const d = lire(M[k], x - dx * u, y - dy * u) * (1 - u) + (u ? lire(M[n], x + dx * (1 - u), y + dy * (1 - u)) * u : 0); r[y * COTE + x] = borner(128 + (d - 128) * 28, 0, 255); }
  return peindre(r, toile);
}
export function peindre(m, c = document.createElement('canvas'), [r, v, b] = [255, 255, 255], teinte = false) {
  c.width = c.height = COTE; const x = c.getContext('2d'), im = x.createImageData(COTE, COTE); for (let i = 0; i < m.length; i++) { im.data[i * 4] = teinte ? r : m[i]; im.data[i * 4 + 1] = teinte ? v : m[i]; im.data[i * 4 + 2] = teinte ? b : m[i]; im.data[i * 4 + 3] = teinte ? m[i] : 255; } x.putImageData(im, 0, 0); return c;
}
