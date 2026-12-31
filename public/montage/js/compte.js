// Compte Google, facultatif : les montages sont sauvegardés dans le Drive de la personne, et retrouvés sur ses autres appareils.
// Sur l'appareil, rien ne change : tout marche sans compte et sans réseau. Le Drive n'est qu'une copie.
import { h, icone, bouton, interrupteur, message, progression, poids, reste } from './ui.js';
import { lireProjets, ecrireProjet, fichesDe, fichierDe, annexeDe } from './medias.js';
import { tousLesClips, nouvelId, duree } from './projet.js';
import * as D from './drive.js';

const CLE = 'braise-google', ANCIENNES = 'braise-google-bases', PETIT = 8e6; // sous 8 Mo (sons, voix off, photos), un fichier part toujours avec le montage
const lire = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, $ = (s) => document.querySelector(s);
/** etat : { nom, email, photo, videos, perdu, bases: { montage: empreinte à la dernière sauvegarde }, envoi: { id, uri, taille } } ou null sans compte. */
let etat = lire(CLE), hote = null, nuage = null, tour = null, encore = false, souci = '', envoi = null, arretEnvoi = null, envois = null, fenetre = null, minuterie = 0, vuLe = 0, enRetard = false; const lus = new Map();
const garder = () => { try { etat ? localStorage.setItem(CLE, JSON.stringify(etat)) : localStorage.removeItem(CLE); } catch {} };

// ---------- Sauvegarde ----------
/** Fichiers vraiment utilisés par un montage. */
export const utilises = (p) => [...new Set(tousLesClips(p).map((c) => c.media).filter(Boolean))];
/** Ce qui fait qu'un montage a changé : tout, sauf l'heure et l'image de l'accueil. */
export async function empreinte({ modifie, apercu, duree, fiches, medias, ...p }) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(p))))].slice(0, 8).map((x) => x.toString(16).padStart(2, '0')).join(''); }
/**
 * Que faire d'un montage présent ici (empreinte ici) et peut-être dans le Drive (empreinte la) ? base : empreinte à la dernière sauvegarde.
 * 'rien', 'envoyer', 'prendre' (seul l'autre appareil l'a changé), 'deux' (changé des deux côtés : on garde les deux).
 */
export const decider = (ici, la, base) => (la === undefined ? 'envoyer' : ici === la ? 'rien' : la === base ? 'envoyer' : ici === base ? 'prendre' : 'deux');

