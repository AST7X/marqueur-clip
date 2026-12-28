import {
  CATEGORIES, ecoule, formatDate, formatDecalage, formatHeure, formatTemps,
  lienVod, lireDecalage, lireVod, tempsMarque, texteListe, trier,
} from './logique.js';
import * as twitch from './twitch.js';
import { creerOrbe } from './orbe.js';

const CLE = 'marqueur-clip';
const RECULS = [0, 10, 15, 20, 30, 45, 60, 90, 120];
const PRECISER = 10; // secondes pendant lesquelles une catégorie précise la dernière marque
const $ = (id) => document.getElementById(id);

/* ---------- Données ---------- */

// live : { id, debut, fin, decalage, vod, stream?, marques: [{ id, cree, appui, recul, categorie, note, clip? }] }
// clip : { etat: 'attente' | 'creation' | 'pret' | 'echec', id, modifier, url, image }
let etat = lire();

function lire() {
  const vide = { recul: 30, lives: [] };
  let brut = null;
  try {
    brut = localStorage.getItem(CLE);
    return brut ? { ...vide, ...JSON.parse(brut) } : vide;
  } catch {
    // Données illisibles : on garde une copie plutôt que de l'écraser.
    try { if (brut) localStorage.setItem(`${CLE}-illisible`, brut); } catch { /* stockage bloqué */ }
    return vide;
  }
}

function sauver() {
  try {
    localStorage.setItem(CLE, JSON.stringify(etat));
    return true;
  } catch {
    dire('Sauvegarde impossible : libère de l’espace ou quitte la navigation privée.');
    return false;
  }
}

const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const enCours = () => etat.lives.find((l) => l.fin === null);
const liveOuvert = () => {
  const id = location.hash.match(/^#live\/(.+)$/)?.[1];
  return etat.lives.find((l) => l.id === id && l.fin !== null);
};

/* ---------- Petits outils d'affichage ---------- */

function el(balise, proprietes = {}, ...enfants) {
  const n = document.createElement(balise);
  for (const [cle, v] of Object.entries(proprietes)) {
    if (cle.startsWith('data-') || cle.startsWith('aria-')) n.setAttribute(cle, v);
    else n[cle] = v;
  }
  n.append(...enfants);
  return n;
}

function forme(categorie) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'forme');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#f-${categorie}`);
  svg.append(use);
  return svg;
}

let minuterieMessage;
function dire(texte, retablir) {
  const [span, bouton] = $('message').children;
  span.textContent = texte;
  bouton.hidden = !retablir;
  bouton.onclick = () => { $('message').hidden = true; retablir(); };
  $('message').hidden = false;
  clearTimeout(minuterieMessage);
  minuterieMessage = setTimeout(() => { $('message').hidden = true; }, retablir ? 7000 : 4000);
}

const pluriel = (n) => `${n} moment${n > 1 ? 's' : ''}`;

/* ---------- Écran allumé ---------- */

let verrou = null;
let demandeEnCours = false;
async function garderEcranAllume() {
  if (!enCours() || verrou || demandeEnCours || document.visibilityState !== 'visible') return;
  demandeEnCours = true;
  try {
    const v = await navigator.wakeLock.request('screen');
    v.addEventListener('release', () => { verrou = null; afficherEcran(); });
    verrou = v;
    if (!enCours()) v.release();
  } catch { /* non géré ou refusé (économie d'énergie) : afficherEcran le signale */ }
  demandeEnCours = false;
  afficherEcran();
}

function afficherEcran() {
  $('ecran').textContent = verrou
    ? 'L’écran reste allumé'
    : 'L’écran peut s’éteindre : désactive la mise en veille du téléphone';
  $('ecran').classList.toggle('erreur', !verrou);
}

/* ---------- Direct ---------- */

creerOrbe($('orbe-accueil'), { continu: true, rayon: 0.44 });
const orbeDirect = creerOrbe($('orbe-direct'), { rayon: 0.42 });

function demarrer(stream) {
  if (enCours()) return afficher();
  etat.lives.push({ id: nouvelId(), debut: stream?.debut ?? Date.now(), fin: null, decalage: 0, vod: '', stream: stream?.id, marques: [] });
  sauver();
  navigator.storage?.persist?.().catch(() => {});
  $('message').hidden = true;
  afficher();
  if (!stream) suivreTwitch();
}

function vibrer(motif) {
  return navigator.vibrate?.(motif) ?? false;
}

