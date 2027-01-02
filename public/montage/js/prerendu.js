// Aperçu réaliste : une fois le relief d'un clip mesuré, son Style DLSS 5 complet est calculé d'avance en arrière-plan, dans une copie légère.
// La lecture n'a plus qu'à montrer cette vidéo : l'herbe et les feuilles sont là, sans rien calculer. La copie garde les instants du fichier d'origine : elle se lit comme lui.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { Moteur } from './moteur.js';
import { Images, choisirEncodeur } from './export.js';
import { medias, garder, relireCopies } from './medias.js';
import { veutRelief } from './rendu.js';
import { chargerMatieres } from './matieres.js';
import { enAttente, attenteVisible, reliefManquant } from './relief.js';
import { message, TACTILE } from './ui.js';
import { charger, fermer } from './finale.js';
import { Rythme } from './chaleur.js';
import * as P from './projet.js';

const VERSION = 8, PAS = 1, MAX = 90, FINESSE = 0.45; // version du style ; longueur d'une tranche et durée la plus longue d'une copie, en secondes ; bits par point : l'herbe est pleine de détails, une vidéo ordinaire l'effacerait (120 Mo au plus par copie)
const dodo = (ms) => new Promise((r) => setTimeout(r, ms)), adresses = new WeakMap();
const cleDe = ({ rendu, camera: k }) => { const { agrandir, ...x } = rendu; return `${VERSION}|${JSON.stringify(x)}${k ? `|${k.x}|${k.y}|${k.l}|${k.h}` : ''}`; }; // le visage du joueur reste naturel dans la copie : elle dépend donc de l'endroit de la caméra
/** Relief mesuré dans la tranche k : si l'analyse y ajoute quelque chose, la tranche est refaite. */
const reliefDe = (m, k) => (m.reliefs ?? []).filter((z) => z.a > k * PAS && z.de < (k + 1) * PAS).map((z) => z.id).sort().join();
const utile = (c) => { const m = medias.get(c.media); return m?.genre === 'video' && c.rendu && veutRelief(c.rendu) && !m.temporaire && !reliefManquant(m, c.de, c.a).length ? m : null; };
/** Tranches dont ce clip a besoin, avec ce que ses transitions montrent en plus : numéro → relief utilisé. */
function tranchesDe(c, m, p) {
  const i = p.principale.indexOf(c), av = p.principale[i - 1]?.transition, ap = i >= 0 && c.transition, d = av ? (av.duree / 2) * P.vitesseA(c, 0) : 0, f = ap ? (ap.duree / 2) * P.vitesseA(c, P.dureeClip(c)) : 0, t = new Map();
  for (let k = Math.floor(Math.max(0, c.de - d) / PAS + 0.02); k * PAS < Math.min(c.a + f - 0.02, m.duree - 0.05); k++) t.set(k, reliefDe(m, k)); return t;
}
const contient = (x, t) => [...t].every(([k, id]) => x.tranches[k] === id);

