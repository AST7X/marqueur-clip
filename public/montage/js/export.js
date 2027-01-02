// Export : rend chaque image à la taille finale puis l'encode sur l'appareil (WebCodecs).
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { Moteur } from './moteur.js';
import { medias, ouvrirEntree } from './medias.js';
import { melanger, lirePassage, CADENCE } from './son.js';
import { masquePersonne, chargerDetourage } from './detourage.js';
import { masqueDecoupe } from './decoupe.js';
import { tempsSource, vitesseA, dureeProjet, finClip, borner, debit } from './projet.js';
import * as S from './shaders.js';
import { chargerPolicesDe } from './polices.js';
import { chargerReseau, veutRelief } from './rendu.js';
import { mesurerRelief, reliefAFaire, fermerRelief } from './relief.js';
import { retenir } from './fond.js';
import { chargerMatieres } from './matieres.js';
import { TACTILE, SAFARI } from './ui.js';
import { toileDe } from './grilles.js';

let retourne;
/** Vrai si l'appareil met l'image à l'envers en la passant de la carte graphique à la vidéo (certaines versions de Safari). On passe alors par une toile simple. */
function imageRetournee() {
  return retourne ??= (() => {
    const c = globalThis.document ? Object.assign(document.createElement('canvas'), { width: 32, height: 32 }) : toileDe(32, 32), g = c.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true }), o = toileDe(32, 32).getContext('2d', { willReadFrequently: true }); if (!g) return false;
    g.clearColor(0, 0, 0, 1); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.SCISSOR_TEST); g.scissor(0, 16, 32, 16); g.clearColor(1, 1, 1, 1); g.clear(g.COLOR_BUFFER_BIT); // blanc en haut, noir en bas
    try { const f = new VideoFrame(c, { timestamp: 0 }); o.drawImage(f, 0, 0, 32, 32); f.close(); return o.getImageData(16, 27, 1, 1).data[0] > o.getImageData(16, 4, 1, 1).data[0] + 100; } catch { return false; } finally { g.getExtension('WEBGL_lose_context')?.loseContext(); }
  })();
}

let occupe = () => false;
/** f() dit pourquoi l'export doit laisser la place : « lecture » pendant que le montage joue, « main » quand on touche l'écran. */
export const laisserMonter = (f) => { occupe = f; };
export class Annule extends Error {}
class Definitif extends Error {}