let vibrationEnAttente = null;
function confirmer(categorie, motif) {
  // Juste après un rechargement, le navigateur peut refuser de vibrer avant que le doigt se relève.
  vibrationEnAttente = vibrer(motif) ? null : motif;
  const direct = $('direct');
  direct.dataset.c = categorie;
  direct.classList.remove('eclair');
  void direct.offsetWidth; // relance l'animation
  direct.classList.add('eclair');
  orbeDirect.impulsion(getComputedStyle(direct).getPropertyValue('--c'));
}

function marquer(categorie = 'autre') {
  const live = enCours();
  if (!live) return;
  const maintenant = Date.now();
  const precedente = live.marques.at(-1);
  if (precedente && Math.abs(maintenant - precedente.cree) < 700) return; // rebond du doigt
  live.marques.push({
    id: nouvelId(), cree: maintenant, appui: ecoule(live, maintenant), recul: etat.recul, categorie, note: '',
    ...(twitch.connecte() && { clip: { etat: 'attente' } }),
  });
  if (sauver()) confirmer(categorie, 120);
  afficherDirect(true);
}

const aPreciser = (live) => {
  const m = live?.marques.at(-1);
  const age = m ? Date.now() - m.cree : Infinity;
  return age >= 0 && age < PRECISER * 1000 ? m : null;
};

function choisirCategorie(categorie) {
  const recente = aPreciser(enCours());
  if (!recente) return marquer(categorie);
  recente.categorie = categorie;
  if (sauver()) confirmer(categorie, [50, 60, 50]);
  afficherDirect(true);
}

function annuler() {
  const live = enCours();
  const m = live?.marques.pop();
  if (!m) return;
  sauver();
  vibrer([40, 50, 40, 50, 40]);
  afficherDirect();
  dire(m.clip?.id ? 'Marque annulée. Le clip reste sur Twitch' : 'Marque annulée', () => remettre(live.id, m));
}

function remettre(idLive, marque) {
  const live = etat.lives.find((l) => l.id === idLive);
  if (!live) return;
  live.marques.push(marque);
  live.marques.sort((a, b) => a.cree - b.cree);
  sauver();
  afficher();
}

function terminer() {
  const live = enCours();
  if (!live) return afficher();
  envoyerClips(true);
  live.fin = Date.now();
  sauver();
  verrou?.release();
  location.hash = `live/${live.id}`;
  afficher();
}

function afficherDirect(nouvelle = false) {
  const live = enCours();
  const m = live.marques.at(-1);
  $('annuler').disabled = !m;
  $('annuler').style.visibility = m ? '' : 'hidden';
  if (m) {
    const temps = el('span', { className: `trait${nouvelle ? ' nouveau' : ''}`, 'data-c': m.categorie }, formatTemps(tempsMarque(m)));
    $('derniere').replaceChildren(temps, ` ${CATEGORIES[m.categorie]}, `, el('span', { id: 'suite' }, suite(live, m)));
  } else {
    $('derniere').textContent = 'Aucune marque pour l’instant';
  }
  tic();
}

const suite = (live, m) => ETATS_CLIP[m.clip?.etat] ?? pluriel(live.marques.length);

function tic() {
  envoyerClips();
  const live = enCours();
  if (!live || $('direct').hidden) return;
  $('chrono').textContent = formatTemps(ecoule(live));
  const derniere = live.marques.at(-1);
  if (derniere && $('suite')?.textContent !== suite(live, derniere)) $('suite').textContent = suite(live, derniere);
  $('reconnecter').hidden = !twitch.disponible || Boolean(twitch.connecte());
  const recente = aPreciser(live);
  const consigne = recente ? 'Précise la catégorie de cette marque' : 'Marquer directement en';
  if ($('consigne').textContent !== consigne) $('consigne').textContent = consigne;
  for (const b of $('categories').children) {
    b.setAttribute('aria-pressed', String(recente?.categorie === b.dataset.c));
  }
}

/** Réagit dès que le doigt touche : un doigt qui glisse compte quand même. */
function auToucher(bouton, action) {
  let dernierAppui = -Infinity;
  bouton.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dernierAppui = performance.now();
    action();
  });
  bouton.addEventListener('click', () => { // clavier, lecteur d'écran
    if (performance.now() - dernierAppui > 1500) action();
  });
}

/* ---------- Twitch ---------- */