/** Une copie ne s'ouvre plus : on la rouvre, puis on la relit sur l'appareil, puis on l'oublie (elle sera refaite). Renvoie sa nouvelle adresse, ou null. */
export async function rouvrirCopie(m, cle, essai) {
  if (essai === 2) await relireCopies(m); const x = m.stylees?.find((s) => `${m.id}|${s.n}` === cle); if (!x) return null;
  if (essai > 2) { m.stylees = m.stylees.filter((s) => s !== x); return null; } const url = URL.createObjectURL(x.fichier); adresses.set(x.fichier, url); return url;
}
/** Copie déjà prête pour ce clip : { cle, url }, ou null. */
export function copiePour(c, m, p) {
  if (!m?.stylees?.length || !c.rendu || !veutRelief(c.rendu)) return null; const cle = cleDe(c), x = m.stylees.find((s) => s.cle === cle); if (!x || !contient(x, tranchesDe(c, m, p))) return null;
  let url = adresses.get(x.fichier); if (!url) adresses.set(x.fichier, url = URL.createObjectURL(x.fichier)); return { cle: `${m.id}|${x.n}`, url };
}
/** Grand côté de la copie : plus fine quand le format agrandit l'image (un clip couché dans une vidéo debout). */
const coteDe = (m, large) => Math.min(large ? (TACTILE ? 1600 : 1920) : 1280, Math.max(m.largeur, m.hauteur)), assezFine = (s, m, large) => Math.max(s.l, s.h) >= coteDe(m, large) - 2;
/** Copies à faire pour ce montage. */
function manquantes(p, permis = () => true) {
  const l = new Map(); for (const c of [...p.principale, ...p.calques]) { const m = utile(c); if (!m || !permis(m.id) || refuses.has(`${m.id}|${cleDe(c)}`)) continue; const cle = `${m.id}|${cleDe(c)}`, x = l.get(cle) ?? { m, rendu: c.rendu, camera: c.camera, cle: cleDe(c), t: new Map(), large: false }; for (const [k, id] of tranchesDe(c, m, p)) x.t.set(k, id); const r = P.rapport(p, medias); x.large ||= r < (m.largeur / m.hauteur) * 0.8; l.set(cle, x); }
  return [...l.values()].filter((x) => { const fait = x.m.stylees?.find((s) => s.cle === x.cle); return x.t.size * PAS <= MAX && !(fait && assezFine(fait, x.m, x.large) && contient(fait, x.t)); });
}
const suivante = (p, permis) => manquantes(p, permis)[0] ?? null;
/** Vrai si une copie avance, ou si les clips analysés de ce montage en demandent une. */
export const aPreparer = (p, permis) => !!travail || !!suivante(p, permis);
/** Vrai si ce clip montre plus d'une minute et demie de son fichier : sa copie pèserait trop lourd pour l'appareil. */
export const tropLong = (c, m, p) => tranchesDe(c, m, p).size * PAS > MAX;
const refuses = new Set(); let travail = null, faites = 0, reste = null; // faites : secondes de vidéo finies depuis le début du chargement ; reste : tranches déjà faites d'une copie interrompue
export const enPreparation = (id) => !!travail && (!id || travail.x.m.id === id);
/** Oublie qu'une copie avait été refusée : on la redemande. */
export const redemander = (id) => { for (const k of refuses) if (k.startsWith(`${id}|`)) refuses.delete(k); };

/** À appeler quand rien ne se passe : commence la prochaine copie s'il y en a une à faire. ok() : faux quand le travail doit s'arrêter ; pret() : une copie vient d'être finie. */
export function preparerApercus(p, ok, pret, permis, refuse = () => {}) {
  if (travail || !p) return false; const x = suivante(p, permis); if (!x) return false;
  const ctl = new AbortController(); travail = { ctl, x, p, permis, actif: 0, vu: performance.now(), refuse };
  fabriquer(x, (v) => montrer(v), ctl.signal, () => { if (!ok()) return false; const s = suivante(p, permis); return s?.m === x.m && s.cle === x.cle; }).then(() => { faites += x.t.size; travail = null; if (!suivante(p, permis)) { faites = 0; fermer(true); } pret(x.m.id); })
    .catch((e) => { faites = 0; if (!ctl.signal.aborted && !e.voulu) { console.warn('Aperçu réaliste', e); refuses.add(`${x.m.id}|${x.cle}`); message('La qualité finale n’a pas pu se charger pour la lecture. Ta vidéo exportée l’aura quand même.', { erreur: true }); } travail = null; if (ctl.signal.aborted || !e.voulu) fermer(); }); return true;
}
function montrer(part) {
  const t = travail, ici = performance.now(); if (!t) return; if (!enAttente()) t.actif += Math.min(15000, ici - t.vu); t.vu = ici; t.debut ??= part; // le temps restant ne compte que les moments où le calcul avance
  const n = t.x.t.size, total = faites + manquantes(t.p, t.permis).reduce((s, x) => s + x.t.size, 0), v = (faites + part * n) / Math.max(1, total, faites + n), s = t.actif > 5000 && part - t.debut > 0.02 ? (t.actif / 1000 / ((part - t.debut) * n)) * total * (1 - v) : 0;
  charger(1, v, s, attenteVisible(), () => { const { x, refuse, ctl } = t; refuses.add(`${x.m.id}|${x.cle}`); refuse(x.m.id); ctl.abort(); });
}