function ranger(l) {
  const n = { dossier: null, montages: new Map(), medias: new Map(), annexes: new Map() };
  for (const { id: drive, name, size, mimeType, appProperties: a } of l) {
    if (a?.braise === 'dossier') n.dossier ??= drive; else if (a?.braise === 'media') n.medias.set(a.id, { drive, nom: name, taille: Number(size), type: mimeType }); else if (a?.braise === 'annexe') n.annexes.set(a.id, { drive, e: a.e });
    else if (a?.braise === 'montage' && !(n.montages.get(a.id)?.modifie >= Number(a.modifie))) n.montages.set(a.id, { id: a.id, drive, nom: name.replace(/\.braise$/, ''), e: a.e, modifie: Number(a.modifie), duree: Number(a.duree) || 0 });
  }
  return n;
}
/** Lit un montage du Drive. Rejette s'il est abîmé. */
async function lireMontage(x) {
  const cle = `${x.drive} ${x.e}`; if (lus.has(cle)) return structuredClone(lus.get(cle)); const { projet: p } = await (await D.lire(x.drive)).json();
  if (!p || !['principale', 'calques', 'sons'].every((k) => Array.isArray(p[k])) || typeof p.nom !== 'string') throw new Error('Montage illisible'); if (!/^data:image\//.test(p.apercu ?? '')) p.apercu = null; p.id = x.id; lus.set(cle, p); return structuredClone(p);
}
async function pousser(p, e) {
  const x = nuage.montages.get(p.id), fiches = await fichesDe(utilises(p)), meta = { name: `${p.nom}.braise`, mimeType: 'application/json', parents: [nuage.dossier], appProperties: { braise: 'montage', id: p.id, e, modifie: String(p.modifie), duree: String(Math.round((p.duree ?? 0) * 100) / 100) } }, contenu = JSON.stringify({ braise: 1, projet: { ...p, fiches } });
  let drive; try { drive = await D.ecrire(meta, contenu, x?.drive); } catch (z) { if (!(z instanceof D.Absent)) throw z; drive = await D.ecrire(meta, contenu); }
  nuage.montages.set(p.id, { id: p.id, drive, nom: p.nom, e, modifie: p.modifie, duree: p.duree }); etat.bases[p.id] = e; garder();
}
async function unTour() {
  const n = ranger(await D.fichiers()); n.dossier ??= await D.dossier('Braise'); if (!etat) return; nuage = n; vuLe = performance.now(); let change = false;
  for (const p of await lireProjets()) {
    if (!etat) return; const e = await empreinte(p), x = nuage.montages.get(p.id), que = decider(e, x?.e, etat.bases[p.id]);
    if (que === 'rien') etat.bases[p.id] = e;
    else if (que === 'envoyer') await pousser(p, e);
    else if (hote.ouvert() === p.id) continue; // ouvert en ce moment : on verra à la fermeture
    else if (que === 'prendre') { await ecrireProjet(await lireMontage(x)); etat.bases[p.id] = x.e; change = true; }
    else { const q = await lireMontage(x); Object.assign(q, { id: nouvelId(), nom: `${q.nom} (autre appareil)`.slice(0, 60) }); await ecrireProjet(q); await pousser(p, e); change = encore = true; }
    for (const id of utilises(p)) { const a = await annexeDe(id); if (a && a.e !== nuage.annexes.get(id)?.e) { const drive = await D.ecrire({ name: `${id}.reglages`, mimeType: 'application/json', parents: [nuage.dossier], appProperties: { braise: 'annexe', id, e: a.e } }, a.contenu(), nuage.annexes.get(id)?.drive); nuage.annexes.set(id, { drive, e: a.e }); } }
  }
  garder(); hote.liste(change); envoyerFichiers();
}
/** Un seul onglet sauvegarde à la fois. */
const seul = (nom, f) => (navigator.locks ? navigator.locks.request(nom, { ifAvailable: true }, (l) => (l ? f() : null)) : f());
function probleme(e) {
  if (e instanceof D.Deconnecte) { if (etat) { etat.perdu = true; garder(); } souci = ''; } else { souci = e instanceof D.Plein ? 'plein' : e instanceof D.SansReseau ? 'reseau' : 'autre'; if (souci === 'autre') console.warn('Sauvegarde', e); if (souci !== 'plein') plusTard(60000); }
}
export function synchroniser() {
  if (!etat || etat.perdu) return Promise.resolve(); if (tour) { encore = true; return tour; } clearTimeout(minuterie); minuterie = 0; souci = ''; enRetard = false;
  tour = (async () => { try { await seul(CLE, async () => { do { encore = false; await unTour(); } while (encore && etat); }); } catch (e) { probleme(e); } })().finally(() => { tour = null; montrer(); }); montrer(); return tour;
}
/** Sauvegarde bientôt, en laissant passer les changements qui se suivent. */
function plusTard(ms = 20000) { if (!etat || etat.perdu || minuterie) return; minuterie = setTimeout(() => { minuterie = 0; if (document.hidden) { enRetard = true; return; } if (hote.occupe()) return plusTard(); synchroniser(); }, ms); }
/** À chaque enregistrement. Si la personne quitte l'appli, on essaie tout de suite. */
export const change = () => { if (document.hidden) synchroniser(); else plusTard(); };

// ---------- Vidéos ----------
async function aEnvoyer() { const ids = new Set((await lireProjets()).flatMap(utilises)); return (await fichesDe([...ids].filter((id) => !nuage?.medias.has(id)))).filter((f) => f.taille > 0).sort((a, b) => a.taille - b.taille); }
function envoyerFichiers() {
  return envois ??= (async () => { try { await seul(`${CLE}-envoi`, async () => {
    const illisibles = new Set(), t0 = performance.now(); let deja = 0, repris = null; // repris : octets envoyés avant cette fois, qui ne comptent pas dans la vitesse
    for (;;) {
      const l = (await aEnvoyer()).filter((f) => (f.taille <= PETIT || etat?.videos) && !illisibles.has(f.id)), f = l[0]; if (!f || !etat || etat.perdu) return; const fichier = await fichierDe(f.id); if (!fichier) { illisibles.add(f.id); continue; }
      arretEnvoi = new AbortController(); envoi = { nom: f.nom, fait: deja, total: deja + l.reduce((s, x) => s + x.taille, 0), t0, o0: repris ?? 0 }; montrer();
      const drive = await D.envoyer(fichier, { name: f.nom, mimeType: fichier.type || 'application/octet-stream', parents: [nuage.dossier], appProperties: { braise: 'media', id: f.id } }, { uri: etat.envoi?.id === f.id && etat.envoi.taille === f.taille ? etat.envoi.uri : null, signal: arretEnvoi.signal,
        noter: (uri) => { etat.envoi = { id: f.id, uri, taille: f.taille }; garder(); }, suivi: (o) => { envoi.o0 = repris ??= o; envoi.fait = deja + o; montrer(); } });
      deja += f.taille; nuage.medias.set(f.id, { drive, nom: f.nom, taille: f.taille, type: fichier.type }); if (etat) { etat.envoi = null; garder(); }
    }
  }); } catch (e) { if (!arretEnvoi?.signal.aborted) probleme(e); } })().finally(() => { envois = envoi = arretEnvoi = null; montrer(); });
}
/** Accès au Drive pour un montage à qui il manque des fichiers. */
export const drive = () => (!etat || etat.perdu || !nuage ? null : {
  taille: (id) => nuage.medias.get(id)?.taille ?? 0, type: (f) => nuage.medias.get(f.id)?.type ?? '',
  prendre: async (id, o) => { const m = nuage.medias.get(id); if (!m.drive) { nuage = ranger(await D.fichiers()); return D.telecharger(nuage.medias.get(id).drive, m.taille, o); } return D.telecharger(m.drive, m.taille, o); },
  annexe: async (id) => { const a = nuage.annexes.get(id); return a ? (await D.lire(a.drive)).text() : null; },
});

// ---------- Accueil ----------
export const dansLeDrive = (id) => !!etat && !!nuage?.montages.has(id);
/** Montages du Drive qui ne sont pas sur cet appareil. */
export function cartes(locaux) {
  if (!etat || !nuage) return []; const la = new Set(locaux.map((p) => p.id));
  return [...nuage.montages.values()].filter((x) => !la.has(x.id)).sort((a, b) => b.modifie - a.modifie).map((x) => {
    const vue = h('span.vue-drive', {}, icone('nuagebas')), li = h('li', {}, h('button.projet', { type: 'button', onclick: () => ouvrir(x) }, vue, h('strong', {}, x.nom), h('span', {}, `${duree(x.duree)}, dans ton Drive`)), h('button.rond', { type: 'button', 'aria-label': `Supprimer ${x.nom} du Drive`, onclick: () => jeter(x) }, icone('supprimer')));
    lireMontage(x).then((p) => { if (p.apercu) vue.prepend(h('img', { src: p.apercu, alt: '' })); }).catch(() => {}); return li;
  });
}
async function ouvrir(x) {
  const pr = progression(`Ouverture de « ${x.nom} »`, { annulable: false }); let p; pr.avance(null, 'Lecture dans ton Google Drive');
  try { p = await lireMontage(x); await ecrireProjet(p); etat.bases[p.id] = x.e; garder(); } catch (e) { probleme(e); montrer(); message(e instanceof D.Absent ? 'Ce montage n’est plus dans ton Drive.' : 'Ce montage n’a pas pu être lu dans ton Drive. Vérifie ta connexion et réessaie.', { erreur: true }); return; } finally { pr.fermer(); }
  await hote.reprendre(p);
}
async function jeter(x) {
  if (!(await hote.demander(`Supprimer « ${x.nom} » de ton Drive ?`, 'Il ira dans la corbeille de ton Google Drive, où tu peux encore le reprendre pendant 30 jours.', 'Supprimer'))) return;
  try {
    const ids = utilises(await lireMontage(x)), garde = new Set((await lireProjets()).flatMap(utilises)); for (const y of nuage.montages.values()) if (y.id !== x.id) for (const id of utilises(await lireMontage(y))) garde.add(id);
    await D.corbeille(x.drive); nuage.montages.delete(x.id); delete etat.bases[x.id]; garder(); for (const id of ids) if (!garde.has(id)) for (const m of [nuage.medias, nuage.annexes]) if (m.get(id)?.drive) { await D.corbeille(m.get(id).drive); m.delete(id); }
  } catch (e) { probleme(e); message('La suppression n’a pas marché. Vérifie ta connexion et réessaie.', { erreur: true }); } hote.liste(true);
}

// ---------- Connexion ----------
const G = '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>';
const logoG = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 48 48'); s.setAttribute('class', 'logo-g'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = G; return s; };
/** Google refuse la connexion dans le navigateur intégré à une autre appli. */
export const integre = (ua) => /musical_ly|BytedanceWebview|TikTok|Instagram|FBAN|FBAV|Snapchat|Twitter|; wv\)/i.test(ua);
function connecter() {
  if (integre(navigator.userAgent)) return message('Google ne marche pas ici. Ouvre Braise dans Safari ou Chrome pour te connecter.', { erreur: true });
  if (hote.occupe()) return message('Ta vidéo est en train d’être créée. Connecte-toi quand elle sera prête.'); location.href = 'google/debut';
}
async function deconnecter() {
  arretEnvoi?.abort(); if (etat) try { localStorage.setItem(ANCIENNES, JSON.stringify({ email: etat.email, bases: etat.bases })); } catch {} etat = nuage = null; souci = ''; lus.clear(); garder(); D.oublierJeton(); fenetre?.d.close(); montrer(); hote.liste(true);
  try { await fetch('google/sortie', { method: 'POST' }); message('Tu es déconnecté. Tes montages restent sur cet appareil et dans ton Drive.', { duree: 6000 }); } catch { message('Déconnecté sur cette page. Sans réseau, recommence plus tard pour finir.', { erreur: true }); }
}
async function arriver() {
  const pr = progression('Connexion à Google', { annulable: false }); pr.avance(null, 'Un instant');
  try {
    const { profil } = await D.jeton(true), vieux = lire(ANCIENNES), meme = etat?.email === profil.email; etat = { videos: false, ...(meme ? etat : { bases: vieux?.email === profil.email ? vieux.bases : {} }), nom: profil.nom, email: profil.email, perdu: false }; if (!meme) nuage = null; garder();
    if (profil.photo) fetch(profil.photo, { referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.blob() : null)).then((b) => b && new Promise((ok) => { const l = new FileReader(); l.onload = () => ok(l.result); l.readAsDataURL(b); })).then((x) => { if (x && etat) { etat.photo = x; garder(); montrer(); } }).catch(() => {});
  } catch (e) { console.warn('Connexion', e); message('La connexion à Google n’a pas abouti. Réessaie.', { erreur: true }); return; } finally { pr.fermer(); }
  montrer(); voir(); synchroniser();
}
const REPONSES = { refus: 'Connexion annulée. Tu peux continuer sans compte.', case: 'Il manque ton accord pour Google Drive. Reconnecte-toi et coche la case « Google Drive ».', bientot: 'La connexion avec Google n’est pas encore prête.', erreur: 'La connexion à Google n’a pas abouti. Réessaie.' };