/** Lit les images d'un clip dans l'ordre, en gardant l'image courante et la suivante. */
export class Images {
  constructor(moteur, clip, pas, legere = false) { this.legere = legere; this.moteur = moteur; this.clip = clip; this.pas = pas; this.m = medias.get(clip.media); }
  async ouvrir(s) {
    this.entree = ouvrirEntree(this.m, this.legere);
    const v = await this.entree.getPrimaryVideoTrack();
    this.debut = Math.max(0, await v.getFirstTimestamp()); this.rot = await v.getRotation();
    this.suite = new MB.VideoSampleSink(v).samples(Math.max(this.debut, s));
    this.cour = null; this.apres = await this.lire();
  }
  async lire() {
    if (this.fini) return null;
    const { value: s, done } = await this.suite.next();
    if (done || !s) { this.fini = true; return null; }
    const x = this.libre ?? {}; this.libre = null;
    x.t = s.timestamp; x.numero = this.numero = (this.numero ?? 0) + 1;
    const f = s.toVideoFrame(), mo = this.moteur, tourne = this.rot % 180 !== 0;
    x.l = s.displayWidth; x.h = s.displayHeight;
    if (this.rot) {
      this.brut = mo.envoyer(this.brut, f);
      if (!x.fbo || x.fbo.l !== x.l || x.fbo.h !== x.h) { x.nom = `${this.clip.id}-${x.numero}`; x.fbo = mo.cible(x.nom, x.l, x.h, 'RGBA8', true); }
      mo.passe(S.COPIE, x.fbo, { uTex: this.brut, uRot: this.rot, uRect: [0, 0, 1, 1] }); mo.mip(x.fbo.tex); x.tex = x.fbo.tex;
    } else x.tex = mo.envoyer(x.tex, f, true);
    f.close();
    if (this.clip.detourage) { x.texMasque = mo.envoyer(x.texMasque, (this.clip.decoupe && masqueDecoupe(this.clip, x.t)) || masquePersonne(s)); x.masque = x.texMasque; }
    s.close();
    return x;
  }
  /** Prépare l'image à montrer au temps source s. */
  async preparer(s, vitesse) {
    s = borner(s, 0, this.m.duree);
    if (!this.suite) await this.ouvrir(s);
    while (this.apres && (!this.cour || this.apres.t <= s + 1e-4)) { this.libre = this.cour; this.cour = this.apres; this.apres = await this.lire(); }
    this.image = this.cour; if (this.cour) this.cour.voisin = null;
    const { cour: a, apres: b } = this, paire = (u) => { this.image = { ...this.image, paire: { a, b: b ?? a, u, cle: `${this.clip.id}|${b?.numero}`, prudent: this.prudent } }; }; // clip stylé : le moteur ne style chaque vraie image qu'une fois
    if (this.fluide && a && b) {
      const ecart = b.t - a.t, n = ecart / (this.pas * vitesse), rond = Math.round(n); let u = (s - a.t) / ecart;
      if (rond > 1 && Math.abs(n - rond) < 0.02) u = Math.round(u * rond) / rond; // 59,94 vers 120 : une image sur deux reste la vraie, au lieu d'être toutes recréées
      // Utile seulement si la source a moins d'images que la sortie, et hors trous dans la vidéo
      if (ecart > this.pas * vitesse * 1.05 && ecart < 0.25 && u > 0.03) {
        if (u > 0.97) this.image = b;
        else if (this.style) { this.creees = (this.creees ?? 0) + 1; this.image = { tex: a.tex, l: a.l, h: a.h, voisin: this.clip.flouMouv?.force ? { tex: b.tex, l: b.l, h: b.h, dt: ecart, cle: `${a.numero}-${s.toFixed(5)}` } : null }; return paire(u); }
        else { const r = this.moteur.interpoler(`flux-${this.clip.id}`, a, b, u, `${this.clip.id}|${b.numero}`, this.prudent); if (r === a) { this.image = a; a.voisin = null; return; } this.image = { tex: r.tex, l: r.l, h: r.h, masque: (u < 0.5 ? a : b).masque }; this.creees = (this.creees ?? 0) + 1; if (this.clip.flouMouv?.force) { const v = u < 0.5 ? b : a; this.image.voisin = { tex: v.tex, l: v.l, h: v.h, dt: v.t - s, cle: `${a.numero}-${s.toFixed(5)}` }; } return; }
      }
    }
    if (this.clip.flouMouv?.force && a) { const v = b ?? null, i = this.image; if (v && i === a) i.voisin = { tex: v.tex, l: v.l, h: v.h, dt: v.t - a.t, cle: `${a.numero}` }; else if (i === b) i.voisin = { tex: a.tex, l: a.l, h: a.h, dt: a.t - b.t, cle: `${b.numero}r` }; }
    if (this.style && a) paire(this.image === a ? 0 : 1);
  }
  async fermer() {
    await this.suite?.return?.(); this.entree?.dispose();
    const mo = this.moteur; for (const x of [this.cour, this.apres, this.libre]) { if (!x) continue; if (x.nom) mo.libererCible(x.nom); else if (x.tex) mo.gl.deleteTexture(x.tex); if (x.texMasque) mo.gl.deleteTexture(x.texMasque); }
    if (this.brut) mo.gl.deleteTexture(this.brut); mo.libererCible(`flux-${this.clip.id}`);
  }
}

