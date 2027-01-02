// Fichiers importés : lecture des informations, vignettes, forme d'onde, enregistrement sur l'appareil.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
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
// Ce qui est calculé pour le montage va dans une base à part : réécrire le fichier d'origine à chaque fois serait trop lourd
let base2;
const preparations = async (mode, fn) => {
  const b = await (base2 ??= new Promise((ok, non) => { const r = indexedDB.open('braise-preparations', 1); r.onupgradeneeded = () => r.result.createObjectStore('m', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); }));
  const tr = b.transaction('m', mode), r = fn(tr.objectStore('m')); return new Promise((ok, non) => { tr.oncomplete = () => ok(r?.result); tr.onerror = tr.onabort = () => non(tr.error ?? r?.error); });
};
/** Garde ce qui a été préparé : version légère, vignettes, forme d'onde, mesure des tremblements. */
const fiche = (m) => ({ id: m.id, legere: m.legere, versionLegere: m.versionLegere, planche: m.planche, ondes: m.apercusFaits ? m.ondes : null, apercusFaits: m.apercusFaits, stab: m.stab, reliefs: m.reliefs, bandes: m.bandes, camera: m.camera, decoupes: m.decoupes, kills: m.kills, stylees: m.stylees });
export const garder = async (m) => {
  if (m.nonEnregistre || m.temporaire) return; const ecrire = (x) => preparations('readwrite', (s) => s.put(x));
  try { await ecrire(fiche(m)); } catch (e) { console.warn('Préparation non gardée', e); if (m.stylees?.length) await ecrire({ ...fiche(m), stylees: null }).catch(() => {}); } // plus de place ? la copie du style se refait, l'analyse est plus longue à refaire
};
// Analyses commencées, rangées par morceaux sous « fichier~passage~morceau » : si la page est fermée, elles reprennent où elles en étaient
const suite = (debut) => IDBKeyRange.bound(`${debut}~`, `${debut}~\uffff`);
export const garderPartiel = (m, cle, o) => (m.nonEnregistre || m.temporaire ? Promise.resolve() : preparations('readwrite', (s) => s.put({ ...o, id: `${m.id}~${cle}` })).catch((e) => console.warn('Analyse non gardée', e)));
/** Relit sur l'appareil les copies stylées : iOS perd parfois l'accès à un fichier déjà ouvert. */
export const relireCopies = async (m) => { const l = (await preparations('readonly', (s) => s.get(m.id)).catch(() => null))?.stylees; if (l) m.stylees = l; };
export const lirePartiels = (m) => preparations('readonly', (s) => s.getAll(suite(m.id))).catch(() => []);
export const oublierPartiels = (m) => preparations('readwrite', (s) => s.delete(suite(m.id))).catch(() => {});
export const analysesCommencees = async () => [...new Set((await preparations('readonly', (s) => s.getAllKeys()).catch(() => [])).filter((k) => String(k).includes('~')).map((k) => k.split('~')[0]))];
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
  for (const id of await preparations('readonly', (m) => m.getAllKeys())) if (!utiles.has(String(id).split('~')[0])) await preparations('readwrite', (m) => m.delete(id));
}
/** Reprend la copie gardée sur l'appareil quand le fichier d'origine n'est plus lisible. */
export async function relire(m) {
  const copie = await requete('medias', 'readonly', (s) => s.get(m.id));
  if (copie?.fichier) m.fichier = copie.fichier;
  m.url = URL.createObjectURL(m.fichier); // l'ancienne adresse peut encore servir à un autre lecteur : on ne la ferme pas
}
/** Garde le fichier sur l'appareil. */
export async function enregistrer(m) {
  const { url, urlLegere, vignettes, image, nonEnregistre, legere, versionLegere, planche, ondes, stab, reliefs, bandes, camera, decoupes, kills, stylees, apercusFaits, seuls, cadres, affichage, ...reste } = m;
  await requete('medias', 'readwrite', (s) => s.put(reste));
}
/** Parmi ces fichiers, ceux qui ne sont pas sur l'appareil. */
export async function manquants(ids) { const la = new Set(await requete('medias', 'readonly', (s) => s.getAllKeys())); return ids.filter((id) => !la.has(id) && !medias.has(id)); }
/** De quoi reconnaître un fichier sur un autre appareil. */
const ficheDe = (m) => ({ id: m.id, nom: m.nom, genre: m.genre, duree: m.duree, largeur: m.largeur, hauteur: m.hauteur, taille: m.fichier?.size ?? 0 });
export async function fichesDe(ids) { const l = []; for (const id of ids) { const m = medias.get(id) ?? await requete('medias', 'readonly', (s) => s.get(id)); if (m) l.push(ficheDe(m)); } return l; }
export const fichierDe = async (id) => (await requete('medias', 'readonly', (s) => s.get(id)))?.fichier ?? null;
export async function oublier(id) { medias.delete(id); await requete('medias', 'readwrite', (s) => s.delete(id)).catch(() => {}); }
// Ce qui a été fait à la main ou mesuré sur un fichier (suppression personnalisée, stabilisation) part avec lui sur un autre appareil. Le reste se recalcule.
const rangerNombres = (x) => { if (x instanceof Float32Array || x instanceof Uint8Array) { const o = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return { nombres: x instanceof Uint8Array ? 'u8' : 'f32', b: btoa(s) }; } return Array.isArray(x) ? x.map(rangerNombres) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, rangerNombres(v)])) : x === Infinity ? { infini: 1 } : x; };
const sortirNombres = (x) => { if (x?.nombres) { const o = Uint8Array.from(atob(x.b), (c) => c.charCodeAt(0)); return x.nombres === 'u8' ? o : new Float32Array(o.buffer); } return x?.infini ? Infinity : Array.isArray(x) ? x.map(sortirNombres) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, sortirNombres(v)])) : x; };
/** Renvoie { e : ce qui change quand il faut la renvoyer, contenu() }, ou null s'il n'y a rien. */
export async function annexeDe(id) { const x = medias.get(id) ?? await preparations('readonly', (s) => s.get(id)).catch(() => null), k = Object.keys(x?.decoupes ?? {}).sort(); return x?.stab || k.length ? { e: `${x.stab ? 's' : ''}${k.length}${k.at(-1) ?? ''}`, contenu: () => JSON.stringify(rangerNombres({ stab: x.stab ?? null, decoupes: x.decoupes ?? null })) } : null; }
export async function poserAnnexe(id, texte) { const m = medias.get(id); if (!m) return; const { stab, decoupes } = sortirNombres(JSON.parse(texte)); if (stab) m.stab = stab; if (decoupes) m.decoupes = decoupes; await garder(m); }
export async function chargerMedias(ids) {
  const manquants = [];
  for (const id of ids) {
    if (medias.has(id)) continue;
    const m = await requete('medias', 'readonly', (s) => s.get(id));
    if (m) { for (const [k, v] of Object.entries(await preparations('readonly', (s) => s.get(id)).catch(() => null) ?? {})) if (v || ((k === 'bandes' || k === 'camera') && v === null)) m[k] = v; medias.set(id, m); await preparer(m); } else manquants.push(id);
  }
  return manquants;
}

