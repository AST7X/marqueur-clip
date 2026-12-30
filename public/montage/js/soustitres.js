// Sous-titres automatiques (Whisper). Le modèle est téléchargé une fois ; la voix ne quitte jamais l'appareil.
import { pipeline, env } from '../vendor/ia/transformers.js';
const ici = new URL('../vendor/ia/', import.meta.url).href;
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = { mjs: `${ici}ort-wasm.js`, wasm: `${ici}ort-wasm.wasm` };
env.backends.onnx.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
let modele, nomModele;
/** Le site qui fournit le modèle refuse parfois une demande quand il est très sollicité : on réessaie un peu plus tard. Les fichiers déjà reçus sont gardés. */
async function insister(fn) { for (let i = 0; ; i++) try { return await fn(); } catch (e) { if (i === 3) throw e; await new Promise((r) => setTimeout(r, 2000 * 2 ** i)); } }
onmessage = async ({ data: { son, langue, precis } }) => {
  try {
    const nom = precis ? 'onnx-community/whisper-small_timestamped' : 'onnx-community/whisper-base_timestamped';
    if (nomModele !== nom) {
      const poids = new Map();
      modele = await insister(() => pipeline('automatic-speech-recognition', nom, { dtype: 'q8', device: 'wasm', progress_callback: (e) => {
        if (e.status !== 'progress') return;
        poids.set(e.file, [e.loaded, e.total]); let a = 0, b = 0; for (const [x, y] of poids.values()) { a += x; b += y; }
        postMessage({ etape: 'telechargement', avance: b ? a / b : 0, total: b });
      } }));
      nomModele = nom;
    }
    const mots = [], R = 16000, L = 28 * R;
    // Découpage aux moments les plus calmes, pour ne pas couper un mot
    for (let i = 0; i < son.length;) {
      let j = Math.min(son.length, i + L);
      if (j < son.length) { let calme = Infinity, mieux = j; for (let k = j - 6 * R; k < j; k += 800) { let e = 0; for (let q = -1600; q < 1600; q += 4) e += Math.abs(son[k + q]); if (e < calme) { calme = e; mieux = k; } } j = mieux; }
      const bout = son.subarray(i, j); let fort = 0; for (let k = 0; k < bout.length; k += 7) fort = Math.max(fort, Math.abs(bout[k]));
      if (fort > 0.01 && bout.length > R * 0.2) {
        const r = await modele(bout, { language: langue, task: 'transcribe', return_timestamps: 'word' });
        for (const c of r.chunks ?? []) { const m = c.text.trim(); if (m) mots.push({ m, t0: i / R + c.timestamp[0], t1: i / R + (c.timestamp[1] ?? c.timestamp[0] + 0.3) }); }
      }
      i = j; postMessage({ etape: 'ecoute', avance: i / son.length });
    }
    postMessage({ etape: 'fini', mots });
  } catch (e) { postMessage({ etape: 'erreur', message: String(e?.message ?? e) }); }
};