const ETATS_CLIP = { attente: 'clip dans un instant', creation: 'clip en création', pret: 'clip créé', echec: 'clip raté' };
const FENETRE_CLIP = 60_000; // au-delà, Twitch n'a plus le moment en mémoire

// Relit la marque à chaque fois : elle a pu être annulée pendant l'appel à Twitch.
const marqueParId = (id) => etat.lives.flatMap((l) => l.marques).find((m) => m.id === id);

function changerClip(id, changements) {
  const m = marqueParId(id);
  if (!m) return;
  m.clip = { ...m.clip, ...changements };
  sauver();
  const live = liveOuvert();
  const li = document.querySelector(`#moments [data-id="${id}"]`);
  if (!enCours() && live && li) { li.querySelector('.clip')?.remove(); li.append(...blocClip(m)); }
}

function erreurTwitch(e) {
  if (e.statut !== 401 || !twitch.connecte()) return;
  twitch.deconnecter();
  dire('Connexion Twitch expirée. Touche « Connecter Twitch »');
  if (!enCours()) afficher();
}

/** Le clip part 10 s après la marque : le temps de préciser la catégorie ou d'annuler. */
const envois = new Map(); // id de marque → heure du dernier essai
function envoyerClips(toutDeSuite = false) {
  if (!twitch.connecte()) return;
  for (const m of enCours()?.marques ?? []) {
    if (m.clip?.etat !== 'attente') continue;
    const age = Date.now() - m.cree;
    if (age > FENETRE_CLIP) changerClip(m.id, { etat: 'echec' });
    else if ((toutDeSuite || age >= PRECISER * 1000) && Date.now() - (envois.get(m.id) ?? 0) > 8000) envoyerClip(m);
  }
}

async function envoyerClip(m) {
  envois.set(m.id, Date.now());
  try {
    const clip = await twitch.creerClip(`${CATEGORIES[m.categorie]} à ${formatTemps(tempsMarque(m))}`);
    changerClip(m.id, { etat: 'creation', ...clip });
    setTimeout(verifierClips, 5000);
  } catch (e) {
    // Sans statut : coupure réseau, on réessaie tant que le moment est récent.
    if (e.statut) changerClip(m.id, { etat: 'echec' });
    erreurTwitch(e);
  }
}

/** Twitch met quelques secondes à fabriquer un clip : on redemande jusqu'à ce qu'il soit prêt. */
async function verifierClips() {
  const marques = etat.lives.flatMap((l) => l.marques).filter((m) => m.clip?.etat === 'creation').slice(-100);
  if (!marques.length || !twitch.connecte()) return;
  try {
    const clips = await twitch.lireClips(marques.map((m) => m.clip.id));
    for (const m of marques) {
      const c = clips.find((x) => x.id === m.clip.id);
      if (c) changerClip(m.id, { etat: 'pret', url: c.url, image: c.image });
      else if (Date.now() - m.cree > 120_000) changerClip(m.id, { etat: 'echec' });
    }
    if (etat.lives.some((l) => l.marques.some((m) => m.clip?.etat === 'creation'))) setTimeout(verifierClips, 5000);
  } catch (e) { erreurTwitch(e); }
}

/** Cale l'appli sur le live Twitch : démarrage, heure exacte et fin. */
let suiviEnCours = false;
let horsLigneDepuis = null;
async function suivreTwitch() {
  if (!twitch.connecte() || suiviEnCours || document.visibilityState !== 'visible') return;
  suiviEnCours = true;
  try {
    const stream = await twitch.liveActuel();
    const live = enCours();
    if (stream) horsLigneDepuis = null;
    if (live?.stream && live.stream !== stream?.id) {
      horsLigneDepuis ??= Date.now();
      // Une petite coupure n'arrête pas le live ; un nouveau live Twitch, si.
      if (stream || Date.now() - horsLigneDepuis > 120_000) await finAutomatique(live);
    } else if (live && !live.stream && stream && live.debut > stream.debut - 600_000) {
      const ecart = Math.round((live.debut - stream.debut) / 1000);
      for (const m of live.marques) m.appui += ecart;
      Object.assign(live, { debut: stream.debut, stream: stream.id });
      etat.dernierStream = stream.id;
      sauver();
      afficherDirect();
    }
    // Live déjà suivi, ou terminé à la main avant que Twitch ne l'annonce : ne pas le relancer.
    const dejaFait = stream && (etat.dernierStream === stream.id || etat.lives.some((l) => !l.stream && l.fin > stream.debut));
    if (stream && !enCours() && !dejaFait) {
      etat.dernierStream = stream.id;
      if (location.hash) history.replaceState(null, '', location.pathname);
      demarrer(stream);
      dire('Ton live Twitch est détecté, le chrono est calé dessus');
    }
  } catch (e) { erreurTwitch(e); }
  suiviEnCours = false;
}

