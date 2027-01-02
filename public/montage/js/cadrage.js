// Bandes noires déjà présentes dans une vidéo : on les repère et on les coupe, pour que « Remplir » remplisse vraiment l'écran.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { medias, ouvrirEntree, garder } from './medias.js';
import { rapport } from './projet.js';

/** Plus longue suite de lignes où il y a une image. part : proportion de points allumés de chaque ligne. */
function bloc(part, seuil) {
  let mieux = [0, 0], de = -1, trous = 0, max = Math.ceil(part.length * 0.02);
  for (let i = 0; i <= part.length; i++) { if (i < part.length && part[i] > seuil) { if (de < 0) de = i; trous = 0; } else if (de >= 0 && (++trous > max || i === part.length)) { const a = i - trous + 1; if (a - de > mieux[1] - mieux[0]) mieux = [de, a]; de = -1; trous = 0; } }
  return mieux;
}
/** Bandes d'après plusieurs images en gris 0-255 : { g, d, h, b } en fractions, ou null s'il n'y en a pas. */
export function bandes(vues, l, h) {
  const allume = new Uint8Array(l * h); for (const v of vues) for (let i = 0; i < v.length; i++) if (v[i] > 26) allume[i] = 1;
  let x0 = 0, x1 = l, y0 = 0, y1 = h;
  for (let tour = 0; tour < 2; tour++) { // les lignes, puis les colonnes de l'image trouvée, puis on affine
    const Y = new Float32Array(h), X = new Float32Array(l); for (let y = 0; y < h; y++) { let s = 0; for (let x = x0; x < x1; x++) s += allume[y * l + x]; Y[y] = s / (x1 - x0); }
    const maxY = Math.max(...Y); [y0, y1] = bloc(Y, maxY * 0.5); if (y1 - y0 < h * 0.12) return null;
    for (let x = 0; x < l; x++) { let s = 0; for (let y = y0; y < y1; y++) s += allume[y * l + x]; X[x] = s / (y1 - y0); } [x0, x1] = bloc(X, Math.max(...X) * 0.5); if (x1 - x0 < l * 0.12) return null;
  }
  const bord = (v, n) => (v / n < 0.012 ? 0 : (v + 1) / n), r = { g: bord(x0, l), d: bord(l - x1, l), h: bord(y0, h), b: bord(h - y1, h) }; return r.g + r.d > 0.03 || r.h + r.b > 0.03 ? r : null;
}
/** Cherche les bandes noires d'une vidéo ou d'une photo. Le résultat est gardé avec le fichier. */
export async function trouverBandes(m) {
  if (m.bandes !== undefined || !m.largeur) return m.bandes ?? null;
  const k = 360 / Math.max(m.largeur, m.hauteur), l = Math.round(m.largeur * k), h = Math.round(m.hauteur * k), c = document.createElement('canvas'); c.width = l; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }), vues = [];
  const lire = () => { const p = x.getImageData(0, 0, l, h).data; vues.push(Uint8Array.from({ length: l * h }, (_, i) => Math.max(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]))); };
  if (m.genre === 'image') { x.drawImage(m.image, 0, 0, l, h); lire(); } else {
    const e = ouvrirEntree(m, true); try { const s = new MB.VideoSampleSink(await e.getPrimaryVideoTrack()); for await (const q of s.samplesAtTimestamps([0.03, 0.15, 0.3, 0.45, 0.6, 0.75, 0.92].map((f) => f * m.duree))) if (q) { x.clearRect(0, 0, l, h); q.draw(x, 0, 0, l, h); q.close(); lire(); } } finally { e.dispose(); }
  }
  c.width = 1; if (!vues.length) return null; m.bandes = bandes(vues, l, h); garder(m); return m.bandes;
}
const neuf = (r) => !(r.g || r.d || r.h || r.b);
/** Coupe les bandes noires des clips principaux et, en mode « Remplir », les remet assez grands pour couvrir l'écran. */
export async function cadrer(p, clips = p.principale) {
  let change = false;
  for (const c of clips) {
    const m = medias.get(c.media); if (!m?.largeur) continue; const b = p.fond.bandes === false ? null : await trouverBandes(m).catch((e) => { console.warn('Bandes noires', e); return null; });
    if (b && neuf(c.recadrage)) { c.recadrage = { ...b, auto: true }; change = true; } else if (!b && c.recadrage.auto) { c.recadrage = { g: 0, d: 0, h: 0, b: 0 }; change = true; }
    if (p.fond.type !== 'remplir') continue; const r = c.recadrage, R = rapport(p, medias), a = (m.largeur * (1 - r.g - r.d)) / (m.hauteur * (1 - r.h - r.b)), lire = () => JSON.stringify([c, ...(c.cles ?? [])].map((k) => [k.echelle, k.x, k.y])), avant = lire();
    for (const k of [c, ...(c.cles ?? [])]) { // le clip, et chacun de ses points d'animation
      if (k.echelle < 1) { k.echelle = 1; k.x = k.y = 0; } const jx = (Math.max(1, a / R) * k.echelle - 1) / 2, jy = (Math.max(1, R / a) * k.echelle - 1) / 2; if (!k.rot) { k.x = Math.min(jx, Math.max(-jx, k.x)); k.y = Math.min(jy, Math.max(-jy, k.y)); }
    }
    if (avant !== lire()) change = true;
  }
  return change;
}
