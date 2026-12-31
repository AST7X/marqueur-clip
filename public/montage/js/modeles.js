// Gros modèles d'IA de vendor/ : ils voyagent compressés (.gz) et sw.js les garde décompressés sur l'appareil. Un cinquième de téléchargement en moins, sans toucher à leur contenu.
/** Contenu décompressé de vendor/<chemin>, qu'il vienne du réseau ou de l'appareil. */
export async function modele(chemin) {
  const r = await fetch(new URL(`../vendor/${chemin}.gz`, import.meta.url)); if (!r.ok) throw new Error(`Modèle ${chemin} : ${r.status}`);
  return r.headers.has('x-brut') ? r : new Response(r.body.pipeThrough(new DecompressionStream('gzip')));
}
