// Création de la vidéo en arrière-plan : on continue à monter, ou on commence un autre montage, pendant qu'elle avance. Une pastille montre où elle en est.
import { h, icone, bouton, message, pile, reste, poids, enregistrerFichier, IOS } from './ui.js';
import { naitre, lancer, venirDe, devenir, REBOND } from './elan.js';
import { exporter, gardes, pretes, PRETE, NOMS_CODECS, Annule } from './export.js';

const file = []; let cours = null, pastille = null, fenetre = null, quandFini = () => {}, depuis = null, touche = null;
/** Vrai si une vidéo est en train d'être créée, ou attend son tour. */
export const exportEnCours = () => file.some((t) => t.etat === 'cours' || t.etat === 'attente');
/** Vrai si ce montage est en train d'être exporté. */
export const estExporte = (id) => file.some((t) => t.p?.id === id && (t.etat === 'cours' || t.etat === 'attente'));
export const surExport = (f) => { quandFini = f; };
const garde = (e) => e.preventDefault();
const noter = (l) => { try { l.length ? localStorage.setItem(PRETE, JSON.stringify(l)) : localStorage.removeItem(PRETE); } catch {} };

/**
 * Ajoute une vidéo à créer. p : copie du montage ; options : réglages donnés à l'export ; nom : nom du fichier.
 * secours : [[nom du bouton, relancer]] à proposer en cas d'échec ; regler : rouvre les réglages.
 */
export function creerVideo({ p, options, nom, secours = [], regler, rect }) {
  if (rect) touche = { rect }; // place du bouton touché : il devient la barre d'avancement
  const t = { p, options, nom, secours, regler, etat: 'attente', s: { etape: 'Préparation', avance: 0 }, ctl: new AbortController(), mini: h('canvas.mini') };
  for (const x of file.filter((x) => x.etat === 'erreur')) retirer(x); file.push(t); ouvrir(t); if (rect) setTimeout(suivante, 480); else suivante(); return t; // le gros calcul attend la fin du mouvement
}
async function suivante() {
  if (cours) return; const t = cours = file.find((x) => x.etat === 'attente'); if (!t) return;
  t.etat = 'cours'; surveiller(); montrer();
  try {
    const x = await exporter(t.p, t.options, (s) => { t.s = s; if (s.toile) copier(t.mini, s.toile); montrer(); }, t.ctl.signal);
    t.fichier = new File([x.fichier], t.nom, { type: 'video/mp4' }); t.x = { stock: x.stock, codec: x.codec, l: x.l, h: x.h, ips: x.ips }; t.etat = 'finie'; quandFini(x, t.nom);
    if (x.stock) noter([...pretes(), { nom: t.nom, ...t.x, le: Date.now() }]);
    if (fenetre?.t !== t) message('Ta vidéo est prête.', { duree: 8000, action: ['Voir', () => ouvrir(t)] });
  } catch (e) {
    if (e instanceof Annule) { retirer(t); if (fenetre?.t === t) fenetre.d.close(); message('Export annulé.'); }
    else { console.error(e); t.etat = 'erreur'; t.erreur = e; if (fenetre?.t !== t) message('La vidéo n’a pas pu être créée.', { erreur: true, action: ['Voir', () => ouvrir(t)] }); }
  }
  cours = null; surveiller(); montrer(); suivante();
}
/** Prévient avant de fermer la page tant qu'une vidéo se crée, ou qu'une vidéo finie n'existe qu'en mémoire. */
const surveiller = () => (exportEnCours() || file.some((t) => t.etat === 'finie' && !t.x.stock && !t.vue) ? addEventListener : removeEventListener)('beforeunload', garde);
const copier = (mini, toile) => { const k = 220 / Math.max(toile.width, toile.height), l = Math.round(toile.width * k), H = Math.round(toile.height * k); if (mini.width !== l || mini.height !== H) { mini.width = l; mini.height = H; } mini.getContext('2d').drawImage(toile, 0, 0, l, H); };
function retirer(t) { const i = file.indexOf(t); if (i >= 0) file.splice(i, 1); if (t.x?.stock) { gardes.delete(t.x.stock); noter(pretes().filter((x) => x.stock !== t.x.stock)); } surveiller(); montrer(); }