// ---------- Choix de l'encodeur ----------
const CODECS = {
  hevc: ['hvc1.1.6.L156.B0', 'hvc1.1.6.L180.B0', 'hvc1.1.6.L153.B0', 'hvc1.1.6.L123.B0'],
  avc: ['avc1.64003c', 'avc1.640034', 'avc1.640033', 'avc1.64002a', 'avc1.42002a'],
  av1: ['av01.0.13M.08', 'av01.0.09M.08'], vp9: ['vp09.00.60.08', 'vp09.00.51.08'],
};
export const NOMS_CODECS = { avc: 'H.264', hevc: 'HEVC (H.265)', av1: 'AV1', vp9: 'VP9' };
/** Essaie réellement chaque encodeur : certains se disent capables puis échouent. */
async function essayer(config, toile, ips) {
  try { if (!(await VideoEncoder.isConfigSupported(config)).supported) return false; } catch { return false; }
  return new Promise((ok) => {
    let recu = 0, fini = false, e; const x = toile.getContext('2d');
    const clore = (r) => { if (fini) return; fini = true; clearTimeout(garde); try { e.close(); } catch {} ok(r); };
    const garde = setTimeout(() => clore(false), 10000);
    try {
      e = new VideoEncoder({ output: () => { recu++; }, error: () => clore(false) }); e.configure(config);
      for (let i = 0; i < 3; i++) { x.fillStyle = ['#823', '#283', '#328'][i]; x.fillRect(0, 0, toile.width, toile.height); const f = new VideoFrame(toile, { timestamp: Math.round((i * 1e6) / ips), duration: Math.round(1e6 / ips) }); e.encode(f, { keyFrame: !i }); f.close(); }
      e.flush().then(() => clore(recu === 3), () => clore(false));
    } catch { clore(false); }
  });
}
/**
 * Cherche un encodeur qui marche. `cadence` est la cadence annoncée à la puce : beaucoup refusent « 4K 120 » par principe
 * mais encodent sans souci 120 images par seconde quand on leur annonce 60 ou 30. La vidéo garde bien toutes ses images.
 */
export async function choisirEncodeur(l, h, ips, qualite, voulu = 'auto', matieres = false) {
  if (typeof VideoEncoder === 'undefined') throw new Error('Ce navigateur ne sait pas créer de vidéo. Mets-le à jour, ou utilise Chrome, Edge ou Safari récent.');
  // Au-delà de la 4K 60, les lecteurs décodent bien mieux le HEVC que le H.264
  const lourd = l * h * ips > 3840 * 2160 * 61, toile = new OffscreenCanvas(l, h);
  const ordre = voulu === 'auto' ? (lourd ? ['hevc', 'avc', 'av1', 'vp9'] : ['avc', 'hevc', 'av1', 'vp9']) : [voulu];
  try {
    for (const codec of ordre) {
      const debits = [...new Set([debit(l, h, ips, qualite, codec, matieres), debit(l, h, ips, qualite, codec)])]; // une puce qui refuse le gros débit garde au moins l'autre
      for (const cadence of [ips, 60, 30].filter((c, i, t) => c <= ips && t.indexOf(c) === i)) for (const materiel of ['prefer-hardware', 'no-preference']) for (const bitrate of debits) for (const chaine of CODECS[codec])
        if (await essayer({ codec: chaine, width: l, height: h, framerate: cadence, bitrate, hardwareAcceleration: materiel, latencyMode: 'quality' }, toile, ips)) return { codec, chaine, bitrate, materiel, cadence };
    }
  } finally { toile.width = toile.height = 1; } // Safari compte la mémoire des toiles tant qu'elles existent
  return null;
}

/**
 * Encode par tranches de deux secondes. Une tranche n'est écrite dans la vidéo que complète : si la puce s'arrête
 * (appli en arrière-plan, mémoire, chauffe), on refait seulement la tranche en cours.
 */
