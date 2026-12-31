// Mode facecam : la caméra du joueur en haut, le jeu en bas, d'après la caméra trouvée dans la vidéo (camera.js) ou montrée à la main.
import * as P from './projet.js';
import { medias, garder } from './medias.js';
import { cadrer } from './cadrage.js';
import { trouverCamera } from './camera.js';
import { h, bouton, curseur, message } from './ui.js';
import { calcul } from './panneau-image.js';

const PLACES = [['haut', 'En haut'], ['bas', 'En bas'], ['dessus', 'Sur le jeu']];
const films = (p) => p.principale.filter((c) => medias.get(c.media)?.largeur), avec = (p) => films(p).filter((c) => c.camera);
/** Pose la facecam sur tous les clips tirés de ces vidéos : même place et même taille partout. ou : [[identifiant de la vidéo, cadre de la caméra]]. */
export async function poserFacecam(p, ou) {
  const deja = avec(p)[0]?.camera, trouves = new Map(ou); for (const c of films(p)) { const q = trouves.get(c.media), m = medias.get(c.media); if (!q) continue; c.camera = P.reglageCamera(q, m.largeur, m.hauteur, deja?.place); if (deja) Object.assign(c.camera, { part: deja.part, zoom: deja.zoom }); }
  if (P.rapport(p, medias) > 1.05 || p.format === 'original') P.changerFormat(p, '9:16'); await cadrer(p);
}

let main = null; // clip où l'on montre la caméra à la main
export const facecam = {
  titre: 'Facecam', corps: (app) => {
    const { p } = app, l = avec(p), refaire = () => { app.change(); if (app.p === p) app.panneau('facecam'); }, ici = () => { const c = P.principaleA(p, app.t)?.a; return c && medias.get(c.media)?.largeur ? c : films(p)[0]; };
    const montrer = () => { const c = ici(); if (!c) return message('Ajoute d’abord une vidéo.'); app.selectionner(null); if (app.t < c.debut || app.t > P.finClip(c)) app.aller(c.debut); main = c; app.panneau('facecam'); };
    const chercher = async (ids) => {
      if (!ids.length) return message('Ajoute d’abord une vidéo.'); const r = await calcul('Recherche de ta caméra', 'La première fois, un petit outil est téléchargé', async (s, signal) => { const r = []; for (const [i, id] of ids.entries()) r.push([id, await trouverCamera(medias.get(id), { suivi: (v) => s((i + v) / ids.length), signal })]); return r; });
      if (!r || app.p !== p) return; const ok = r.filter(([, q]) => q); if (!ok.length) { message('Braise n’a pas trouvé ta caméra. Montre-lui où elle est.', { duree: 6000 }); return l.length ? undefined : montrer(); }
      await poserFacecam(p, ok); app.selectionner(null); refaire(); if (ok.some(([, q]) => !q.sur)) message('Caméra trouvée. Si elle est mal cadrée, touche « Changer le cadre ».', { duree: 5000 });
    };
    const sans = [...new Set(films(p).filter((c) => !c.camera && c.genre === 'video').map((c) => c.media))];

    if (main && p.principale.includes(main)) { // la vidéo entière est affichée, avec un cadre à poser sur la caméra
      const c = main, m = medias.get(c.media); main = null; app.moteur.entier = true; app.rendreBientot();
      const [W, H] = app.dimensionsApercu(), k = Math.min(W / m.largeur, H / m.hauteur), l0 = (m.largeur * k) / W, h0 = (m.hauteur * k) / H, q = c.camera ?? m.camera ?? { x: 0.02, y: 0.62, l: 0.25, h: 0.34 }, v = app.viser({ x: (1 - l0) / 2 + (q.x + q.l / 2) * l0, y: (1 - h0) / 2 + (q.y + q.h / 2) * h0, l: q.l * l0, h: q.h * h0 });
      return [h('p.aide', {}, 'Fais glisser le cadre sur ta caméra, puis tire le rond pour qu’il l’entoure juste.'), h('div.actions', {}, bouton('C’est ma caméra', async () => {
        const z = v.zone, bord = (x) => P.borner(x, 0, 1), x0 = bord((z.x - z.l / 2 - (1 - l0) / 2) / l0), x1 = bord((z.x + z.l / 2 - (1 - l0) / 2) / l0), y0 = bord((z.y - z.h / 2 - (1 - h0) / 2) / h0), y1 = bord((z.y + z.h / 2 - (1 - h0) / 2) / h0); if (x1 - x0 < 0.03 || y1 - y0 < 0.03) return message('Pose le cadre sur ta caméra.');
        m.camera = { x: x0, y: y0, l: x1 - x0, h: y1 - y0, sur: true }; garder(m); await poserFacecam(p, [[m.id, m.camera]]); refaire();
      }, { classe: 'principal' }), bouton('Annuler', () => app.panneau('facecam')))];
    }
    if (!l.length) return [h('p.aide', {}, 'Ta caméra en haut, le jeu en bas, en vertical, comme les streamers sur TikTok. Braise la trouve dans ta vidéo grâce à ton visage. Rien n’est envoyé.'), bouton('Trouver ma caméra', () => chercher(sans), { ic: 'facecam', classe: 'principal' }), bouton('La montrer moi-même', montrer, { classe: 'plein' })];

    const k = l[0].camera, regler = (f) => { for (const c of l) f(c.camera); }, vif = () => app.rendreBientot(), fin = () => app.change(), s = (nom, cle, min, max, defaut, lire) => curseur(nom, { min, max, valeur: k[cle], defaut, ...(lire && { lire }), change: (v) => { regler((x) => { x[cle] = v; }); vif(); }, fin }), dessus = k.place === 'dessus';
    const placer = (v) => { for (const c of l) { const m = medias.get(c.media); c.camera = { ...P.reglageCamera(c.camera, m.largeur, m.hauteur, v), zoom: c.camera.zoom }; } refaire(); };
    return [P.rapport(p, medias) > 1.05 && h('div.actions', {}, h('p.aide', {}, 'La facecam se voit dans une vidéo verticale.'), bouton('Passer en 9:16', async () => { P.changerFormat(p, '9:16'); await cadrer(p); refaire(); }, { classe: 'principal' })),
      h('div.places', { role: 'group', 'aria-label': 'Place de la caméra' }, PLACES.map(([v, nom]) => h('button', { type: 'button', 'aria-pressed': String(k.place === v), onclick: () => placer(v) }, h(`i.${v}`), h('span', {}, nom)))),
      s('Taille', 'part', dessus ? 0.12 : 0.2, dessus ? 0.4 : 0.6), s('Zoom sur toi', 'zoom', 1, 2.5, 1, (v) => `${v.toFixed(1).replace('.', ',')}×`), s('Jeu à gauche ou à droite', 'decal', -0.6, 0.6, 0),
      h('div.actions', {}, bouton('Changer le cadre', montrer, { ic: 'recadrer' }), sans.length > 0 && bouton('Chercher dans les autres clips', () => chercher(sans), { ic: 'facecam' })),
      bouton('Enlever la facecam', () => { for (const c of l) c.camera = null; refaire(); }, { classe: 'discret' })];
  },
};
