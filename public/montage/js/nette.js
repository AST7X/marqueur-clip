// En pause : l'image exacte de la vidéo d'origine, en pleine définition. Sur un téléphone, le décodeur peut manquer de mémoire, se bloquer, ou perdre l'accès au fichier
// quand l'appli est passée en arrière-plan : on ne l'attend pas sans fin, et un lecteur vidéo ordinaire prend alors le relais.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { ouvrirEntree, relire } from './medias.js';

const COTE = 2560, ouverts = new Map(); let boude = -1e9;
/** La même promesse, qui échoue si elle prend plus de ms millisecondes. */
const auPlus = (p, ms) => new Promise((ok, non) => { const c = setTimeout(() => non(new Error('Trop long')), ms); p.then((v) => { clearTimeout(c); ok(v); }, (e) => { clearTimeout(c); non(e); }); });
const toile = (l, h, dessiner) => { const k = Math.min(1, COTE / Math.max(l, h)), c = document.createElement('canvas'); c.width = Math.round(l * k); c.height = Math.round(h * k); dessiner(c.getContext('2d'), c.width, c.height); return c; };
function fermer(id) { ouverts.get(id)?.e.dispose(); ouverts.delete(id); }

async function parDecodeur(m, t) {
  let z = ouverts.get(m.id); if (z && z.fichier !== m.fichier) { fermer(m.id); z = null; }
  if (!z) { if (ouverts.size > 1) fermer(ouverts.keys().next().value); const e = ouvrirEntree(m); ouverts.set(m.id, z = { e, fichier: m.fichier, sink: new MB.VideoSampleSink(await e.getPrimaryVideoTrack()) }); }
  const demande = z.sink.getSample(t); let q; try { q = await auPlus(demande, 5000); } catch (e) { demande.then((s) => s?.close(), () => {}); throw e; }
  if (!q) throw new Error('Image introuvable'); try { return toile(q.displayWidth, q.displayHeight, (x, l, h) => q.draw(x, 0, 0, l, h)); } finally { q.close(); }
}
async function parLecteur(m, t) {
  const v = document.createElement('video'), quand = (e) => new Promise((ok, non) => { v.addEventListener(e, ok, { once: true }); v.addEventListener('error', () => non(v.error ?? new Error('Lecture impossible')), { once: true }); });
  Object.assign(v, { muted: true, playsInline: true, preload: 'auto' }); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; document.querySelector('#lecteurs')?.append(v); // Safari ne décode que ce qui est posé dans la page
  try {
    const ouvert = quand('loadedmetadata'); v.src = m.url; v.load(); await auPlus(ouvert, 5000); const la = quand('seeked'); v.currentTime = t; await auPlus(la, 5000);
    await new Promise((ok) => { setTimeout(ok, 200); v.requestVideoFrameCallback?.(ok); }); // Safari annonce la fin du saut un peu avant que l'image soit là
    if (v.readyState < 2 || !v.videoWidth) throw new Error('Image pas encore lue'); return toile(v.videoWidth, v.videoHeight, (x, l, h) => x.drawImage(v, 0, 0, l, h));
  } finally { v.removeAttribute('src'); v.load(); v.remove(); }
}
/** Image de la vidéo d'origine à l'instant t, dans une toile. essai : combien de fois elle a déjà été demandée pour rien. */
export async function imageOrigine(m, t, essai = 0) {
  if (essai) { boude = -1e9; await relire(m).catch((e) => console.warn('Relecture du fichier', e)); }
  if (performance.now() - boude > 20000) try { return await parDecodeur(m, t); } catch (e) { console.warn('Image d’origine, par le décodeur', e); fermer(m.id); boude = performance.now(); }
  return parLecteur(m, t);
}
