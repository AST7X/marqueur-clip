// Mesure la distance de chaque point d'une image (Depth Anything V2 Small, licence Apache 2.0). Tourne à part pour ne pas figer l'écran.
import * as ort from '../vendor/ia/ort.js';
import { reduire, pinceau } from './grilles.js';
import { modele } from './modeles.js';
const ici = new URL('../vendor/', import.meta.url).href;
ort.env.wasm.wasmPaths = { mjs: `${ici}ia/ort-wasm.js`, wasm: `${ici}ia/ort-wasm.wasm` };
ort.env.wasm.numThreads = 1;
let session;
/** Le modèle est coupé en deux : l'hébergeur refuse les fichiers de plus de 25 Mo. */
async function ouvrir() {
  const parts = await Promise.all([1, 2].map(async (i) => { return new Uint8Array(await (await modele(`profondeur/profondeur-${i}.bin`)).arrayBuffer()); }));
  const tout = new Uint8Array(parts[0].length + parts[1].length); tout.set(parts[0]); tout.set(parts[1], parts[0].length);
  return ort.InferenceSession.create(tout, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}
let g, petit;
/** j : image du clip (JPEG ou bitmap). Donne la petite image de repère et, si mesure, les distances réduites et leur échelle. */
let file = Promise.resolve(); onmessage = (e) => { file = file.then(() => traiter(e)); }; // le réseau ne sait faire qu'une image à la fois : celle de l'écran passe entre deux images de l'analyse
const traiter = async ({ data: { n, fils, j, mesure, L, H, l, h, rl, rh } }) => {
  try {
    const im = j instanceof ImageBitmap ? j : await createImageBitmap(new Blob([j], { type: 'image/jpeg' })); if (petit?.canvas.width !== rl || petit.canvas.height !== rh) petit = pinceau(rl, rh); petit.drawImage(im, 0, 0, rl, rh); const I = new Uint8Array(petit.getImageData(0, 0, rl, rh).data);
    if (!mesure) { im.close(); return postMessage({ n, r: { I } }, [I.buffer]); }
    if (g?.canvas.width !== L || g.canvas.height !== H) g = pinceau(L, H); g.drawImage(im, 0, 0, L, H); im.close(); const pixels = g.getImageData(0, 0, L, H).data;
    if (!session && self.crossOriginIsolated) ort.env.wasm.numThreads = fils; session ??= ouvrir().catch((e) => { session = null; throw e; }); const s = await session, N = L * H, x = new Float32Array(3 * N), moy = [0.485, 0.456, 0.406], ec = [0.229, 0.224, 0.225];
    for (let c = 0; c < 3; c++) for (let i = 0; i < N; i++) x[c * N + i] = (pixels[i * 4 + c] / 255 - moy[c]) / ec[c];
    const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, L]) }), d = reduire(r[s.outputNames[0]].data, L, H, l, h);
    const tri = Float32Array.from(d).sort(), E = Math.max(1e-3, tri.at(-1)), D = new Uint16Array(d.length); for (let o = 0; o < d.length; o++) D[o] = Math.min(1, Math.max(0, d[o] / E)) * 65535;
    postMessage({ n, r: { I, D, E, bas: tri[Math.floor(tri.length * 0.01)], haut: tri[Math.floor(tri.length * 0.995)] } }, [I.buffer, D.buffer]);
  } catch (e) { postMessage({ n, erreur: String(e?.message ?? e) }); }
};
