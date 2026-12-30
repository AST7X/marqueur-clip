// Export : rend chaque image à la taille finale puis l'encode sur l'appareil (WebCodecs).
import * as MB from '../vendor/mediabunny.js';
import { Moteur } from './moteur.js';
import { medias, ouvrirEntree } from './medias.js';
import { melanger, lirePassage, CADENCE } from './son.js';
import { masquePersonne, chargerDetourage } from './detourage.js';
import { tempsSource, vitesseA, dureeProjet, finClip, borner, debit } from './projet.js';
import * as S from './shaders.js';

export class Annule extends Error {}

/** Lit les images d'un clip dans l'ordre, en gardant l'image courante et la suivante. */
class Images {
  constructor(moteur, clip, pas) { this.moteur = moteur; this.clip = clip; this.pas = pas; this.m = medias.get(clip.media); }
  async ouvrir(s) {
    this.entree = ouvrirEntree(this.m);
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
    if (this.clip.detourage) { x.texMasque = mo.envoyer(x.texMasque, masquePersonne(s)); x.masque = x.texMasque; }
    s.close();
    return x;
  }
  /** Prépare l'image à montrer au temps source s. */
  async preparer(s, vitesse) {
    s = borner(s, 0, this.m.duree);
    if (!this.suite) await this.ouvrir(s);
    while (this.apres && (!this.cour || this.apres.t <= s + 1e-4)) { this.libre = this.cour; this.cour = this.apres; this.apres = await this.lire(); }
    this.image = this.cour;
    const { cour: a, apres: b } = this;
    if (this.fluide && a && b) {
      const ecart = b.t - a.t, u = (s - a.t) / ecart;
      // Utile seulement si la source a moins d'images que la sortie, et hors trous dans la vidéo
      if (ecart > this.pas * vitesse * 1.05 && ecart < 0.25 && u > 0.03) {
        if (u > 0.97) this.image = b;
        else { const r = this.moteur.interpoler(`flux-${this.clip.id}`, a, b, u, `${this.clip.id}|${b.numero}`); this.image = { tex: r.tex, l: r.l, h: r.h, masque: (u < 0.5 ? a : b).masque }; this.creees = (this.creees ?? 0) + 1; }
      }
    }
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
async function essayer(config) {
  try { if (!(await VideoEncoder.isConfigSupported(config)).supported) return false; } catch { return false; }
  return new Promise((ok) => {
    let recu = 0, fini = false; const c = new OffscreenCanvas(config.width, config.height), x = c.getContext('2d');
    const clore = (r) => { if (fini) return; fini = true; clearTimeout(garde); try { e.close(); } catch {} ok(r); };
    const garde = setTimeout(() => clore(false), 15000);
    const e = new VideoEncoder({ output: () => { recu++; }, error: () => clore(false) });
    try {
      e.configure(config);
      for (let i = 0; i < 3; i++) { x.fillStyle = ['#823', '#283', '#328'][i]; x.fillRect(0, 0, c.width, c.height); const f = new VideoFrame(c, { timestamp: (i * 1e6) / config.framerate }); e.encode(f, { keyFrame: !i }); f.close(); }
      e.flush().then(() => clore(recu === 3), () => clore(false));
    } catch { clore(false); }
  });
}
export async function choisirEncodeur(l, h, ips, qualite, voulu = 'auto') {
  if (typeof VideoEncoder === 'undefined') throw new Error('Ce navigateur ne sait pas créer de vidéo. Mets-le à jour, ou utilise Chrome, Edge ou Safari récent.');
  // Au-delà de la 4K 60, les lecteurs décodent bien mieux le HEVC que le H.264
  const lourd = l * h * ips > 3840 * 2160 * 61;
  const ordre = voulu === 'auto' ? (lourd ? ['hevc', 'avc', 'av1', 'vp9'] : ['avc', 'hevc', 'av1', 'vp9']) : [voulu];
  for (const codec of ordre) for (const materiel of ['prefer-hardware', 'no-preference']) for (const chaine of CODECS[codec]) {
    const bitrate = debit(l, h, ips, qualite, codec);
    if (await essayer({ codec: chaine, width: l, height: h, framerate: ips, bitrate, hardwareAcceleration: materiel, latencyMode: 'quality' })) return { codec, chaine, bitrate, materiel };
  }
  return null;
}

let aac;
async function codecSon() {
  if (await MB.canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: CADENCE, bitrate: 192000 })) return 'aac';
  aac ??= import('../vendor/aac.js').then((m) => m.registerAacEncoder());
  await aac; return 'aac';
}