// ---------- Pastille ----------
const texteDe = (t) => t.etat === 'finie' ? ['Ta vidéo est prête', 'voir'] : t.etat === 'erreur' ? ['Vidéo non créée', 'voir'] : t.etat === 'attente' ? ['Vidéo suivante', 'attend son tour'] : [t.s.images || t.s.attente ? `Vidéo ${Math.floor((t.s.avance ?? 0) * 100)} %` : t.s.etape.replace(/^Étape 1 sur 2, analyse du relief :/, 'Vidéo, étape 1 sur 2 :'), t.s.attente ? 'attend la fin de la lecture' : t.s.reste ? reste(t.s.reste) : ''];
function montrer() {
  const t = cours ?? file.findLast((x) => x.etat === 'finie' || x.etat === 'erreur') ?? file[0]; if (fenetre && file.includes(fenetre.t)) remplir();
  if (!t || (fenetre && fenetre.t === t)) { pastille?.remove(); pastille = null; return; }
  if (!pastille) { pastille = h('div.tache-export', { role: 'status' }, h('i'), h('button.voir', { type: 'button', onclick: () => ouvrir(pastille.t) }, h('span.vue'), h('b'), h('small')), h('button.croix', { type: 'button', 'aria-label': 'Enlever', onclick: () => retirer(pastille.t) }, icone('fermer'))); pile().append(pastille); if (depuis && performance.now() - depuis.a < 400) venirDe(pastille, depuis.rect); else lancer(pastille, [{ opacity: 0, transform: 'translateY(-30px) scale(.8)' }, { opacity: 1, offset: 0.3 }, { opacity: 1, transform: 'none' }], REBOND); }
  pastille.t = t; const [a, b] = texteDe(t), autres = file.filter((x) => x !== t && x.etat === (t.etat === 'finie' ? 'finie' : 'attente')).length; if (t.etat === 'finie' && !pastille.classList.contains('prete') && pastille.vue) lancer(pastille, [{ scale: 0.88 }, { scale: 1 }], REBOND); pastille.vue = true; pastille.classList.toggle('prete', t.etat === 'finie'); pastille.classList.toggle('pause', !!t.s.attente); pastille.style.setProperty('--part', t.etat === 'cours' ? t.s.avance ?? 0 : 1);
  const v = pastille.querySelector('.vue'); if (v.firstChild !== t.mini) v.replaceChildren(t.mini); pastille.querySelector('b').textContent = a; pastille.querySelector('small').textContent = b + (autres ? (t.etat === 'finie' ? `, encore ${autres}` : `, ${autres} après`) : ''); pastille.querySelector('.croix').hidden = t.etat === 'cours' || t.etat === 'attente';
}