class Tranches {
  constructor(enc, piste) { this.enc = enc; this.piste = piste; this.valide = 0; }
  async ouvrir() {
    this.cours = []; this.pretes = [];
    this.sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: false }), target: new MB.NullTarget() });
    const { codec, bitrate, chaine, materiel, cadence } = this.enc;
    this.source = new MB.VideoSampleSource({ codec, bitrate, fullCodecString: chaine, keyFrameInterval: 2, latencyMode: 'quality', hardwareAcceleration: materiel, onEncoderConfig: (c) => { c.framerate = cadence; },
      onEncodedPacket: (paquet, meta) => { if (paquet.type === 'key' && this.cours.length) { this.pretes.push(...this.cours); this.cours = []; } this.cours.push([paquet, meta]); } });
    this.sortie.addVideoTrack(this.source); await this.sortie.start();
  }
  async ajouter(image) { await this.source.add(image); await this.ecrire(); }
  async ecrire() {
    while (this.pretes.length) { const [p, meta] = this.pretes.shift(); await this.piste.add(p, this.commence ? undefined : meta); this.commence = true; this.fait = Math.max(this.fait ?? 0, p.timestamp + p.duration); }
    if (this.commence) this.valide = Math.min(...this.cours.map(([p]) => p.timestamp), this.cours.length ? Infinity : this.fait);
  }
  async finir() { await this.sortie.finalize(); this.pretes.push(...this.cours); this.cours = []; await this.ecrire(); }
  async abandonner() { this.cours = []; this.pretes = []; if (this.sortie?.state !== 'finalized') await this.sortie?.cancel().catch(() => {}); }
}

let aac;
async function codecSon() {
  // Sur téléphone, l'encodeur de son du système s'arrête quand l'appli passe en arrière-plan ; celui de Safari peut donner la même heure à des centaines de morceaux de son. Le nôtre est juste partout
  if (!TACTILE && !SAFARI && await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: CADENCE, bitrate: 192000 })) return 'aac';
  aac ??= import('../vendor/aac.js').then((m) => m.registerAacEncoder());
  await aac; return 'aac';
}

/** Vidéos finies qu'on n'a pas encore enregistrées dans ses photos : à ne pas effacer. */
export const gardes = new Set(), PRETE = 'braise-prete';
/** Les mêmes, notées sur l'appareil : elles peuvent venir d'un autre onglet. */
export const pretes = () => { try { return [JSON.parse(localStorage.getItem(PRETE) ?? '[]')].flat(); } catch { return []; } };
/** La vidéo en mémoire, en morceaux : un seul bloc de plusieurs centaines de Mo ferait fermer la page sur un téléphone. */
export class Memoire { constructor() { this.vue = new Blob([]); } poser({ data, position }) { const c = data.slice(), v = this.vue; this.vue = position >= v.size ? new Blob([v, c]) : new Blob([v.slice(0, position), c, v.slice(position + c.byteLength)]); } get fichier() { return new Blob([this.vue], { type: 'video/mp4' }); } }
/** Écrit sur l'appareil en gardant une copie tant que la vidéo reste légère : si l'appareil perd le fichier ou n'a plus de place, l'export n'est pas perdu. */
function avecCopie(flux, relire, nom) {
  const w = flux.getWriter(), d = { nom, panne: false }; let copie = new Memoire();
  const tenter = async (f) => { if (!d.panne) try { return await f(); } catch (e) { if (!copie) throw e; console.warn('Écriture perdue, on garde la copie en mémoire', e); d.panne = true; } };
  w.closed.catch(() => {}); d.flux = new WritableStream({ write: (m) => { copie?.poser(m); if (copie?.vue.size > (TACTILE ? 64e6 : 256e6) && !d.panne) copie = null; return tenter(() => w.write(m)); }, close: () => tenter(() => w.close()), abort: (r) => w.abort(r).catch(() => {}) });
  d.fichier = async () => (await tenter(async () => { const f = await relire(); if (!f.size) throw new Error('Fichier vide'); return f; })) ?? copie.fichier; return d;
}
/** Fichier de sortie écrit au fur et à mesure sur l'appareil, ou en mémoire si ce n'est pas possible. */
async function destination() {
  const nom = `export-${Date.now()}.mp4`, options = { chunked: true, chunkSize: 8 << 20 };
  try {
    const d = await navigator.storage.getDirectory();
    const ailleurs = new Set(pretes().map((x) => x.stock)); for await (const n of d.keys()) if (n.startsWith('export-') && !gardes.has(n) && !ailleurs.has(n)) await d.removeEntry(n).catch(() => {});
    if ('createWritable' in FileSystemFileHandle.prototype) {
      const f = await d.getFileHandle(nom, { create: true });
      const s = avecCopie(await f.createWritable(), () => f.getFile(), nom); s.cible = new MB.StreamTarget(s.flux, options); return s;
    }
    const w = new Worker(new URL('ecriture.js', import.meta.url)), envoi = (m, transfert = []) => new Promise((ok, non) => { w.onmessage = ({ data: r }) => (r.ok ? ok() : non(new DOMException(r.message, r.nom))); w.onerror = () => non(new Error('Écriture impossible')); w.postMessage(m, transfert); });
    await envoi({ ouvrir: nom });
    const flux = new WritableStream({ write: ({ data, position }) => { const c = data.slice(); return envoi({ data: c, position }, [c.buffer]); }, close: async () => { await envoi({ fermer: true }); w.terminate(); }, abort: async () => { await envoi({ fermer: true }).catch(() => {}); w.terminate(); } });
    const s = avecCopie(flux, async () => (await d.getFileHandle(nom)).getFile(), nom); s.cible = new MB.StreamTarget(s.flux, options); return s;
  } catch (e) { console.warn('Écriture directe impossible, on garde la vidéo en mémoire', e); }
  const m = new Memoire(); return { cible: new MB.StreamTarget(new WritableStream({ write: (x) => m.poser(x) }), options), fichier: async () => m.fichier };
}
/** Attend que le montage ne joue plus et que l'écran ne soit plus touché. Renvoie le temps passé à attendre. */
const ceder = async (signal, dire) => { let t0 = 0; while (occupe() && !signal?.aborted) { t0 ||= performance.now(); if (occupe() === 'lecture' && performance.now() - t0 > 900) dire('lecture'); await pause(120); } return t0 ? performance.now() - t0 : 0; };
const auPremierPlan = () => (TACTILE && document.hidden ? new Promise((ok) => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); ok(); } }; document.addEventListener('visibilitychange', f); }) : null);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Exporte le projet. options : { l, h, ips, qualite, codec, fluide, nettete, rendu }.
 * suivi({ avance, reste, toile }) est appelé régulièrement ; signal permet d'annuler.
 */