/** Fichier de sortie écrit au fur et à mesure sur l'appareil, ou en mémoire si ce n'est pas possible. */
async function destination() {
  try {
    const d = await navigator.storage.getDirectory();
    for await (const n of d.keys()) if (n.startsWith('export-')) await d.removeEntry(n).catch(() => {});
    const f = await d.getFileHandle(`export-${Date.now()}.mp4`, { create: true }), w = await f.createWritable();
    return { cible: new MB.StreamTarget(w, { chunked: true, chunkSize: 8 << 20 }), fichier: () => f.getFile() };
  } catch {
    const c = new MB.BufferTarget();
    return { cible: c, fichier: async () => new Blob([c.buffer], { type: 'video/mp4' }) };
  }
}

/**
 * Exporte le projet. options : { l, h, ips, qualite, codec, fluide, nettete }.
 * suivi({ avance, reste, toile }) est appelé régulièrement ; signal permet d'annuler.
 */
export async function exporter(p, { l, h, ips, qualite = 1, codec = 'auto', fluide = true, nettete = 0 }, suivi = () => {}, signal) {
  const total = dureeProjet(p); if (!total) throw new Error('Ajoute au moins une vidéo ou une photo avant d’exporter.');
  const verifier = () => { if (signal?.aborted) throw new Annule('Export annulé'); };
  suivi({ etape: 'Recherche du meilleur encodeur', avance: 0 });
  const enc = await choisirEncodeur(l, h, ips, qualite, codec); verifier();
  if (!enc) throw new Error(`Ton appareil ne sait pas encoder en ${l} × ${h} à ${ips} images par seconde${codec === 'auto' ? '' : ` avec ${NOMS_CODECS[codec]}`}. Choisis 60 images par seconde ou une définition plus basse.`);
  const visuels = [...p.principale, ...p.calques].filter((c) => medias.has(c.media));
  if (visuels.some((c) => c.detourage)) { suivi({ etape: 'Chargement du détourage', avance: 0 }); await chargerDetourage(); }
  const toile = document.createElement('canvas'), moteur = new Moteur(toile);
  if (Math.max(l, h) > moteur.maxTexture) throw new Error('La puce graphique de ton appareil est limitée à une définition plus basse. Choisis 1080p.');
  moteur.taille(l, h);
  const { cible, fichier } = await destination();
  const sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: cible instanceof MB.BufferTarget ? 'in-memory' : false }), target: cible });
  const piste = new MB.VideoSampleSource({ codec: enc.codec, bitrate: enc.bitrate, fullCodecString: enc.chaine, keyFrameInterval: 2, latencyMode: 'quality', hardwareAcceleration: enc.materiel });
  sortie.addVideoTrack(piste, { frameRate: ips });
  const avecSon = [...p.principale, ...p.calques, ...p.sons].some((c) => c.volume > 0 && medias.get(c.media)?.son);
  const son = avecSon ? new MB.AudioBufferSource({ codec: await codecSon(), bitrate: 256000 }) : null;
  if (son) sortie.addAudioTrack(son);

  const lecteurs = new Map(), photos = new Map(), n = Math.max(1, Math.round(total * ips)), MORCEAU = 4;
  let ecran, creees = 0;
  const veille = async () => { try { ecran = await navigator.wakeLock?.request('screen'); } catch {} };
  const retour = () => { if (document.visibilityState === 'visible') veille(); };
  const fermer = async (id) => { const x = lecteurs.get(id); creees += x.creees ?? 0; lecteurs.delete(id); await x.fermer(); };
  const fournir = (clip) => (medias.get(clip.media)?.genre === 'image' ? photos.get(clip.id) : lecteurs.get(clip.id)?.image) ?? null;
  try {
    await veille(); document.addEventListener('visibilitychange', retour);
    await sortie.start();
    const debutReel = performance.now(); let dernier = 0, sonFait = 0;
    const etapeSon = async (jusqua) => {
      while (son && sonFait < Math.min(jusqua, n / ips) - 1e-6) { const b = Math.min(n / ips, sonFait + MORCEAU); await son.add(await melanger(p, sonFait, b)); sonFait = b; verifier(); }
    };
    for (let i = 0; i < n; i++) {
      verifier();
      if (moteur.gl.isContextLost()) throw new Error('La puce graphique a manqué de mémoire. Ferme les autres applis, ou choisis une définition plus basse.');
      const t = i / ips, milieu = Math.min(t + 0.5 / ips, total - 1e-4);
      if (i % Math.round(ips) === 0) await etapeSon(t + 1);
      for (const c of visuels) {
        const av = p.principale[p.principale.indexOf(c) - 1]?.transition, ap = c.transition;
        const a = c.debut - (av ? av.duree / 2 : 0), b = finClip(c) + (ap ? ap.duree / 2 : 0), m = medias.get(c.media);
        if (milieu < a - 1e-6 || milieu >= b) { if (lecteurs.has(c.id) && milieu >= b) await fermer(c.id); continue; }
        if (m.genre === 'image') {
          if (!photos.has(c.id)) { const x = { tex: moteur.envoyer(null, m.image, true), l: m.largeur, h: m.hauteur }; if (c.detourage) x.masque = moteur.envoyer(null, masquePersonne(m.image)); photos.set(c.id, x); }
          continue;
        }
        let x = lecteurs.get(c.id);
        if (!x) { lecteurs.set(c.id, x = new Images(moteur, c, 1 / ips)); x.fluide = fluide || c.fluide; }
        const local = t - c.debut; // exactement sur la grille de la source quand les cadences sont égales
        await x.preparer(tempsSource(c, local), Math.max(0.01, vitesseA(c, local)));
      }
      moteur.rendre(p, milieu, fournir, { nettete });
      const image = new MB.VideoSample(toile, { timestamp: t, duration: 1 / ips });
      try { await piste.add(image); } finally { image.close(); }
      const ici = performance.now();
      if (ici - dernier > 400 || i === n - 1) {
        dernier = ici; const ecoule = (ici - debutReel) / 1000, fait = (i + 1) / n;
        suivi({ etape: 'Création de la vidéo', avance: fait, reste: i > 5 ? (ecoule / fait) * (1 - fait) : null, toile, image: i + 1, images: n });
        await new Promise((r) => setTimeout(r));
      }
    }
    await etapeSon(Infinity);
    for (const id of [...lecteurs.keys()]) await fermer(id);
    suivi({ etape: 'Finalisation du fichier', avance: 1 });
    await sortie.finalize();
    return { fichier: await fichier(), codec: enc.codec, l, h, ips, images: n, creees };
  } catch (e) {
    for (const x of lecteurs.values()) await x.fermer().catch(() => {});
    if (sortie.state !== 'finalized') await sortie.cancel().catch(() => {});
    if (e?.name === 'QuotaExceededError') throw new Error('Il n’y a plus assez de place sur ton appareil pour cette vidéo. Libère de l’espace ou baisse la qualité.');
    throw e;
  } finally {
    document.removeEventListener('visibilitychange', retour); ecran?.release?.().catch(() => {});
    moteur.detruire();
  }
}

/** Fabrique une copie à l'envers d'un passage (jusqu'en 1080p). */
export async function inverser(m, de, a, suivi = () => {}) {
  const e = ouvrirEntree(m), v = await e.getPrimaryVideoTrack(), sink = new MB.VideoSampleSink(v), debut = Math.max(0, await v.getFirstTimestamp());
  const k = Math.min(1, 1080 / Math.min(m.largeur, m.hauteur)), l = Math.round((m.largeur * k) / 2) * 2, h = Math.round((m.hauteur * k) / 2) * 2, ips = borner(m.ips || 30, 1, 120);
  const enc = await choisirEncodeur(l, h, Math.round(ips), 2); if (!enc) throw new Error('Ton appareil ne sait pas créer cette vidéo.');
  const cible = new MB.BufferTarget(), sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: cible });
  const piste = new MB.VideoSampleSource({ codec: enc.codec, bitrate: enc.bitrate, fullCodecString: enc.chaine, keyFrameInterval: 0.5 });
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