// ---------- Fenêtre ----------
function ouvrir(t) {
  fenetre?.d.close(); const d = h('dialog.fenetre', { onclose: () => { if (fenetre?.d === d) fenetre = null; d.remove(); if (t.vue && t.etat === 'finie') retirer(t); else montrer(); } }); fenetre = { t, d, etat: null }; document.body.append(d); remplir(); if (touche?.rect.width) { d.showModal(); devenir(fenetre.barre, touche.rect); } else naitre(d); touche = null; montrer();
}
function remplir() {
  const { t, d } = fenetre;
  if (fenetre.etat !== t.etat) {
    const suivie = fenetre.etat === 'cours' && t.etat === 'finie' && fenetre.barre?.getBoundingClientRect(); fenetre.etat = t.etat; const barre = h('progress', { max: 1 }), detail = h('p', { 'aria-live': 'off' });
    if (t.etat === 'cours' || t.etat === 'attente') {
      d.replaceChildren(h('h2', {}, 'Création de ta vidéo'), t.mini, barre, detail, h('p.aide', {}, 'Tu peux continuer à monter, ou commencer un autre montage : la création avance toute seule. Garde seulement Braise ouverte. Si tu passes à une autre appli, elle se met en pause et reprend à ton retour.'),
        h('div.actions', {}, bouton('Annuler l’export', () => { if (t.etat === 'attente') { retirer(t); d.close(); } else t.ctl.abort(); }, { classe: 'discret' }), bouton('Continuer mon montage', () => { depuis = { a: performance.now(), rect: d.getBoundingClientRect() }; d.close(); }, { classe: 'principal' }))); fenetre.barre = barre; fenetre.detail = detail;
    } else if (t.etat === 'finie') {
      const f = t.fichier, partage = navigator.canShare?.({ files: [f] }), enregistrer = () => { t.vue = true; enregistrerFichier(f, t.nom); };
      const partager = () => navigator.share({ files: [f] }).then(() => { t.vue = true; }).catch((e) => { if (e.name === 'AbortError') return; console.warn('Partage', e); message('Le partage n’a pas marché : la vidéo va dans tes téléchargements.', { erreur: true }); enregistrer(); });
      d.replaceChildren(h('h2', {}, 'Ta vidéo est prête'), t.mini, h('p', {}, `${t.x.l} × ${t.x.h}, ${t.x.ips} images par seconde, ${NOMS_CODECS[t.x.codec]}, ${poids(f.size)}.`),
        h('div.actions', {}, IOS && partage && bouton('Mettre dans Photos', partager, { ic: 'partager', classe: 'principal' }), bouton(IOS ? 'Mettre dans Fichiers' : 'Enregistrer la vidéo', enregistrer, { ic: 'telecharger', classe: IOS && partage ? '' : 'principal' }), !IOS && partage && bouton('Partager', partager, { ic: 'partager' })),
        IOS && partage ? h('p.aide', {}, 'Dans la fenêtre qui s’ouvre, choisis « Enregistrer la vidéo ».') : '', bouton('Fermer', () => d.close(), { classe: 'discret' })); if (suivie) devenir(d.querySelector('.principal'), suivie, ['var(--ambre)', 'var(--ivoire)']);
    } else {
      const { l, h: H, ips } = t.options, e = t.erreur, refaire = (f) => () => { retirer(t); d.close(); f(); };
      d.replaceChildren(h('h2', {}, 'La vidéo n’a pas pu être créée'), h('p', {}, e.message), h('p.aide', {}, `Détail technique : ${[e.detail ?? e.name, `${l} × ${H} à ${ips}`].filter(Boolean).join(', ')}.`),
        h('div.actions', {}, t.secours.map(([nom, f], i) => bouton(nom, refaire(f), { classe: i ? '' : 'principal' })), t.regler && bouton('Changer les réglages', refaire(t.regler)), bouton('Fermer', refaire(() => {}), { classe: 'discret' })));
    }
  }
  if (t.etat === 'cours') { const { s } = t, { barre, detail } = fenetre; if (s.avance && s.etape !== 'Finalisation du fichier') barre.value = s.avance; else barre.removeAttribute('value'); const texte = s.attente ? `${Math.floor(s.avance * 100)} %, ${s.etape.toLowerCase()}` : s.images ? `${Math.floor(s.avance * 100)} %, ${reste(s.reste)}` : s.reste ? `${s.etape}, ${reste(s.reste)}` : s.etape; if (detail.textContent !== texte) detail.textContent = texte; }
  else if (t.etat === 'attente') { fenetre.barre.value = 0; fenetre.detail.textContent = cours && cours !== t ? 'Elle commencera juste après la vidéo en cours.' : 'Préparation'; }
}

/** Au démarrage : une vidéo finie mais pas encore enregistrée est toujours là, même si la page a été fermée. */
export async function retrouverVideo() {
  const l = [];
  for (const x of pretes()) try {
    if (Date.now() - x.le > 3 * 86400000) continue; const f = await (await (await navigator.storage.getDirectory()).getFileHandle(x.stock)).getFile(); if (!f.size) continue; gardes.add(x.stock); l.push(x);
    file.push({ nom: x.nom, fichier: new File([f], x.nom, { type: 'video/mp4' }), x, etat: 'finie', s: {}, options: {}, secours: [], mini: h('canvas.mini') });
  } catch {}
  noter(l); if (l.length) montrer();
}