async function finAutomatique({ id, stream }) {
  const vod = await twitch.vodDuLive(stream).catch(() => null);
  const live = etat.lives.find((l) => l.id === id);
  if (!live || live.fin !== null) return;
  const derniere = Math.max(live.debut, ...live.marques.map((m) => m.cree));
  live.fin = vod ? Math.max(derniere, vod.debut + lireDecalage(vod.duree) * 1000) : Date.now();
  if (vod) live.vod ||= vod.id;
  sauver();
  horsLigneDepuis = null;
  verrou?.release();
  $('confirmer').close();
  location.hash = `live/${live.id}`;
  afficher();
  dire('Live Twitch terminé, voici tes moments');
}

async function trouverVod(live) {
  if (!live.stream || live.vod || !twitch.connecte()) return;
  try {
    const vod = await twitch.vodDuLive(live.stream);
    const ouvert = liveOuvert();
    if (!vod || ouvert?.id !== live.id || ouvert.vod || $('vod').value) return;
    ouvert.vod = vod.id;
    sauver();
    $('vod').value = `https://www.twitch.tv/videos/${vod.id}`;
    aideVod('ok');
    majTemps(ouvert);
  } catch (e) { erreurTwitch(e); }
}

function image(clip) {
  const b = el('button', { className: 'clip-image', 'aria-label': 'Regarder le clip' });
  if (clip.image) b.style.backgroundImage = `url(${JSON.stringify(clip.image)})`;
  b.onclick = () => b.replaceWith(el('iframe', { src: twitch.lecteur(clip.id), allow: 'autoplay; fullscreen', allowFullscreen: true, title: 'Clip Twitch' }));
  return b;
}

const lienExterne = (href, texte) => el('a', { href, target: '_blank', rel: 'noopener', className: 'aide' }, texte);

/** Le clip d'un moment, à regarder dans l'appli (tableau vide s'il n'y en a pas). */
function blocClip(m) {
  if (!m.clip) return [];
  if (m.clip.etat !== 'pret') {
    const texte = { echec: 'Clip non créé. Le moment reste marqué : clippe-le depuis la VOD.' }[m.clip.etat] ?? 'Clip en création…';
    return [el('div', { className: 'clip' }, el('p', { className: 'aide' }, texte))];
  }
  const liens = el('p', { className: 'clip-liens' }, lienExterne(m.clip.url, 'Voir sur Twitch'));
  if (Date.now() - m.cree < 86_400_000) liens.append(lienExterne(m.clip.modifier, 'Recadrer ou renommer'));
  return [el('div', { className: 'clip' }, image(m.clip), liens)];
}

async function afficherClipsRecents() {
  $('clips-recents').hidden = !twitch.connecte();
  if (!twitch.connecte()) return;
  if (!$('clips').children.length) $('clips-aide').textContent = 'Chargement…';
  try {
    const clips = await twitch.clipsRecents();
    $('clips-aide').textContent = clips.length ? '' : 'Aucun clip pour l’instant. Pendant un live, chaque marque en crée un.';
    if ($('clips').querySelector('iframe')) return; // ne coupe pas un clip en lecture
    $('clips').replaceChildren(...clips.map((c) => el('li', { className: 'clip' },
      image(c), el('p', {}, c.titre), el('p', { className: 'aide' }, formatDate(c.cree)))));
  } catch (e) {
    $('clips-aide').textContent = 'Clips indisponibles. Vérifie ta connexion internet.';
    erreurTwitch(e);
  }
}

function afficherTwitch() {
  const compte = twitch.connecte();
  $('twitch').hidden = !twitch.disponible;
  $('twitch-etat').textContent = compte
    ? `Connecté à Twitch : ${compte.nom}`
    : 'Avec Twitch, le chrono suit ton live et chaque marque crée un clip.';
  $('twitch-bouton').textContent = compte ? 'Déconnecter' : 'Connecter Twitch';
  $('twitch-bouton').onclick = compte ? () => { twitch.deconnecter(); afficher(); } : twitch.allerSeConnecter;
}

