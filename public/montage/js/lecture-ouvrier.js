// Lit ce qui est écrit dans une vidéo, à côté de la page (PaddleOCR PP-OCRv3, licence Apache 2.0). Sert à trouver les kills.
import * as ort from '../vendor/ia/ort.js';
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { modele } from './modeles.js';
import { ouvrirEntree } from './medias.js';
import { pinceau } from './grilles.js';
import { imageA, imagesA } from './parcours.js';
import { killDansLignes, regrouperKills } from './mots-kills.js';

const ici = new URL('../vendor/', import.meta.url).href; ort.env.wasm.wasmPaths = { mjs: `${ici}ia/ort-wasm.js`, wasm: `${ici}ia/ort-wasm.wasm` }; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
let outils;
const ouvrir = () => (outils ??= (async () => {
  const session = async (n) => ort.InferenceSession.create(new Uint8Array(await (await modele(`lecture/${n}`)).arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  const [trouver, lecteur, signes] = await Promise.all([session('trouver.onnx'), session('lire.onnx'), fetch(`${ici}lecture/signes.txt`).then((r) => r.text())]); return { trouver, lecteur, signes: ['', ...signes] };
})().catch((e) => { outils = null; throw e; }));
const passer = async (s, x, dims) => { const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, dims) }); return r[s.outputNames[0]]; };
const L = 640; let g, bande, pleine, lues = [];
/** L'image entière, d'abord : Safari ignore le recadrage quand on dessine une image de vidéo, il faut découper dans une copie. */
function copier(im, l, h) { const k = Math.min(1, 1920 / Math.max(l, h)), a = Math.round(l * k), b = Math.round(h * k); if (pleine?.canvas.width !== a || pleine.canvas.height !== b) pleine = pinceau(a, b); im.draw(pleine, 0, 0, a, b); return [pleine.canvas, a, b]; }
/** Lignes de texte d'une partie de l'image : [{ texte, sur, x, y, h }], places entre 0 et 1 dans cette partie. */
async function lignes(image, zone, largeur, hauteur) {
  const [im, l, h] = copier(image, largeur, hauteur), { trouver, lecteur, signes } = await ouvrir(), [zx, zy, zl, zh] = zone, H = Math.max(64, Math.round((L * zh * h) / (zl * l) / 32) * 32); if (g?.canvas.width !== L || g.canvas.height !== H) g = pinceau(L, H); g.drawImage(im, zx * l, zy * h, zl * l, zh * h, 0, 0, L, H);
  const p = g.getImageData(0, 0, L, H).data, N = L * H, x = new Float32Array(3 * N), M = [0.485, 0.456, 0.406], E = [0.229, 0.224, 0.225]; for (let c = 0; c < 3; c++) for (let i = 0; i < N; i++) x[c * N + i] = (p[i * 4 + c] / 255 - M[c]) / E[c];
  const carte = (await passer(trouver, x, [1, 3, H, L])).data, vu = new Uint8Array(N), blocs = [], pile = [];
  for (let o = 0; o < N; o++) {
    if (vu[o] || carte[o] < 0.3) continue; let xa = L, xb = 0, ya = H, yb = 0, n = 0; pile.push(o); vu[o] = 1;
    while (pile.length) { const q = pile.pop(), qx = q % L, qy = (q / L) | 0; n++; if (qx < xa) xa = qx; if (qx > xb) xb = qx; if (qy < ya) ya = qy; if (qy > yb) yb = qy; for (const v of [qx && q - 1, qx < L - 1 && q + 1, q - L, q + L]) if (v !== false && v >= 0 && v < N && !vu[v] && carte[v] >= 0.3) { vu[v] = 1; pile.push(v); } }
    const e = yb - ya + 1, m = e * 0.75; if (n > 30 && xb - xa > e * 1.2 && Math.abs((xa + xb) / 2 / L - 0.5) < 0.34) blocs.push([xa - m, ya - m, xb + m, yb + m]);
  }
  const sortie = [], avant = lues; lues = [];
  for (const [xa, ya, xb, yb] of blocs.sort((a, b) => b[3] - b[1] - (a[3] - a[1])).slice(0, 6)) {
    // Un texte qui n'a pas bougé depuis l'image d'avant n'est pas relu
    const meme = avant.find((x) => [xa, ya, xb, yb].every((v, i) => Math.abs(v - x.b[i]) < 2.5)); if (meme) { lues.push(meme); if (meme.ligne) sortie.push(meme.ligne); continue; }
    const bl = Math.round(Math.max(48, Math.min(480, (48 * (xb - xa)) / (yb - ya))) / 8) * 8; if (bande?.canvas.width !== bl) bande = pinceau(bl, 48); const kx = (zl * l) / L, ky = (zh * h) / H, X = Math.max(0, zx * l + xa * kx), Y = Math.max(0, zy * h + ya * ky);
    bande.drawImage(im, X, Y, Math.min(l - X, (xb - xa) * kx), Math.min(h - Y, (yb - ya) * ky), 0, 0, bl, 48); const q = bande.getImageData(0, 0, bl, 48).data, y = new Float32Array(3 * 48 * bl); for (let i = 0; i < 48 * bl; i++) for (let c = 0; c < 3; c++) y[c * 48 * bl + i] = q[i * 4 + 2 - c] / 127.5 - 1;
    const r = await passer(lecteur, y, [1, 3, 48, bl]), [, T, C] = r.dims; let texte = '', dernier = 0, somme = 0, n = 0;
    for (let t = 0; t < T; t++) { let k = 0, v = -1; for (let c = 0; c < C; c++) if (r.data[t * C + c] > v) { v = r.data[t * C + c]; k = c; } if (k && k !== dernier) { texte += signes[k]; somme += v; n++; } dernier = k; }
    const ligne = n ? { texte, sur: somme / n, x: (xa + xb) / 2 / L, y: (ya + yb) / 2 / H, h: (yb - ya) / 2.5 / H } : null; if (ligne) sortie.push(ligne); lues.push({ b: [xa, ya, xb, yb], ligne });
  }
  return sortie;
}
/** Le jeu écrit les kills au milieu, sous le personnage. Une vidéo déjà recadrée en vertical les montre sur toute sa largeur. */
const zoneDe = (l, h) => (l / h > 1.2 ? [0.28, 0.56, 0.44, 0.32] : [0.02, 0.45, 0.96, 0.45]);
const PAS = 0.5;
/** Instants à regarder. Sur une longue partie (grand pas), on prend les images complètes du fichier : elles se lisent seules, c'est bien plus rapide. Un peu après, pour que Safari reçoive aussi l'image suivante : seule, il ne la rend pas. */
async function instants(v, de, a, pas) {
  const T = [], debut = Math.max(de, await v.getFirstTimestamp()) + 0.02, cles = []; if (pas > PAS) { const s = new MB.EncodedPacketSink(v), o = { metadataOnly: true }; for (let p = (await s.getKeyPacket(debut, o)) ?? (await s.getFirstPacket(o)); p && p.timestamp < a; p = await s.getNextKeyPacket(p, o)) cles.push(p.timestamp); }
  for (let t = debut, i = 0; t < a;) { T.push(t); let c = null; while (i < cles.length && cles[i] < t + pas * 1.3) { if (cles[i] > t + pas * 0.5) c = cles[i]; i++; } t = c === null ? t + pas : c + 0.05; } return T;
}
const arrete = new Set(); let suite = Promise.resolve();
// Une recherche à la fois : elles partagent les mêmes toiles
onmessage = ({ data }) => { if (data.arret) arrete.add(data.n); else suite = suite.then(() => chercher(data)); };
async function chercher({ n, source, de, a, pas = PAS, repos = 0 }) {
  let e;
  try {
    if (arrete.has(n)) throw new Error('Arrêté'); await ouvrir(); postMessage({ n, part: 0 }); e = ouvrirEntree(source, true); const v = await e.getPrimaryVideoTrack(), l = await v.getDisplayWidth(), h = await v.getDisplayHeight(), puits = new MB.VideoSampleSink(v), zone = zoneDe(l, h), vus = [], T = await instants(v, de, a, pas);
    const kill = async (s) => { const k = killDansLignes(await lignes(s, zone, l, h)); s.close(); return k; }; lues = []; let i = 0;
    for await (const s of imagesA(puits, T)) { if (arrete.has(n)) { s?.close(); throw new Error('Arrêté'); } const t = T[i++], t0 = performance.now(); vus.push({ t, kill: s ? await kill(s) : null }); postMessage({ n, part: i / T.length }); if (repos) await new Promise((ok) => setTimeout(ok, (performance.now() - t0) * repos)); }
    // L'instant exact : on coupe en deux plusieurs fois entre la dernière image sans le texte et la première avec
    const r = regrouperKills(vus, pas); for (const k of r) { let b = k.t, x = vus[vus.findIndex((u) => u.t === k.t) - 1]?.t ?? Math.max(de, k.t - 0.02); while (b - x > 0.07) { const m = (x + b) / 2, s = await imageA(puits, m); postMessage({ n, part: 1 }); if (s && await kill(s)) b = m; else x = m; } k.t = Math.max(de, b - 0.05); }
    postMessage({ n, fini: true, r });
  } catch (x) { postMessage({ n, erreur: String(x?.message ?? x) }); } finally { arrete.delete(n); try { e?.dispose(); } catch {} }
}
