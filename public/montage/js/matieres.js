// Matières que le rendu pose sur l'image. Feuilles, écorce, tissu et roche : photos de Poly Haven, licence CC0. L'herbe est dessinée brin par brin.
const NOMS = ['feuilles', 'ecorce', 'tissu', 'roche', 'herbe'], N = 1024;
let chargement;
/** r : quatre matières dans une image, une par canal ; herbe : à part. 128 = rien à changer. null tant qu'elles ne sont pas chargées. */
export let matieres = null;
export function chargerMatieres() {
  return chargement ??= (async () => {
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }), r = new Uint8Array(N * N * 4), herbe = new Uint8Array(N * N);
    await Promise.all(NOMS.map(async (nom, k) => { const q = await fetch(new URL(`../vendor/matieres/${nom}.jpg`, import.meta.url)); if (!q.ok) throw new Error(`Matière ${nom} : ${q.status}`); const im = await createImageBitmap(await q.blob()); g.drawImage(im, 0, 0, N, N); im.close(); const d = g.getImageData(0, 0, N, N).data; for (let i = 0; i < N * N; i++) if (k < 4) r[i * 4 + k] = d[i * 4]; else herbe[i] = d[i * 4]; }));
    c.width = c.height = 1; matieres = { N, r, herbe }; globalThis.dispatchEvent?.(new Event('reseau')); return matieres;
  })().catch((e) => { chargement = null; throw e; });
}
