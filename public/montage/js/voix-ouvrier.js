// Voix off : lit un texte à voix haute, à côté de la page (Supertonic 2, licence OpenRAIL-M : voir vendor/voix/LICENCE.txt).
import * as ort from '../vendor/ia/ort.js';
const ici = new URL('../vendor/', import.meta.url).href; ort.env.wasm.wasmPaths = { mjs: `${ici}ia/ort-wasm.js`, wasm: `${ici}ia/ort-wasm.wasm` }; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
export const CADENCE_VOIX = 44100; const BLOC = 512 * 6, CANAUX = 24 * 6, STYLE = 50 * 256, RYTHME = 8 * 16, PAS = 6;
let outils;
const ouvrir = (suivi) => (outils ??= (async () => {
  const lire = async (n) => { const r = await fetch(`${ici}voix/${n}`); if (!r.ok) throw new Error(`Voix : ${r.status}`); return r; }, { taille, places, signes } = await (await lire('index.json')).json(), tout = new Uint8Array(taille), part = Math.ceil(taille / 3); let recu = 0;
  await Promise.all([0, 1, 2].map(async (i) => { const f = (await lire(`voix-${i}.bin`)).body.getReader(); let o = i * part; for (let x; !(x = await f.read()).done;) { tout.set(x.value, o); o += x.value.length; recu += x.value.length; suivi(recu / taille); } if (o !== Math.min(taille, (i + 1) * part)) throw new Error('Voix : téléchargement incomplet'); }));
  const bout = (n) => tout.subarray(places[n][0], places[n][0] + places[n][1]), s = {}; for (const n of ['duration_predictor', 'text_encoder', 'vector_estimator', 'vocoder']) s[n] = await ort.InferenceSession.create(bout(n), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  return { ...s, signes, styles: new Float32Array(bout('voix').slice().buffer) };
})().catch((e) => { outils = null; throw e; }));
// Tirage normal reproductible : la même phrase est toujours dite pareil
const hasard = (g) => () => { let x = 0; while (!x) { g = (g * 48271) % 2147483647; x = g / 2147483647; } g = (g * 48271) % 2147483647; return Math.sqrt(-2 * Math.log(x)) * Math.cos((2 * Math.PI * g) / 2147483647); };
const T = (d, dims) => new ort.Tensor('float32', d, dims);
async function dire(o, texte, voix, vitesse, prise) {
  const dit = `<fr>${texte.normalize('NFKD').replace(/[’‘]/g, "'").replace(/[–—‑]/g, '-').replace(/[“”]/g, '"')}${/[.!?;:,"')]$/.test(texte) ? '' : '.'}</fr>`, ids = [...dit].map((c) => o.signes[c]).filter((x) => x !== undefined), n = ids.length, text_ids = new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, n]), text_mask = T(new Float32Array(n).fill(1), [1, 1, n]);
  const d0 = voix * (STYLE + RYTHME), style_ttl = T(o.styles.slice(d0, d0 + STYLE), [1, 50, 256]), style_dp = T(o.styles.slice(d0 + STYLE, d0 + STYLE + RYTHME), [1, 8, 16]);
  const duree = Object.values(await o.duration_predictor.run({ text_ids, style_dp, text_mask }))[0].data[0] / vitesse, text_emb = Object.values(await o.text_encoder.run({ text_ids, style_ttl, text_mask }))[0], long = Math.round(duree * CADENCE_VOIX), L = Math.ceil(long / BLOC), g = hasard(7 + prise * 101); let x = T(Float32Array.from({ length: CANAUX * L }, g), [1, CANAUX, L]); const latent_mask = T(new Float32Array(L).fill(1), [1, 1, L]);
  for (let k = 0; k < PAS; k++) x = Object.values(await o.vector_estimator.run({ noisy_latent: x, text_emb, style_ttl, text_mask, latent_mask, total_step: T(new Float32Array([PAS]), [1]), current_step: T(new Float32Array([k]), [1]) }))[0];
  return Object.values(await o.vocoder.run({ latent: x }))[0].data.slice(0, long);
}
let arrete = new Set();
onmessage = async ({ data: { n, arret, phrases, voix, vitesse, prise = 0 } }) => {
  if (arret) return void arrete.add(n);
  try {
    const o = await ouvrir((v) => postMessage({ n, charge: v })), sons = [], morceaux = []; let t = 0; for (const [i, p] of phrases.entries()) { if (arrete.has(n)) throw new Error('Arrêté'); const s = await dire(o, p.dit, voix, vitesse, prise); sons.push(s); morceaux.push({ texte: p.texte, de: t, a: t + s.length / CADENCE_VOIX }); t += s.length / CADENCE_VOIX + (i < phrases.length - 1 ? p.pause : 0); postMessage({ n, part: (i + 1) / phrases.length }); }
    const tout = new Float32Array(Math.ceil(t * CADENCE_VOIX)); let max = 0; for (const [i, s] of sons.entries()) { tout.set(s.subarray(0, tout.length - Math.round(morceaux[i].de * CADENCE_VOIX)), Math.round(morceaux[i].de * CADENCE_VOIX)); for (const v of s) if (Math.abs(v) > max) max = Math.abs(v); }
    if (max > 0) { const k = Math.min(4, 0.82 / max); for (let i = 0; i < tout.length; i++) tout[i] *= k; } postMessage({ n, fini: true, r: { son: tout, cadence: CADENCE_VOIX, morceaux } }, [tout.buffer]);
  } catch (x) { postMessage({ n, erreur: String(x?.message ?? x) }); } finally { arrete.delete(n); }
};
