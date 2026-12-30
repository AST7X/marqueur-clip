// Mesure la distance de chaque point d'une image (Depth Anything V2 Small, licence Apache 2.0). Tourne à part pour ne pas figer l'écran.
import * as ort from '../vendor/ia/ort.js';
const ici = new URL('../vendor/', import.meta.url).href;
ort.env.wasm.wasmPaths = { mjs: `${ici}ia/ort-wasm.js`, wasm: `${ici}ia/ort-wasm.wasm` };
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
let session;
/** Le modèle est coupé en deux : l'hébergeur refuse les fichiers de plus de 25 Mo. */
async function ouvrir() {
  const parts = await Promise.all([1, 2].map(async (i) => { const r = await fetch(`${ici}profondeur/profondeur-${i}.bin`); if (!r.ok) throw new Error(`Modèle de profondeur : ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }));
  const tout = new Uint8Array(parts[0].length + parts[1].length); tout.set(parts[0]); tout.set(parts[1], parts[0].length);
  return ort.InferenceSession.create(tout, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}
onmessage = async ({ data: { n, pixels, l, h } }) => {
  try {
    session ??= ouvrir().catch((e) => { session = null; throw e; }); const s = await session, N = l * h, x = new Float32Array(3 * N), moy = [0.485, 0.456, 0.406], ec = [0.229, 0.224, 0.225];
    for (let c = 0; c < 3; c++) for (let i = 0; i < N; i++) x[c * N + i] = (pixels[i * 4 + c] / 255 - moy[c]) / ec[c];
    const r = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, h, l]) }), d = new Float32Array(r[s.outputNames[0]].data);
    postMessage({ n, d }, [d.buffer]);
  } catch (e) { postMessage({ n, erreur: String(e?.message ?? e) }); }
};