// ---------- Bouton et fenêtre ----------
const visage = () => (etat.photo ? h('img', { src: etat.photo, alt: '' }) : h('span', {}, (etat.nom || etat.email || '?').trim()[0].toUpperCase()));
const occupe = () => !!tour || !!envoi;
function montrer() {
  const b = $('#compte'); if (!b) return; const genre = etat ? (etat.perdu || souci ? 'attention' : occupe() ? 'cours' : 'bien') : 'google', cle = `${genre} ${etat?.email} ${etat?.photo?.length}`; b.hidden = false;
  if (b.dataset.cle !== cle) { b.dataset.cle = cle; b.className = etat ? `avatar ${genre}` : 'google'; b.replaceChildren(...(etat ? [visage()] : [logoG(), h('span', {}, 'Se connecter avec Google')])); if (etat) b.setAttribute('aria-label', `Ton compte Google : ${{ attention: 'à vérifier', cours: 'sauvegarde en cours', bien: 'montages sauvegardés' }[genre]}`); else b.removeAttribute('aria-label'); }
  if (fenetre) remplir();
}
const phrase = () => {
  const n = nuage?.montages.size ?? 0; if (etat.perdu) return 'Google demande que tu te reconnectes pour continuer la sauvegarde.'; if (souci === 'plein') return 'Ton Google Drive est plein. Libère de la place, ou arrête la sauvegarde des vidéos.'; if (souci === 'reseau') return 'Pas de réseau pour le moment. La sauvegarde reprendra toute seule.'; if (souci) return 'La sauvegarde n’a pas marché. Elle va réessayer dans une minute.';
  return tour && !nuage ? 'Recherche de tes montages dans ton Drive.' : tour ? 'Sauvegarde de tes montages.' : n ? `${n > 1 ? `Tes ${n} montages sont sauvegardés` : 'Ton montage est sauvegardé'} dans ton Drive, dossier « Braise ».` : 'Tes montages seront sauvegardés dans ton Drive, dossier « Braise ».';
};
function voir() {
  fenetre?.d.close(); const etatDit = h('p', { role: 'status' }), barre = h('progress', { max: 1 }), detail = h('p.aide', {}), actions = h('div.actions'), choix = h('div');
  const d = h('dialog.fenetre.petite.compte', { onclose: () => { d.remove(); if (fenetre?.d === d) fenetre = null; } }, h('div.identite', {}, h('div.avatar', {}, visage()), h('div', {}, h('strong', {}, etat.nom || 'Ton compte Google'), h('span', {}, etat.email))), etatDit, choix, barre, detail, actions);
  fenetre = { d, etatDit, barre, detail, actions, choix, cle: '' }; document.body.append(d); remplir(); d.showModal();
}
async function remplir() {
  const f = fenetre; if (!etat) return; f.etatDit.textContent = phrase(); f.barre.hidden = f.detail.hidden = !envoi;
  if (envoi) { const s = (performance.now() - envoi.t0) / 1000, v = (envoi.fait - envoi.o0) / s; f.barre.value = envoi.fait / envoi.total; f.detail.textContent = `${envoi.nom} : ${poids(envoi.fait)} envoyés, ${poids(envoi.total - envoi.fait)} restants${s > 8 && v > 0 ? `, ${reste((envoi.total - envoi.fait) / v)}` : ''}. Garde Braise ouverte.`; }
  const cle = `${etat.perdu} ${souci} ${!!nuage} ${etat.videos} ${nuage?.medias.size}`; if (f.cle === cle) return; f.cle = cle;
  f.actions.replaceChildren(bouton('Se déconnecter', deconnecter, { classe: 'discret' }), etat.perdu ? bouton('Se reconnecter', connecter, { classe: 'principal' }) : souci ? bouton('Réessayer', synchroniser, { classe: 'principal' }) : bouton('Fermer', () => f.d.close(), { classe: 'principal' }));
  const grosses = nuage ? (await aEnvoyer()).filter((x) => x.taille > PETIT).reduce((s, x) => s + x.taille, 0) : 0; if (fenetre !== f || f.cle !== cle) return;
  f.choix.replaceChildren(interrupteur('Sauvegarder aussi les vidéos', etat.videos, (v) => { etat.videos = v; garder(); if (v) synchroniser(); else arretEnvoi?.abort(); montrer(); }, grosses ? `${poids(grosses)} à envoyer, plutôt en Wi-Fi. Sans elles, tu devras rechoisir tes vidéos sur ton autre appareil.` : etat.videos ? 'Tes vidéos sont dans ton Drive.' : 'Pour les retrouver aussi sur ton autre appareil. Plutôt en Wi-Fi.'));
}

/**
 * h2 : { ouvert(): montage ouvert ou null, occupe(): vrai pendant un export, liste(change): remet l'accueil à jour, reprendre(p), demander(titre, texte, oui) }
 */
export function installer(h2) {
  hote = h2; const u = new URL(location.href), r = u.searchParams.get('google'); if (r) { u.searchParams.delete('google'); history.replaceState(null, '', u); }
  $('#compte').onclick = () => (etat ? voir() : connecter()); montrer(); const note = $('#sans-compte'); if (note) note.textContent = 'Gratuit et sans filigrane. Tes vidéos restent sur ton appareil, sauf si tu te connectes et choisis de les sauvegarder.'; $('#vie-privee').hidden = false;
  if (r === 'ok') arriver(); else { if (r) message(REPONSES[r] ?? REPONSES.erreur, { erreur: r !== 'refus', duree: 9000 }); if (etat && !etat.perdu) setTimeout(synchroniser, 3000); }
  const retour = () => { if (!document.hidden && etat && !etat.perdu && !hote.occupe() && (enRetard || souci === 'reseau' || performance.now() - vuLe > 300000)) synchroniser(); }; addEventListener('online', retour); document.addEventListener('visibilitychange', retour);
}