export async function exporter(...a) { try { return await creer(...a); } finally { retenir(false); } }
async function creer(p, { l, h, ips, qualite = 1, codec = 'auto', fluide = true, prudent = false, nettete = 0, rendu = null }, suivi = () => {}, signal) {
  const total = dureeProjet(p); if (!total) throw new Error('Ajoute au moins une vidéo ou une photo avant d’exporter.');
  const verifier = () => { if (signal?.aborted) throw new Annule('Export annulé'); };
  suivi({ etape: 'Recherche du meilleur encodeur', avance: 0 });
  const visuels = [...p.principale, ...p.calques].filter((c) => medias.has(c.media)), enc = await choisirEncodeur(l, h, ips, qualite, codec, visuels.some((c) => veutRelief(c.rendu ?? rendu))); verifier();
  if (!enc) throw new Error(`Ton appareil ne sait pas encoder en ${l} × ${h} à ${ips} images par seconde${codec === 'auto' ? '' : ` avec ${NOMS_CODECS[codec]}`}. Choisis 60 images par seconde ou une définition plus basse.`);
  await chargerPolicesDe(p);
  if (visuels.some((c) => c.detourage)) { suivi({ etape: 'Chargement du détourage', avance: 0 }); await chargerDetourage(); }
  if (visuels.some((c) => c.camera)) await chargerReseau().catch((e) => console.warn(e)); // la facecam est agrandie avec, mais s'en passe très bien
  if (visuels.some((c) => (c.rendu ?? rendu)?.agrandir)) { suivi({ etape: 'Chargement du rendu IA', avance: 0 }); try { await chargerReseau(); } catch (e) { console.warn(e); throw new Error('Le rendu IA n’a pas pu se charger. Vérifie ta connexion et réessaie.'); } }
  if (visuels.some((c) => veutRelief(c.rendu ?? rendu))) { suivi({ etape: 'Chargement des matières', avance: 0 }); try { await chargerMatieres(); } catch (e) { console.warn(e); throw new Error('Les matières du Style DLSS 5 n’ont pas pu se charger. Vérifie ta connexion et réessaie.'); } }
  await retenir(true); // une analyse en arrière-plan ? l'export reprend là où elle en est, et les autres attendent leur tour
  const plats = visuels.filter((c) => veutRelief(c.rendu ?? rendu) && reliefAFaire(medias.get(c.media), c.de, c.a)), aVoir = plats.reduce((s, c) => s + Math.max(0.5, c.a - c.de), 0), reperes = []; let vus = 0;
  const dire = (part) => { const ici = performance.now(); reperes.push([part, ici]); while (reperes.length > 2 && ici - reperes[1][1] > 30000) reperes.shift(); const [p0, t0] = reperes[0]; suivi({ etape: `Étape 1 sur 2, analyse du relief : ${Math.floor(part * 100)} %`, avance: part, reste: ici - t0 > 6000 && part - p0 > 0.004 ? ((1 - part) * (ici - t0)) / (part - p0) / 1000 : null }); };
  try { for (const c of plats) { const d = Math.max(0.5, c.a - c.de); await mesurerRelief(medias.get(c.media), c.de, c.a, (v) => dire((vus + v * d) / aVoir), signal); vus += d; } }
  catch (e) { verifier(); console.warn(e); throw new Error('L’analyse du relief n’a pas marché. Vérifie ta connexion et réessaie, ou coupe le Style DLSS 5.'); }
  verifier(); fermerRelief(); if (!TACTILE) retenir(false); // le réseau pèse lourd : on rend sa mémoire avant l'encodage. Sur téléphone, les autres analyses attendent la fin
  const depot = await destination(), { cible, fichier, nom: stock } = depot; if (stock) gardes.add(stock);
  const sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: false }), target: cible });
  const piste = new MB.EncodedVideoPacketSource(enc.codec), tranches = new Tranches(enc, piste);
  sortie.addVideoTrack(piste, { frameRate: ips });
  const avecSon = [...p.principale, ...p.calques, ...p.sons].some((c) => c.volume > 0 && medias.get(c.media)?.son);
  const son = avecSon ? new MB.AudioBufferSource({ codec: await codecSon(), bitrate: 256000 }) : null;
  if (son) sortie.addAudioTrack(son);

  const lecteurs = new Map(), photos = new Map(), n = Math.max(1, Math.round(total * ips)), MORCEAU = 4;
  let ecran, creees = 0, toile, moteur, copie;
  const ouvrirMoteur = () => {
    toile = document.createElement('canvas'); moteur = new Moteur(toile); moteur.taille(l, h);
    if (Math.max(l, h) > moteur.maxTexture || moteur.gl.drawingBufferWidth < l || moteur.gl.drawingBufferHeight < h) throw new Definitif('La puce graphique de ton appareil est limitée à une définition plus basse. Choisis 1080p.');
  };
  const veille = async () => { try { ecran = await navigator.wakeLock?.request('screen'); } catch {} };
  const retour = () => { if (document.visibilityState === 'visible') veille(); };
  const fermer = async (id) => { const x = lecteurs.get(id); creees += x.creees ?? 0; lecteurs.delete(id); await x.fermer().catch(() => {}); };
  const fournir = (clip) => (medias.get(clip.media)?.genre === 'image' ? photos.get(clip.id) : lecteurs.get(clip.id)?.image) ?? null;
  let sonFait = 0;
  const etapeSon = async (jusqua) => {
    while (son && sonFait < Math.min(jusqua, n / ips) - 1e-6) { const b = Math.min(n / ips, sonFait + MORCEAU); await son.add(await melanger(p, sonFait, b)); sonFait = b; verifier(); }
  };
  const rendre = async (i) => {
    if (moteur.gl.isContextLost()) throw new Error('WebGL perdu');
    const t = i / ips, milieu = Math.min(t + 0.5 / ips, total - 1e-4);
    for (const c of visuels) {
      const av = p.principale[p.principale.indexOf(c) - 1]?.transition, ap = c.transition;
      const a = c.debut - (av ? av.duree / 2 : 0), b = finClip(c) + (ap ? ap.duree / 2 : 0), m = medias.get(c.media);
      if (milieu < a - 1e-6 || milieu >= b) { if (lecteurs.has(c.id) && milieu >= b) await fermer(c.id); continue; }
      if (m.genre === 'image') {
        if (!photos.has(c.id)) { const x = { tex: moteur.envoyer(null, m.image, true), l: m.largeur, h: m.hauteur }; if (c.detourage) x.masque = moteur.envoyer(null, (c.decoupe && masqueDecoupe(c, 0)) || masquePersonne(m.image)); photos.set(c.id, x); }
        continue;
      }
      let x = lecteurs.get(c.id);
      if (!x) { lecteurs.set(c.id, x = new Images(moteur, c, 1 / ips)); x.fluide = fluide || c.fluide; x.prudent = prudent; x.style = !!(c.rendu ?? rendu); }
      const local = t - c.debut; // exactement sur la grille de la source quand les cadences sont égales
      await x.preparer(tempsSource(c, local), Math.max(0.01, vitesseA(c, local)));
    }
    moteur.rendre(p, milieu, fournir, { nettete, rendu });
    let source = toile; if (imageRetournee()) { copie ??= toileDe(l, h).getContext('2d'); copie.drawImage(toile, 0, 0); source = copie.canvas; }
    const image = new MB.VideoSample(source, { timestamp: t, duration: 1 / ips });
    try { await tranches.ajouter(image); } finally { image.close(); }
  };
  try {
    await veille(); document.addEventListener('visibilitychange', retour);
    await sortie.start();
    const debutReel = performance.now(); let dernier = 0, i = 0, pannes = 0, plusLoin = 0, attente = 0;
    for (;;) {
      try {
        if (!moteur) ouvrirMoteur();
        await tranches.ouvrir();
        for (; i < n; i++) {
          verifier(); const cache = performance.now(); if (TACTILE && document.hidden) { await auPremierPlan(); attente += performance.now() - cache; }
          attente += await ceder(signal, (raison) => suivi({ etape: raison === 'lecture' ? 'Attend la fin de la lecture' : 'En pause', avance: i / n, attente: raison, images: n })); verifier();
          if (i % Math.round(ips) === 0) await etapeSon(i / ips + 1);
          await rendre(i);
          const ici = performance.now();
          if (ici - dernier > 400 || i === n - 1) {
            dernier = ici; const ecoule = (ici - debutReel - attente) / 1000, fait = (i + 1) / n;
            suivi({ etape: 'Création de la vidéo', avance: fait, reste: i > 5 ? (ecoule / fait) * (1 - fait) : null, toile, image: i + 1, images: n });
            await pause(0);
          }
        }
        await tranches.finir(); break;
      } catch (e) {
        if (e instanceof Annule || e instanceof Definitif || e?.name === 'QuotaExceededError') throw e;
        // Panne de la puce : on repart du début de la tranche qui n'a pas été écrite
        const reprise = Math.min(i, Math.max(0, Math.round(tranches.valide * ips))); console.warn(`Export interrompu à l'image ${i}, reprise à ${reprise}`, e);
        if (reprise > plusLoin) { plusLoin = reprise; pannes = 0; }
        if (++pannes > 4) throw Object.assign(new Error(moteur?.gl.isContextLost() ? 'La puce graphique a manqué de mémoire. Ferme les autres applis, ou choisis un réglage plus léger.' : 'La puce vidéo de ton appareil s’est arrêtée plusieurs fois au même endroit. Ferme les autres applis, ou choisis un réglage plus léger.'), { detail: `${e.name} ${e.message}, image ${i} sur ${n}, ${enc.chaine}, ${enc.materiel}, ${enc.cadence} i/s annoncées` });
        await tranches.abandonner(); for (const id of [...lecteurs.keys()]) await fermer(id);
        photos.clear(); moteur?.detruire(); moteur = null; i = reprise;
        suivi({ etape: 'Petite reprise', avance: i / n }); await pause(400 * pannes); await auPremierPlan();
      }
    }
    await etapeSon(Infinity);
    for (const id of [...lecteurs.keys()]) await fermer(id);
    suivi({ etape: 'Finalisation du fichier', avance: 1 });
    await sortie.finalize();
    const f = await fichier(); if (depot.panne) gardes.delete(stock);
    return { fichier: f, stock: depot.panne ? null : stock, codec: enc.codec, l, h, ips, images: n, creees };
  } catch (e) {
    if (stock) gardes.delete(stock); for (const id of [...lecteurs.keys()]) await fermer(id);
    await tranches.abandonner();
    if (sortie.state !== 'finalized') await sortie.cancel().catch(() => {});
    if (e?.name === 'QuotaExceededError') throw new Error('Il n’y a plus assez de place sur ton appareil pour cette vidéo. Libère de l’espace ou baisse la qualité.');
    throw e;
  } finally {
    document.removeEventListener('visibilitychange', retour); ecran?.release?.().catch(() => {});
    moteur?.detruire();
  }
}