/** Calcule les tranches qui manquent, reprend les autres de la copie d'avant, et range le tout dans une seule vidéo. voulu() : faux dès que le montage n'en a plus besoin. */
async function fabriquer({ m, rendu, camera, cle, t, large }, dire, signal, voulu) {
  let la = 0; const suivi = (v) => dire(la = v);
  const avant = m.stylees?.find((s) => s.cle === cle && assezFine(s, m, large)), ks = [...t.keys()].sort((a, b) => a - b), aFaire = ks.filter((k) => avant?.tranches[k] !== t.get(k)), asp = m.largeur / m.hauteur, cote = coteDe(m, large), pair = (v) => Math.max(2, Math.round(v / 2) * 2), l = avant?.l ?? pair(asp >= 1 ? cote : cote * asp), H = avant?.h ?? pair(asp >= 1 ? cote / asp : cote);
  await chargerMatieres(); let ips = avant?.ips ?? Math.min(30, Math.round(m.ips || 30)); const enc = await choisirEncodeur(l, H, 60, 1.3, 'avc', true) ?? await choisirEncodeur(l, H, 30, 1.3, 'auto', true); if (!enc) throw new Error('Aucun encodeur');
  const p = P.nouveauProjet(), clip = P.nouveauClip('video', { media: m.id, a: m.duree, rendu: { ...structuredClone(rendu), agrandir: false }, ...(camera && { camera }) }); p.principale = [clip];
  const dessus = () => { if (signal.aborted || !voulu()) throw Object.assign(new Error('Arrêté'), { voulu: true }); }, attendre = async () => { for (let n = 0; enAttente() && !signal.aborted; n++) { if (n % 4 === 0) suivi(la); await dodo(150); } dessus(); };
  const id = `${m.id}|${cle}|${l}`; if (reste?.id !== id) reste = { id, paquets: new Map(), ids: new Map(), ips, meta: null }; const { paquets, ids } = reste; for (const [k, x] of ids) if (t.get(k) !== x) { ids.delete(k); paquets.delete(k); } if (paquets.size) ips = reste.ips;
  let toile, mo, fini = paquets.size, meta = reste.meta; const fait = () => fini / Math.max(1, aFaire.length);
  const rythme = new Rythme(0.6); // rien ne presse : la puce souffle entre deux images
  const tranche = async (k, lecteur) => { // une tranche commence toujours par une image complète
    const l0 = [], s0 = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: false }), target: new MB.NullTarget() }), src = new MB.VideoSampleSource({ codec: enc.codec, bitrate: Math.round(Math.min(l * H * ips * FINESSE, 960e6 / (ks.length * PAS))), fullCodecString: enc.chaine, hardwareAcceleration: enc.materiel, keyFrameInterval: 0.5, latencyMode: 'realtime', onEncoderConfig: (c) => { c.framerate = ips; }, onEncodedPacket: (q, x) => { l0.push(q); if (x?.decoderConfig) reste.meta = meta = x; } });
    s0.addVideoTrack(src); await s0.start(); const n = Math.round(PAS * ips);
    try {
      for (let i = 0; i < n; i++) {
        if (enAttente() || i % 6 === 0) await attendre(); const s = k * PAS + i / ips, t0 = performance.now(); if (s > m.duree) break; if (mo.gl.isContextLost()) throw new Error('WebGL perdu'); await lecteur.preparer(s + 1e-4, 1); const im = lecteur.image; if (!im) break;
        mo.rendre(p, Math.min(s, m.duree - 1e-3), () => ({ tex: im.tex, l: im.l, h: im.h, s: im.t })); const v = new MB.VideoSample(toile, { timestamp: s, duration: 1 / ips }); try { await src.add(v, { keyFrame: i === 0 }); } finally { v.close(); }
        const repos = rythme.repos(performance.now() - t0); if (i % 5 === 0) suivi((fini + i / n) / aFaire.length); if (repos || i % 5 === 0) await dodo(repos);
      }
      await s0.finalize();
    } catch (e) { await s0.cancel().catch(() => {}); throw e; } return l0;
  };
  try {
    for (let pannes = 0; ;) try {
      toile = document.createElement('canvas'); mo = new Moteur(toile); mo.entier = true; if (TACTILE) mo.coteFlux = 288; mo.taille(l, H); let lecteur = null, dernier = -9;
      try {
        for (const k of aFaire) {
          if (paquets.has(k)) continue; if (k !== dernier + 1) { await lecteur?.fermer().catch(() => {}); lecteur = new Images(mo, clip, 1 / ips, true); } dernier = k; const t0 = performance.now(), r0 = rythme.total; let q = await tranche(k, lecteur);
          if (!paquets.size && !avant && ips === 30 && m.ips > 45 && ((performance.now() - t0 - rythme.total + r0) / q.length) * 60 * aFaire.length * PAS < 150000) { reste.ips = ips = 60; await lecteur.fermer().catch(() => {}); lecteur = new Images(mo, clip, 1 / ips, true); q = await tranche(k, lecteur); } // 60 images par seconde, sauf si ce chargement-là devait durer plus de deux minutes et demie
          if (q.length) { paquets.set(k, q); ids.set(k, t.get(k)); } fini++; suivi(fait());
        }
      } finally { await lecteur?.fermer().catch(() => {}); }
      break;
    } catch (e) { if (e.voulu || signal.aborted || ++pannes > 4) throw e; console.warn('Aperçu réaliste repris', e); mo?.detruire(); await dodo(400 * pannes); await attendre(); } // la puce s'arrête quand l'appli est quittée : la tranche en cours est refaite
  } finally { mo?.detruire(); if (toile) toile.width = 1; }
  // Tranches déjà prêtes : leurs images sont reprises telles quelles
  if (avant) {
    const e = new MB.Input({ source: new MB.BlobSource(avant.fichier), formats: MB.ALL_FORMATS }); try {
      const v = await e.getPrimaryVideoTrack(), sink = new MB.EncodedPacketSink(v), conf = await v.getDecoderConfig(), pareil = !meta || JSON.stringify([...new Uint8Array(conf.description ?? [])]) === JSON.stringify([...new Uint8Array(meta.decoderConfig.description ?? [])]);
      if (!pareil) { m.stylees = m.stylees.filter((s) => s !== avant); return; } meta ??= { decoderConfig: conf };
      const tout = Object.keys(avant.tranches).length + aFaire.length <= MAX / PAS, faites = new Set(aFaire);
      for await (const q of sink.packets()) { const k = Math.floor(q.timestamp / PAS + 1e-3); if (faites.has(k) || avant.tranches[k] === undefined || !(tout || t.has(k))) continue; if (!paquets.has(k)) paquets.set(k, []); paquets.get(k).push(q); }
    } finally { e.dispose(); }
  }
  const cible = new MB.BufferTarget(), sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: cible }), piste = new MB.EncodedVideoPacketSource(enc.codec); sortie.addVideoTrack(piste); await sortie.start();
  const tout = [...paquets].sort((a, b) => a[0] - b[0]).flatMap(([, q]) => q); if (!tout.length) throw new Error('Copie vide'); if (tout[0].timestamp > 1e-3) tout.unshift(tout[0].clone({ timestamp: 0, duration: tout[0].timestamp })); // la première image tient jusqu'au passage : les instants restent ceux du fichier d'origine
  for (const [i, q] of tout.entries()) { const suite = tout[i + 1]?.timestamp ?? q.timestamp + 1 / ips; await piste.add(suite - q.timestamp > q.duration + 1e-3 ? q.clone({ duration: suite - q.timestamp }) : q, i ? undefined : meta); }
  await sortie.finalize(); const tranches = Object.fromEntries([...paquets.keys()].map((k) => [k, t.get(k) ?? avant?.tranches[k]]));
  m.stylees = [{ cle, n: `${Date.now()}`, ips, l, h: H, tranches, fichier: new File([cible.buffer], 'style.mp4', { type: 'video/mp4' }) }, ...(m.stylees ?? []).filter((s) => s.cle !== cle)].slice(0, 2); reste = null; await garder(m);
}