/* ---------- Revue ---------- */

function afficherRevue(live) {
  $('revue-titre').textContent = formatDate(live.debut);
  $('vod').value = live.vod ? `https://www.twitch.tv/videos/${live.vod}` : '';
  aideVod(live.vod ? 'ok' : 'vide');
  resumer(live);
  $('moments').replaceChildren(...trier(live.marques).map((m) => ligneMoment(live, m)));
  majTemps(live);
  trouverVod(live);
  verifierClips();
}

function resumer(live) {
  const n = live.marques.length;
  $('revue-resume').textContent = `Commencé à ${formatHeure(live.debut)}, durée ${formatTemps(ecoule(live))}, ${pluriel(n)}`;
  $('moments-vide').hidden = n > 0;
  $('copier').hidden = n === 0;
}

function ligneMoment(live, m) {
  const choix = el('select', { 'aria-label': 'Catégorie' },
    ...Object.entries(CATEGORIES).map(([v, nom]) => el('option', { value: v }, nom)));
  choix.value = m.categorie;
  const li = el('li', { 'data-c': m.categorie, 'data-id': m.id });
  choix.onchange = () => {
    m.categorie = li.dataset.c = choix.value;
    li.querySelector('.forme').replaceWith(forme(m.categorie));
    sauver();
  };
  const note = el('textarea', { rows: 1, value: m.note, placeholder: 'Ajouter une note', 'aria-label': 'Note' });
  note.oninput = () => { m.note = note.value; sauver(); };
  const oter = el('button', { className: 'oter', 'aria-label': 'Supprimer ce moment' }, '×');
  oter.onclick = () => {
    live.marques.splice(live.marques.indexOf(m), 1);
    sauver();
    li.remove();
    resumer(live);
    dire('Moment supprimé', () => remettre(live.id, m));
  };
  const dessin = el('span', { className: 'symbole' }, forme(m.categorie));
  li.append(el('div', { className: 'moment' }, el('a', { className: 'trait', target: '_blank', rel: 'noopener' }), dessin, choix, oter), note, ...blocClip(m));
  return li;
}

/** Met à jour temps et liens sans toucher aux notes en cours de saisie. */
function majTemps(live) {
  $('decalage').value = formatDecalage(live.decalage);
  const aide = $('decalage-aide');
  aide.classList.remove('erreur');
  aide.textContent = live.decalage > 0
    ? 'Les moments sont placés plus loin dans la VOD que sur ton chrono.'
    : live.decalage < 0
      ? 'Les moments sont placés plus tôt dans la VOD que sur ton chrono.'
      : 'La VOD s’ouvre trop tôt ? Ajoute des secondes. Trop tard ? Enlèves-en.';
  for (const li of $('moments').children) {
    const m = live.marques.find((x) => x.id === li.dataset.id);
    const lien = li.querySelector('a');
    const t = tempsMarque(m, live.decalage);
    lien.textContent = formatTemps(t);
    if (live.vod) {
      lien.href = lienVod(live.vod, t);
      lien.setAttribute('aria-label', `Ouvrir la VOD à ${formatTemps(t)}`);
    } else {
      lien.removeAttribute('href');
      lien.removeAttribute('aria-label');
    }
  }
}

function aideVod(cas) {
  $('vod-aide').textContent = {
    vide: 'Colle le lien : chaque temps ouvrira la VOD au bon endroit.',
    ok: 'Touche un temps pour ouvrir la VOD à ce moment.',
    erreur: 'Lien non reconnu. Il doit ressembler à twitch.tv/videos/123456789.',
  }[cas];
  $('vod-aide').classList.toggle('erreur', cas === 'erreur');
}

function changerVod() {
  const live = liveOuvert();
  const texte = $('vod').value.trim();
  const vod = texte ? lireVod(texte) : '';
  aideVod(vod === null ? 'erreur' : vod ? 'ok' : 'vide');
  live.vod = vod ?? '';
  sauver();
  majTemps(live);
}

function changerDecalage(secondes) {
  const live = liveOuvert();
  live.decalage = secondes;
  sauver();
  majTemps(live);
}

async function copier() {
  const texte = texteListe(liveOuvert());
  try {
    await navigator.clipboard.writeText(texte);
  } catch {
    const zone = el('textarea', { value: texte, readOnly: true });
    zone.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.append(zone);
    zone.select();
    const ok = document.execCommand('copy');
    zone.remove();
    if (!ok) return dire('Copie refusée par le navigateur. Autorise le presse-papiers puis réessaie.');
  }
  dire('Liste copiée');
}

