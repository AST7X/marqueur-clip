// Ouvrier de l'analyse : lit la vidéo et suit le mouvement sans figer l'écran.
import { relever, affichage, sols } from './releve.js';
import { suivreArbres } from './arbres.js';

let pause = false; const reveils = [], libre = async () => { while (pause) await new Promise((r) => reveils.push(r)); };
const TACHES = {
  relever: (x, n) => relever(x, { libre, rendre: (morceau) => postMessage({ n, morceau }, morceau.J.map((j) => j.buffer)), suivi: (t) => postMessage({ n, t }) }),
  affichage, sols, arbres: ({ z, P }) => suivreArbres(z, P),
};
onmessage = async ({ data }) => {
  if (data.pause !== undefined) { pause = data.pause; if (!pause) for (const f of reveils.splice(0)) f(); return; }
  const { n, tache, ...x } = data; try { postMessage({ n, fini: true, r: await TACHES[tache](x, n) }); } catch (e) { postMessage({ n, erreur: String(e?.message ?? e) }); }
};
