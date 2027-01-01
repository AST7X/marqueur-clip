// Un montage dont des fichiers ne sont pas sur cet appareil : on les reprend dans le Drive, ou on les rechoisit. Rien n'est retiré du montage sans le demander.
import { h, bouton, message, progression, choisirFichiers, poids } from './ui.js';
import { naitre } from './elan.js';
import { importer, oublier, poserAnnexe } from './medias.js';

const TOUT = 'video/*,image/*,audio/*,.mov,.mp4,.mkv,.webm,.mp3,.wav,.m4a';
/**
 * Associe les fichiers choisis à ceux qui manquent : même nom et même taille, sinon même taille, sinon même nom.
 * Renvoie { paires: [[fiche, fichier]], reste: fichiers sans correspondance }.
 */
export function apparier(fiches, fichiers) {
  const f = [...fiches], l = [...fichiers], paires = [];
  for (const pareil of [(a, b) => a.nom === b.name && a.taille === b.size, (a, b) => a.taille > 0 && a.taille === b.size, (a, b) => a.nom === b.name]) for (let i = 0; i < f.length; i++) { const k = l.findIndex((x) => pareil(f[i], x)); if (k >= 0) { paires.push([f[i], l[k]]); f.splice(i--, 1); l.splice(k, 1); } }
  return { paires, reste: l };
}
/** Le même contenu ? Les téléphones changent parfois le nom et la taille d'une vidéo, jamais sa durée. */
const memeContenu = (fiche, m) => fiche.genre === m.genre && (m.genre === 'image' ? !fiche.largeur || Math.abs(fiche.largeur / fiche.hauteur - m.largeur / m.hauteur) < 0.01 : Math.abs((fiche.duree ?? m.duree) - m.duree) < 0.2);

async function choisir(fiches) {
  const l = await choisirFichiers(TOUT, true); if (!l.length) return []; const pr = progression('Recherche de tes fichiers', { annulable: false }), trouves = [];
  try {
    const { paires, reste } = apparier(fiches, l), essayer = async (fiche, f) => { let m; try { m = await importer(f, { id: fiche.id, nom: fiche.nom }); } catch { return false; } if (memeContenu(fiche, m)) { trouves.push(fiche.id); return true; } await oublier(fiche.id); return false; };
    let i = 0; for (const [fiche, f] of paires) { pr.avance(i++ / l.length, f.name); if (!(await essayer(fiche, f))) reste.push(f); }
    // Nom et taille changés : la durée et la forme de l'image suffisent
    for (const f of reste) { pr.avance(i++ / l.length, f.name); let m; try { m = await importer(f, { temporaire: true }); } catch { continue; } await oublier(m.id); const fiche = fiches.find((x) => !trouves.includes(x.id) && memeContenu(x, m) && (m.genre !== 'image' || x.largeur === m.largeur)); if (fiche) await essayer(fiche, f); }
  } finally { pr.fermer(); }
  if (trouves.length < fiches.length) message(trouves.length ? `${trouves.length} sur ${fiches.length} retrouvé${trouves.length > 1 ? 's' : ''}.` : 'Ce ne sont pas les fichiers de ce montage.', { erreur: !trouves.length }); return trouves;
}
async function prendre(fiches, drive) {
  const pr = progression('Récupération de tes fichiers'), total = fiches.reduce((s, f) => s + drive.taille(f.id), 0), trouves = []; let fait = 0;
  try {
    for (const f of fiches) { const b = await drive.prendre(f.id, { signal: pr.signal, suivi: (o) => pr.avance((fait + o) / total, `${f.nom}, ${poids(fait + o)} sur ${poids(total)}`) }); pr.avance((fait + drive.taille(f.id)) / total, f.nom); await importer(new File([b], f.nom, { type: b.type || drive.type(f) }), { id: f.id, nom: f.nom }); trouves.push(f.id); fait += drive.taille(f.id); }
  } catch (e) { if (!pr.signal.aborted) { console.warn('Récupération', e); message('Le téléchargement s’est arrêté. Vérifie ta connexion et réessaie.', { erreur: true }); } } finally { pr.fermer(); }
  return trouves;
}
/**
 * Demande quoi faire. fiches : fichiers qui manquent ; drive : { taille(id), type(fiche), prendre(id, { signal, suivi }), annexe(id) } ou null.
 * Renvoie { trouves: [id], ouvrir: vrai s'il faut ouvrir le montage, sans: vrai s'il manque encore des fichiers }.
 */
export async function retrouver(nom, fiches, drive) {
  const trouves = []; let l = fiches;
  while (l.length) {
    const la = drive ? l.filter((f) => drive.taille(f.id) > 0) : [], total = la.reduce((s, f) => s + drive.taille(f.id), 0), noms = l.map((f) => f.nom).filter(Boolean);
    const r = await new Promise((ok) => {
      const d = h('dialog.fenetre.petite.absents', { onclose: () => { ok(d.returnValue); d.remove(); } }, h('h2', {}, l.length > 1 ? `Il manque ${l.length} fichiers` : 'Il manque un fichier'), h('p', {}, `« ${nom} » utilise ${l.length > 1 ? 'des fichiers qui ne sont pas' : 'un fichier qui n’est pas'} sur cet appareil.`),
        noms.length ? h('ul', {}, noms.slice(0, 5).map((n) => h('li', {}, n)), noms.length > 5 && h('li', {}, `et ${noms.length - 5} de plus`)) : '',
        h('div.pile', {}, la.length > 0 && bouton(`${la.length < l.length ? `En télécharger ${la.length}` : 'Télécharger'} depuis Google Drive (${poids(total)})`, () => d.close('drive'), { classe: 'principal' }), bouton('Choisir sur cet appareil', () => d.close('choisir'), { classe: la.length ? '' : 'principal' }), bouton('Ouvrir une copie sans', () => d.close('sans')), bouton('Annuler', () => d.close(''), { classe: 'discret' })));
      document.body.append(d); naitre(d);
    });
    if (r === 'sans') return { trouves, ouvrir: true, sans: true }; if (r !== 'drive' && r !== 'choisir') return { trouves, ouvrir: false };
    const t = r === 'drive' ? await prendre(la, drive) : await choisir(l); for (const id of t) { const a = await drive?.annexe(id).catch(() => null); if (a) await poserAnnexe(id, a); } trouves.push(...t); l = l.filter((f) => !t.includes(f.id));
  }
  return { trouves, ouvrir: true, sans: false };
}