/** Fabrique une copie à l'envers d'un passage (jusqu'en 1080p). */
export async function inverser(m, de, a, suivi = () => {}) {
  const e = ouvrirEntree(m), v = await e.getPrimaryVideoTrack(), sink = new MB.VideoSampleSink(v), debut = Math.max(0, await v.getFirstTimestamp());
  const k = Math.min(1, 1080 / Math.min(m.largeur, m.hauteur)), l = Math.round((m.largeur * k) / 2) * 2, h = Math.round((m.hauteur * k) / 2) * 2, ips = borner(m.ips || 30, 1, 120);
  const enc = await choisirEncodeur(l, h, Math.round(ips), 2); if (!enc) throw new Error('Ton appareil ne sait pas créer cette vidéo.');
  const cible = new MB.BufferTarget(), sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: cible });
  const piste = new MB.VideoSampleSource({ codec: enc.codec, bitrate: enc.bitrate, fullCodecString: enc.chaine, keyFrameInterval: 0.5, onEncoderConfig: (c) => { c.framerate = enc.cadence; } });
  sortie.addVideoTrack(piste);
  const son = m.son ? new MB.AudioBufferSource({ codec: await codecSon(), bitrate: 256000 }) : null; if (son) sortie.addAudioTrack(son);
  await sortie.start();
  const D = a - de, bloc = 24 / ips;
  if (son) for (let t = 0; t < D; t += 5) {
    const d = Math.min(5, D - t), { voies, cadence } = await lirePassage(m, a - t - d, a - t), b = new AudioBuffer({ length: voies[0].length, numberOfChannels: 2, sampleRate: cadence });
    voies.forEach((x, i) => b.copyToChannel(x.reverse(), i)); await son.add(b);
  }
  let fin = a, dernier = -1;
  while (fin > de + 1e-6) {
    const deb = Math.max(de, fin - bloc), liste = [];
    for await (const s of sink.samples(Math.max(debut, deb), fin)) {
      if (s.timestamp < deb - 1e-6 && deb > de) { s.close(); continue; }
      const c = new OffscreenCanvas(l, h); s.draw(c.getContext('2d'), 0, 0, l, h);
      liste.push([s.timestamp + s.duration, c]); s.close();
    }
    for (const [t, c] of liste.reverse()) { const ts = Math.max(0, a - t); if (ts <= dernier) continue; dernier = ts; const x = new MB.VideoSample(c, { timestamp: ts, duration: 1 / ips }); await piste.add(x); x.close(); }
    fin = deb; suivi((a - fin) / D);
  }
  await sortie.finalize(); e.dispose();
  return new File([cible.buffer], `${m.nom.replace(/\.\w+$/, '')} (à l'envers).mp4`, { type: 'video/mp4' });
}