// ---------- Lecture ----------
export const ouvrirEntree = (m, legere = false) => new MB.Input({ source: new MB.BlobSource(legere && m.legere ? m.legere : m.fichier), formats: MB.ALL_FORMATS });
/** Adresse à lire dans l'aperçu : la version légère si elle existe. */
export const adresse = (m) => (m.legere ? (m.urlLegere ??= URL.createObjectURL(m.legere)) : m.url);

async function preparer(m) {
  m.url ??= URL.createObjectURL(m.fichier);
  if (m.genre === 'image' && !m.image) m.image = await createImageBitmap(m.fichier);
  if (m.planche && !m.vignettes) await lirePlanche(m).catch((e) => { m.planche = null; m.apercusFaits = false; console.warn('Vignettes à refaire', e); });
}

/** Piste audio à lire. Certaines vidéos d'iPhone en ont plusieurs (son spatial) : on prend la première que l'appareil sait lire. */
export async function pisteSon(e) {
  const p = await e.getPrimaryAudioTrack(); if (!p) return null;
  for (const a of [p, ...(await e.getAudioTracks()).filter((x) => x !== p)]) if (await a.canDecode()) return a;
  return null;
}
/** Importe un fichier. Rejette avec un message clair s'il est illisible. id : pour remettre à sa place un fichier déjà utilisé par un montage. */
export async function importer(fichier, { temporaire = false, nom = fichier.name, id = nouvelId() } = {}) {
  const m = { id, nom: nom || 'Sans nom', fichier, genre: null, duree: 0, son: false, temporaire };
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
    m.son = !!a && !!await pisteSon(e); m.sonPerdu = !!a && !m.son;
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

// Les vignettes sont gardées en une seule image, pour rouvrir un montage sans rien recalculer
const COLONNES = 10;
async function rangerPlanche(m) {
  const { pas, l, h, liste } = m.vignettes, c = document.createElement('canvas'); c.width = l * Math.min(COLONNES, liste.length); c.height = h * Math.ceil(liste.length / COLONNES); const x = c.getContext('2d');
  liste.forEach((v, i) => x.drawImage(v, (i % COLONNES) * l, Math.floor(i / COLONNES) * h)); const image = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.82)); c.width = 1;
  if (image) m.planche = { image, pas, l, h, n: liste.length };
}
async function lirePlanche(m) {
  const { image, pas, l, h, n } = m.planche, im = await createImageBitmap(image);
  m.vignettes = { pas, l, h, liste: Array.from({ length: n }, (_, i) => { const c = document.createElement('canvas'); c.width = l; c.height = h; c.getContext('2d').drawImage(im, -(i % COLONNES) * l, -Math.floor(i / COLONNES) * h); return c; }) }; im.close?.();
}
const enCours = new Map();
/** Vignettes de la frise et forme d'onde. pret() prévient quand il y a du nouveau, suivi(0 à 1) donne l'avancement. */
/** Taille et rythme des vignettes de la frise : une par seconde, 80 au plus. */
const formeVignettes = (m) => { const n = Math.max(1, Math.min(80, Math.max(Math.ceil(m.duree), Math.min(8, Math.ceil(m.duree * 4))))), h = 144; return { n, pas: m.duree / n, l: Math.round((h * m.largeur) / m.hauteur), h }; };
/** Vignettes prises au passage par une étape qui lit déjà toute la vidéo : elle n'est pas lue deux fois. image(s) : chaque image, dans l'ordre. finir() : la vidéo a été lue jusqu'au bout. */
export function vignettesAuPassage(m) {
  const { n, pas, l, h } = formeVignettes(m), liste = []; let debut, derniere;
  const prendre = (dessiner) => { const c = document.createElement('canvas'); c.width = l; c.height = h; dessiner(c.getContext('2d')); liste.push(c); derniere = c; };
  return {
    image(s) { debut ??= s.timestamp; while (liste.length < n && s.timestamp + s.duration > debut + liste.length * pas + 1e-4) prendre((x) => s.draw(x, 0, 0, l, h)); },
    async finir() { if (!liste.length) return; while (liste.length < n) prendre((x) => x.drawImage(derniere, 0, 0)); m.vignettes = { pas, l, h, liste, entieres: true }; await rangerPlanche(m); },
  };
}
export function apercus(m, pret = () => {}, suivi = () => {}) {
  if (m.genre === 'image') { m.vignettes ??= { pas: Infinity, l: m.largeur, h: m.hauteur, liste: [m.image] }; pret(); return Promise.resolve(); }
  if (m.apercusFaits || !['video', 'son'].includes(m.genre)) return Promise.resolve();
  let x = enCours.get(m.id); if (x) { x.prets.add(pret); x.suivis.add(suivi); return x.promesse; }
  x = { prets: new Set([pret]), suivis: new Set([suivi]) }; enCours.set(m.id, x); const dire = () => { for (const f of x.prets) f(); }, avance = (v) => { for (const f of x.suivis) f(v); };
  x.promesse = (async () => {
    const part = m.genre === 'video' && m.son ? 0.6 : 1;
    const images = async () => {
      if (m.genre !== 'video' || m.vignettes?.entieres) return; const e = ouvrirEntree(m);
      try {
        const v = await e.getPrimaryVideoTrack(), { n, pas, l, h } = formeVignettes(m); m.vignettes = { pas, l, h, liste: [] };
        const debut = await v.getFirstTimestamp(); let i = 0;
        for await (const s of new MB.VideoSampleSink(v).samplesAtTimestamps(Array.from({ length: n }, (_, k) => debut + k * pas))) {
          const c = document.createElement('canvas'); c.width = l; c.height = h; if (s) { s.draw(c.getContext('2d'), 0, 0, l, h); s.close(); }
          m.vignettes.liste.push(c); avance((part * i) / n); if (++i % 6 === 1) dire();
        }
        await rangerPlanche(m);
      } finally { e.dispose(); }
    };
    const son = async () => {
      if (!m.son) return; const e = ouvrirEntree(m);
      try {
        const PAR_S = 50, o = new Float32Array(Math.ceil(m.duree * PAR_S) + 1); m.ondes = { parS: PAR_S, o, version: 0 }; let derniere = 0;
        for await (const { buffer: b, timestamp: t0 } of new MB.AudioBufferSink(await pisteSon(e)).buffers()) {
          const d = b.getChannelData(0), pasE = b.sampleRate / PAR_S;
          for (let i = 0; i < d.length; i += 4) { const k = Math.floor(t0 * PAR_S + i / pasE); if (k >= 0 && k < o.length) o[k] = Math.max(o[k], Math.abs(d[i])); }
          if (t0 - derniere > 20) { derniere = t0; m.ondes.version++; avance(1 - part + (part * t0) / m.duree); dire(); }
        }
        m.ondes.version++;
      } finally { e.dispose(); }
    };
    let complet = true; for (const etape of [images, son]) await etape().catch((e) => { complet = false; console.warn('Aperçu incomplet', m.nom, e); });
    m.apercusFaits = complet; dire(); avance(1); enCours.delete(m.id); if (complet) garder(m);
  })();
  return x.promesse;
}
