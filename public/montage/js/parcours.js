// Lecture d'une vidéo image par image, en petit. Marche dans la page et dans un ouvrier.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { ouvrirEntree } from './medias.js';
import { borner } from './projet.js';
import { toileDe } from './grilles.js';

export class Arret extends Error {}
/** Image à l'instant t. Safari peut ne rien rendre quand il ne reçoit qu'une image complète isolée : on redemande juste après, avec les suivantes. */
export const imageA = async (puits, t) => await puits.getSample(t) ?? await puits.getSample(t + 0.05) ?? await puits.getSample(t + 0.12);
/** Pareil pour une suite d'instants. */
export async function* imagesA(puits, instants) { let i = 0; for await (const s of puits.samplesAtTimestamps(instants)) { const t = instants[i++]; yield s ?? await imageA(puits, t + 0.05); } }
/** Donne à fn les images du fichier aux instants demandés, dans l'ordre. */
export async function instantanes(m, instants, fn) {
  const e = ouvrirEntree(m, true); try { const v = await e.getPrimaryVideoTrack(), d = await v.getFirstTimestamp(); for await (const s of imagesA(new MB.VideoSampleSink(v), instants.map((t) => Math.max(d, t)))) if (s) try { fn(s); } finally { s.close(); } } finally { e.dispose(); }
}
/** Parcourt les images d'un passage en petit : fn(toile, temps). Prend la version légère du fichier quand elle existe. */
export async function parcourir(m, de, a, cote, fn, { ips = 30, suivi, signal, gris = true } = {}) {
  const e = ouvrirEntree(m, true), v = await e.getPrimaryVideoTrack(), k = Math.min(1, cote / Math.max(m.largeur, m.hauteur)), l = Math.max(16, Math.round((m.largeur * k) / 2) * 2), h = Math.max(16, Math.round((m.hauteur * k) / 2) * 2);
  const toile = toileDe(l, h), x = toile.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'medium';
  let suivante = -Infinity, pause = performance.now();
  try {
    for await (const s of new MB.VideoSampleSink(v).samples(Math.max(de, await v.getFirstTimestamp()), a + 1e-3)) {
      const t = s.timestamp; if (t < suivante) { s.close(); continue; } suivante = t + 1 / ips - 0.004;
      s.draw(x, 0, 0, l, h); s.close();
      let im = null; if (gris) { const p = x.getImageData(0, 0, l, h).data, d = new Float32Array(l * h); for (let i = 0; i < d.length; i++) d[i] = (0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2]) / 255; im = { d, l, h }; }
      if (await fn(im, Math.max(0, t), toile) === false) break;
      if (signal?.aborted) throw new Arret('Arrêté');
      if (performance.now() - pause > 60) { pause = performance.now(); suivi?.(borner((t - de) / Math.max(0.01, a - de), 0, 1)); await new Promise((r) => setTimeout(r)); }
    }
  } finally { e.dispose(); toile.width = 1; }
  return { l, h };
}
