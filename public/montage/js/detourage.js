// Détourage automatique des personnes (MediaPipe, sur l'appareil). Chargé seulement à la première utilisation.
let outil, chargement;
export const detouragePret = () => !!outil;
export function chargerDetourage() {
  return chargement ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import('../vendor/detourage/vision.js');
    const ici = new URL('../vendor/detourage/', import.meta.url).href;
    outil = await ImageSegmenter.createFromOptions({ wasmLoaderPath: `${ici}vision_wasm_internal.js`, wasmBinaryPath: `${ici}vision_wasm_internal.wasm` },
      { baseOptions: { modelAssetPath: `${ici}selfie.tflite`, delegate: 'CPU' }, runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  })().catch((e) => { chargement = null; throw e; });
}
const C = 256, petit = document.createElement('canvas'), masque = document.createElement('canvas');
petit.width = petit.height = masque.width = masque.height = C;
/** Renvoie une toile 256×256 (blanc = personne), ou null tant que l'outil charge. */
export function masquePersonne(source, quandPret) {
  if (!outil) { chargerDetourage().then(quandPret, () => {}); return null; }
  const x = petit.getContext('2d', { willReadFrequently: true });
  if (source.draw) source.draw(x, 0, 0, C, C); else x.drawImage(source, 0, 0, C, C);
  const r = outil.segment(petit), m = r.confidenceMasks[0].getAsFloat32Array(), y = masque.getContext('2d'), im = y.createImageData(C, C);
  for (let i = 0; i < m.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = m[i] * 255; im.data[i * 4 + 3] = 255; }
  y.putImageData(im, 0, 0); r.close();
  return masque;
}
