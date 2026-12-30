// Fichiers importés : lecture des informations, vignettes, forme d'onde, enregistrement sur l'appareil.
import * as MB from '../vendor/mediabunny.js';
import { nouvelId } from './projet.js';

export const medias = new Map(); // id -> { id, nom, genre, fichier, duree, largeur, hauteur, ips, son, url, vignettes, ondes }

// ---------- Base locale ----------
let base;
const ouvrir = () => (base ??= new Promise((ok, non) => {
  const r = indexedDB.open('braise', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('projets', { keyPath: 'id' }); r.result.createObjectStore('medias', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error);
}));
const requete = async (magasin, mode, fn) => {
  const tr = (await ouvrir()).transaction(magasin, mode), r = fn(tr.objectStore(magasin));
  return new Promise((ok, non) => { tr.oncomplete = () => ok(r?.result); tr.onerror = tr.onabort = () => non(tr.error ?? r?.error); });
};
export const lireProjets = () => requete('projets', 'readonly', (m) => m.getAll());
export const ecrireProjet = (p) => requete('projets', 'readwrite', (m) => m.put(p));
export async function supprimerProjet(id) {
  await requete('projets', 'readwrite', (m) => m.delete(id));
  await nettoyer();
}
/** Efface les fichiers qui ne servent plus à aucun projet. */
export async function nettoyer() {
  const utiles = new Set((await lireProjets()).flatMap((p) => p.medias ?? []));
  for (const id of await requete('medias', 'readonly', (m) => m.getAllKeys())) if (!utiles.has(id)) await requete('medias', 'readwrite', (m) => m.delete(id));
}
/** Reprend la copie gardée sur l'appareil quand le fichier d'origine n'est plus lisible. */
export async function relire(m) {
  const copie = await requete('medias', 'readonly', (s) => s.get(m.id));
  if (copie?.fichier) m.fichier = copie.fichier;
  m.url = URL.createObjectURL(m.fichier); // l'ancienne adresse peut encore servir à un autre lecteur : on ne la ferme pas
}
async function enregistrer(m) {
  const { url, vignettes, ondes, image, entree, ...reste } = m;
  await requete('medias', 'readwrite', (s) => s.put(reste));
}
export async function chargerMedias(ids) {
  const manquants = [];
  for (const id of ids) {
    if (medias.has(id)) continue;
    const m = await requete('medias', 'readonly', (s) => s.get(id));
    if (m) { medias.set(id, m); await preparer(m); } else manquants.push(id);
  }
  return manquants;
}

// ---------- Lecture ----------
export const ouvrirEntree = (m) => new MB.Input({ source: new MB.BlobSource(m.fichier), formats: MB.ALL_FORMATS });

async function preparer(m) {
  m.url ??= URL.createObjectURL(m.fichier);
  if (m.genre === 'image' && !m.image) m.image = await createImageBitmap(m.fichier);
}

/** Importe un fichier. Rejette avec un message clair s'il est illisible. */
export async function importer(fichier, { temporaire = false, nom = fichier.name } = {}) {
  const m = { id: nouvelId(), nom: nom || 'Sans nom', fichier, genre: null, duree: 0, son: false };
  if (fichier.type.startsWith('image/') && !/gif/.test(fichier.type)) {
    m.genre = 'image'; m.duree = 3;
    try { await preparer(m); } catch { throw new Error(`« ${m.nom} » : ce format d'image n'est pas lu par ton navigateur. Essaie en JPG ou PNG.`); }
    // Les très grandes images dépassent la mémoire des téléphones
    if (Math.max(m.image.width, m.image.height) > 4096) {
      const k = 4096 / Math.max(m.image.width, m.image.height);
      m.image = await createImageBitmap(m.image, { resizeWidth: Math.round(m.image.width * k), resizeHeight: Math.round(m.image.height * k), resizeQuality: 'high' });
    }
    m.largeur = m.image.width; m.hauteur = m.image.height;
  } else {
    const e = ouvrirEntree(m); let v, a;
    try {
      v = await e.getPrimaryVideoTrack(); a = await e.getPrimaryAudioTrack();
      if (!v && !a) throw 0;
      m.duree = await e.computeDuration();
    } catch { throw new Error(`« ${m.nom} » n'est pas une vidéo ou un son lisible. Formats acceptés : MP4, MOV, WebM, MKV, MP3, WAV, M4A, OGG.`); }
    if (v) {
      if (!await v.canDecode()) throw new Error(`« ${m.nom} » : ton navigateur ne sait pas lire ce type de vidéo (${await v.getCodec() ?? 'inconnu'}). Essaie avec Chrome, Edge ou Safari à jour.`);
      m.genre = 'video'; m.largeur = await v.getDisplayWidth(); m.hauteur = await v.getDisplayHeight();
      m.ips = Math.round((await v.computePacketStats(200)).averagePacketRate * 100) / 100;
      m.duree = Math.min(m.duree, await v.computeDuration());
    } else m.genre = 'son';
    m.son = !!a && await a.canDecode();
    if (!v && !m.son) throw new Error(`« ${m.nom} » : ton navigateur ne sait pas lire ce type de son.`);
    e.dispose();
    await preparer(m);
  }
  medias.set(m.id, m);
  if (!temporaire) {
    try { await enregistrer(m); } catch (e) { console.warn('Enregistrement du fichier', e); m.nonEnregistre = e?.name === 'QuotaExceededError' ? 'place' : 'refus'; }
  }
  return m;
}

/** Vignettes de la frise et forme d'onde, calculées en arrière-plan. */
const enCours = new Map();
export function apercus(m, pret) {
  if (enCours.has(m.id)) return;
  enCours.set(m.id, true);
  (async () => {
    if (m.genre === 'image') { m.vignettes = { pas: Infinity, l: m.largeur, h: m.hauteur, liste: [m.image] }; pret(); return; }
    const e = ouvrirEntree(m);
    try {
      if (m.genre === 'video') {
        const v = await e.getPrimaryVideoTrack(), n = Math.max(1, Math.min(80, Math.ceil(m.duree))), pas = m.duree / n, h = 144, l = Math.round((h * m.largeur) / m.hauteur);
        m.vignettes = { pas, l, h, liste: [] };
        const debut = await v.getFirstTimestamp();
        let i = 0;
        for await (const s of new MB.VideoSampleSink(v).samplesAtTimestamps(Array.from({ length: n }, (_, k) => debut + k * pas))) {
          const c = document.createElement('canvas'); c.width = l; c.height = h;
          if (s) { s.draw(c.getContext('2d'), 0, 0, l, h); s.close(); }
          m.vignettes.liste.push(c);
          if (++i % 6 === 1) pret();
        }
        pret();
      }
      if (m.son) {
        const PAR_S = 50, o = new Float32Array(Math.ceil(m.duree * PAR_S) + 1); m.ondes = { parS: PAR_S, o, version: 0 };
        let derniere = 0;
        for await (const { buffer: b, timestamp: t0 } of new MB.AudioBufferSink(await e.getPrimaryAudioTrack()).buffers()) {
          const d = b.getChannelData(0), pasE = b.sampleRate / PAR_S;
          for (let i = 0; i < d.length; i += 4) { const k = Math.floor(t0 * PAR_S + i / pasE); if (k >= 0 && k < o.length) o[k] = Math.max(o[k], Math.abs(d[i])); }
          if (t0 - derniere > 20) { derniere = t0; m.ondes.version++; pret(); }
        }
        m.ondes.version++; pret();
      }
    } catch (x) { console.warn('Aperçu incomplet', m.nom, x); }
    e.dispose();
  })();
}