function supprimerLive() {
  const live = liveOuvert();
  etat.lives.splice(etat.lives.indexOf(live), 1);
  sauver();
  history.replaceState(null, '', location.pathname);
  afficher();
  dire('Live supprimé', () => { etat.lives.push(live); sauver(); afficher(); });
}

/* ---------- Accueil et navigation ---------- */

function afficherAccueil() {
  afficherTwitch();
  afficherClipsRecents();
  const lives = etat.lives.filter((l) => l.fin !== null).sort((a, b) => b.debut - a.debut);
  $('historique-vide').hidden = lives.length > 0;
  $('historique').replaceChildren(...lives.map((l) => el('li', {},
    el('a', { href: `#live/${l.id}` },
      el('span', {}, el('strong', {}, formatDate(l.debut)), el('span', { className: 'aide' }, `${formatHeure(l.debut)}, durée ${formatTemps(ecoule(l))}`)),
      el('span', { className: 'nombre' }, pluriel(l.marques.length))))));
}

let pageAffichee;
function afficher() {
  const live = liveOuvert();
  const page = enCours() ? 'direct' : live ? 'revue' : 'accueil';
  for (const p of ['accueil', 'direct', 'revue']) $(p).hidden = p !== page;
  document.body.classList.toggle('en-direct', page === 'direct');
  for (const s of document.querySelectorAll('select.recul')) s.value = etat.recul;
  if (page === 'direct') { afficherDirect(); afficherEcran(); garderEcranAllume(); }
  else if (page === 'revue') afficherRevue(live);
  else afficherAccueil();
  if (page !== pageAffichee) scrollTo(0, 0);
  pageAffichee = page;
}

/* ---------- Branchements ---------- */

for (const s of document.querySelectorAll('select.recul')) {
  s.append(...RECULS.map((r) => el('option', { value: r }, r ? `${r} s` : 'Aucun')));
  s.onchange = () => {
    etat.recul = Number(s.value);
    sauver();
    for (const autre of document.querySelectorAll('select.recul')) autre.value = etat.recul;
  };
}
for (const [cle, nom] of Object.entries(CATEGORIES)) {
  const b = el('button', { 'data-c': cle }, forme(cle), nom);
  auToucher(b, () => choisirCategorie(cle));
  $('categories').append(b);
}
auToucher($('marquer'), () => marquer());
$('demarrer').onclick = () => demarrer();
$('reconnecter').onclick = twitch.allerSeConnecter;
$('annuler').onclick = annuler;
$('terminer').onclick = () => { $('confirmer').returnValue = ''; $('confirmer').showModal(); };
$('confirmer').onclose = () => { if ($('confirmer').returnValue === 'oui') terminer(); };
$('vod').oninput = changerVod;
$('decalage').onfocus = (e) => e.target.select();
$('decalage').onchange = (e) => {
  const s = lireDecalage(e.target.value);
  if (s !== null) return changerDecalage(s);
  $('decalage-aide').textContent = 'Décalage illisible. Écris par exemple 45, -1:30 ou 1:02:03.';
  $('decalage-aide').classList.add('erreur');
};
for (const b of document.querySelectorAll('[data-pas]')) {
  b.onclick = () => changerDecalage(liveOuvert().decalage + Number(b.dataset.pas));
}
$('copier').onclick = copier;
$('supprimer-live').onclick = supprimerLive;

$('direct').addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerup', () => {
  if (vibrationEnAttente) vibrer(vibrationEnAttente);
  vibrationEnAttente = null;
  garderEcranAllume();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') envoyerClips(true); // l'appli va être mise en pause
  tic();
  garderEcranAllume();
  suivreTwitch();
});
addEventListener('hashchange', afficher);
addEventListener('storage', (e) => { // l'appli est ouverte dans un autre onglet
  if (e.key === CLE || e.key === null) { etat = lire(); afficher(); }
});
setInterval(tic, 250);
setInterval(suivreTwitch, 30_000);

const retour = await twitch.terminerConnexion();
afficher();
if (retour) {
  dire({ ok: 'Twitch est connecté', refus: 'Connexion Twitch annulée', erreur: 'Connexion Twitch impossible. Réessaie.' }[retour]);
}
suivreTwitch();
verifierClips();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
