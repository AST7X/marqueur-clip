// Avant d'entrer dans le montage : tout ce qui rendrait le début lent est fait ici, avec un écran d'avancement.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { medias, ouvrirEntree, apercus, vignettesAuPassage, garder } from './medias.js';
import { choisirEncodeur } from './export.js';
import { trouverBandes } from './cadrage.js';
import { h, bouton, reste, logoTournant } from './ui.js';

const VERSION = 2; // augmente quand la façon de faire la version légère change : les anciennes sont refaites
class Stop extends Error {}

/** Vrai si la vidéo d'origine serait lente à lire et à parcourir pendant le montage : 4K, 60 images par seconde, ou images complètes trop rares. */
export async function lourde(m) {
  if (m.genre !== 'video' || (m.legere && m.versionLegere === VERSION) || Math.min(m.largeur, m.hauteur) <= 360) return false;
  if (m.largeur * m.hauteur * Math.max(24, m.ips) > 1920 * 1080 * 36) return true;
  const e = ouvrirEntree(m);
  try { const v = await e.getPrimaryVideoTrack(), s = new MB.EncodedPacketSink(v), a = await s.getFirstPacket(), b = a && await s.getNextKeyPacket(a); return b ? b.timestamp - a.timestamp > 2.6 : m.duree > 4; } catch { return false; } finally { e.dispose(); }
}
/** Copie de travail, seulement pour l'aperçu en lecture : 1080p (720p sans puce vidéo), 60 images par seconde au plus, une image complète toutes les demi-secondes. En pause et à l'export, c'est l'original qui sert. vue(s) : appelée avec chaque image lue. direct : une image déjà à la bonne taille passe telle quelle à l'encodeur, sans être redessinée. */
export async function alleger(m, suivi = () => {}, signal, vue = () => {}, direct = true) {
  const ips = Math.min(60, Math.max(10, Math.round(m.ips || 30))); let l, H, enc;
  for (const cote of [1080, 720]) {
    const k = Math.min(1, cote / Math.min(m.largeur, m.hauteur)); l = Math.round((m.largeur * k) / 2) * 2; H = Math.round((m.hauteur * k) / 2) * 2;
    enc = await choisirEncodeur(l, H, ips, 1.2, 'avc') ?? await choisirEncodeur(l, H, ips, 1.2); if (enc?.materiel === 'prefer-hardware') break;
  }
  if (!enc) return false;
  const e = ouvrirEntree(m), toile = new OffscreenCanvas(l, H), x = toile.getContext('2d', { alpha: false }), cible = new MB.BufferTarget(), sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: cible });
  try {
    const v = await e.getPrimaryVideoTrack(), piste = new MB.VideoSampleSource({ codec: enc.codec, bitrate: Math.round(Math.min(enc.bitrate, 24e6, (220e6 * 8) / m.duree)), // 220 Mo au plus, gardés en mémoire pendant la copie
      fullCodecString: enc.chaine, keyFrameInterval: 0.5, hardwareAcceleration: enc.materiel, latencyMode: 'realtime', onEncoderConfig: (c) => { c.framerate = enc.cadence; } });
    sortie.addVideoTrack(piste); await sortie.start(); let dernier = -1, n = 0;
    for await (const s of new MB.VideoSampleSink(v).samples()) {
      if (signal?.aborted) { s.close(); throw new Stop(); }
      vue(s); const t = s.timestamp; if (t < 0 || t - dernier < 0.75 / ips) { s.close(); continue; } dernier = t;
      const duration = Math.max(s.duration, 1 / ips); let image = s; if (direct && telle(s, l, H)) s.setDuration(duration); else { s.draw(x, 0, 0, l, H); image = new MB.VideoSample(toile, { timestamp: t, duration }); s.close(); }
      try { await piste.add(image); } finally { image.close(); } if (++n % 10 === 0) suivi(Math.min(1, t / m.duree));
    }
    if (!n || dernier < m.duree - 1.5) return false; await sortie.finalize(); m.legere = new File([cible.buffer], 'legere.mp4', { type: 'video/mp4' }); m.versionLegere = VERSION; m.urlLegere = null; return true;
  } catch (er) { await sortie.cancel?.().catch(() => {}); if (er instanceof Stop) return false; if (direct) return alleger(m, suivi, signal, vue, false); console.warn('Version légère impossible', m.nom, er); return false; } finally { e.dispose(); toile.width = 1; }
}

