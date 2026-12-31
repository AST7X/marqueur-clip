// Première partie de l'analyse d'un clip : ses images utiles et les points suivis d'une image à l'autre. Travail fait par des ouvriers, à côté de la page.
import { parcourir, instantanes } from './parcours.js';
import { correspondances, ajusterSol } from './sol.js';
import { pinceau, zonesFixes } from './grilles.js';

/** Le passage est découpé en morceaux de cette durée (secondes) : chacun est gardé dès qu'il est fini. */
export const MORCEAU = 2;
const jpeg = async (c) => new Uint8Array(await (c.convertToBlob ? await c.convertToBlob({ type: 'image/jpeg', quality: 0.94 }) : await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.94))).arrayBuffer());
/** Relève les morceaux k0 à k1 (compris) du passage de…a. rendre(morceau) à chaque morceau fini, suivi(instant) à chaque image. */
export async function relever({ source, de, a, ips, k0, k1, cote, L, H, sansImages }, { libre, rendre, suivi }) {
  const debut = de + k0 * MORCEAU, bout = Math.min(a, de + (k1 + 1) * MORCEAU), dernier = de + (k1 + 1) * MORCEAU >= a - 1e-6, g = sansImages ? null : pinceau(L, H), neuf = (k) => ({ U: k, de, a, T: [], J: [], TS: [], PS: [] });
  let passe = null, cran = -1, u = neuf(k0);
  // On repart un peu avant : les points se suivent d'une image à la suivante, même d'un morceau à l'autre
  await parcourir(source, k0 ? Math.max(de, debut - 0.05) : de, bout, cote, async (gris, t, c) => {
    await libre(); if (!dernier && t >= bout - 1e-6) return false; const n = Math.floor((t - de) * ips + 0.03);
    if (k0 && t < debut - 1e-6) { passe = correspondances(gris, null).p; cran = n; return; }
    while (u.U < k1 && t >= de + (u.U + 1) * MORCEAU - 1e-6) { rendre(u); u = neuf(u.U + 1); }
    const x = correspondances(gris, passe); passe = x.p; u.TS.push(t); u.PS.push(x.P); suivi(t);
    if (n > cran) { cran = n; u.T.push(t); if (g) { g.drawImage(c, 0, 0, L, H); u.J.push(await jpeg(g.canvas)); } }
  }, { ips: 60 });
  for (; u.U <= k1; u = neuf(u.U + 1)) rendre(u);
}
/** Affichage du jeu, d'après une vingtaine d'images du passage : J (JPEG ou images), ou des instants à lire dans la source. */
export async function affichage({ J, source, instants, vl, vh }) {
  const vue = pinceau(vl, vh), vues = [], voir = () => { const v = vue.getImageData(0, 0, vl, vh).data, f = new Float32Array(vl * vh); for (let o = 0; o < f.length; o++) f[o] = (0.2126 * v[o * 4] + 0.7152 * v[o * 4 + 1] + 0.0722 * v[o * 4 + 2]) / 255; vues.push(f); };
  if (J) for (const j of J) { const im = j instanceof ImageBitmap ? j : await createImageBitmap(new Blob([j], { type: 'image/jpeg' })); vue.drawImage(im, 0, 0, vl, vh); im.close(); voir(); }
  else await instantanes(source, instants, (s) => { s.draw(vue, 0, 0, vl, vh); voir(); });
  const d = zonesFixes(vues, vl, vh); return d && { d, l: vl, h: vh };
}
export const sols = ({ PS, hud }) => PS.map((p) => ajusterSol(p, hud));
