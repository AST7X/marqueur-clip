// Écrit la vidéo exportée sur l'appareil au fur et à mesure, pour les Safari qui n'ont pas createWritable.
let fichier;
onmessage = async ({ data: { ouvrir, data, position, fermer } }) => {
  try {
    if (ouvrir) fichier = await (await (await navigator.storage.getDirectory()).getFileHandle(ouvrir, { create: true })).createSyncAccessHandle();
    else if (data) { if (fichier.write(data, { at: position }) !== data.byteLength) throw new DOMException('Écriture incomplète', 'QuotaExceededError'); }
    else if (fermer) { fichier.flush(); fichier.close(); }
    postMessage({ ok: true });
  } catch (e) { postMessage({ nom: e.name, message: e.message }); }
};