/** Vrai si une image peut être encodée sans être redessinée : ni réduite, ni tournée, ni en HDR (que la toile ramène à des couleurs ordinaires). */
const telle = (s, l, h) => s.displayWidth === l && s.displayHeight === h && s.codedWidth >= l && s.codedHeight >= h && !s.rotation && !s.flip && !/P1[02]/.test(s.format ?? '') && !['pq', 'hlg'].includes(s.colorSpace?.transfer);

/** Écran plein pendant la préparation. Reste affiché jusqu'à fermer() : l'atelier s'ouvre derrière. */
export function ecran(titre, { saut: mot = 'Commencer sans attendre', annuler } = {}) {
  const ctl = new AbortController(), barre = h('progress', { max: 1, value: 0 }), pct = h('strong', {}, '0 %'), detail = h('p', { 'aria-live': 'polite' }), logo = logoTournant(), saut = bouton(mot, () => { ctl.abort(); saut.disabled = true; }, { classe: 'discret' });
  saut.hidden = true; const d = h('dialog.preparation', { oncancel: (e) => e.preventDefault() }, h('div', {}, logo, h('h2', {}, titre), pct, barre, detail, saut, annuler && bouton('Annuler', annuler, { classe: 'discret' }))); document.body.append(d); d.showModal(); let vu = 0;
  return {
    signal: ctl.signal,
    avance(v, texte) { vu = Math.max(vu, Math.min(1, v)); barre.value = vu; logo.niveau(vu); pct.textContent = `${Math.floor(vu * 100)} %`; if (texte) detail.textContent = texte; },
    sauter(oui) { saut.hidden = !oui; }, fermer() { if (!d.open) return; d.close(); d.remove(); },
  };
}
/** Prépare les fichiers d'un montage : vignettes, forme d'onde, version légère. */
export async function preparerMedias(liste, e) {
  const l = liste.filter((m) => ['video', 'son'].includes(m.genre)), plan = [];
  for (const m of l) { const lourd = await lourde(m); plan.push({ m, lourd, cout: (m.apercusFaits ? 0 : m.genre === 'video' && !lourd ? 3 + m.duree * 0.12 : 1 + m.duree * 0.02) + (lourd ? 2 + m.duree * (m.ips || 30) * m.largeur * m.hauteur / 9e8 : 0) }); }
  const total = plan.reduce((s, x) => s + x.cout, 0); if (!total) return; let fait = 0; const debut = performance.now(), nom = (m, i) => (l.length > 1 ? ` (${i + 1} sur ${l.length})` : '');
  const dire = (v, texte) => { const p = v / total, s = (performance.now() - debut) / 1000; e.avance(p * 0.95, s > 3 && p > 0.04 && p < 0.97 ? `${texte}, ${reste((s / p) * (1 - p))}` : texte); };
  for (const [i, { m, lourd, cout }] of plan.entries()) {
    const part = m.apercusFaits ? 1 : lourd ? 0.9 : 0; // la version légère d'abord : ses images donnent aussi les vignettes de la frise
    if (lourd) { e.sauter(true); const v = m.apercusFaits ? null : vignettesAuPassage(m), titre = `Version légère pour un montage fluide${nom(m, i)}`; dire(fait, titre); if (await alleger(m, (x) => dire(fait + cout * part * x, titre), e.signal, v?.image)) await v?.finir(); }
    if (!m.apercusFaits && !e.signal.aborted) await Promise.race([apercus(m, undefined, (v) => dire(fait + cout * (part + (1 - part) * v), `Lecture de tes images et du son${nom(m, i)}`)), arret(e.signal)]);
    if (m.genre === 'video' && !e.signal.aborted) await trouverBandes(m).catch((x) => console.warn('Bandes noires', x));
    fait += cout; e.avance((fait / total) * 0.95); if (lourd && m.legere) garder(m);
    if (e.signal.aborted) break;
  }
  e.sauter(false);
}
const arret = (s) => new Promise((ok) => { if (s.aborted) ok(); else s.addEventListener('abort', ok, { once: true }); });
export const mediasDe = (p) => [...new Set([...p.principale, ...p.calques, ...p.sons].map((c) => c.media))].map((id) => medias.get(id)).filter(Boolean);
