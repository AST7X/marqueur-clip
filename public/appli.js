import {
  CATEGORIES, ecoule, formatDate, formatDecalage, formatHeure, formatTemps,
  lienVod, lireDecalage, lireVod, tempsMarque, texteListe, trier,
} from './logique.js';

const CLE = 'marqueur-clip';
const RECULS = [0, 10, 15, 20, 30, 45, 60, 90, 120];
const PRECISER = 10; // secondes pendant lesquelles une catégorie précise la dernière marque
const $ = (id) => document.getElementById(id);

/* ---------- Données ---------- */

// live : { id, debut, fin, decalage, vod, marques: [{ id, appui, recul, categorie, note }] }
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

function demarrer() {
  if (enCours()) return afficher();
  etat.lives.push({ id: nouvelId(), debut: Date.now(), fin: null, decalage: 0, vod: '', marques: [] });
  sauver();
  navigator.storage?.persist?.().catch(() => {});
  $('message').hidden = true;
  afficher();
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
}

function marquer(categorie = 'autre') {
  const live = enCours();
  if (!live) return;
  const maintenant = Date.now();
  const precedente = live.marques.at(-1);
  if (precedente && Math.abs(maintenant - precedente.cree) < 700) return; // rebond du doigt
  live.marques.push({
    id: nouvelId(), cree: maintenant, appui: ecoule(live, maintenant), recul: etat.recul, categorie, note: '',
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
  dire('Marque annulée', () => remettre(live.id, m));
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
    $('derniere').replaceChildren(temps, ` ${CATEGORIES[m.categorie]}, ${pluriel(live.marques.length)}`);
  } else {
    $('derniere').textContent = 'Aucune marque pour l’instant';
  }
  tic();
}

function tic() {
  const live = enCours();
  if (!live || $('direct').hidden) return;
  $('chrono').textContent = formatTemps(ecoule(live));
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

/* ---------- Revue ---------- */

function afficherRevue(live) {
  $('revue-titre').textContent = formatDate(live.debut);
  $('vod').value = live.vod ? `https://www.twitch.tv/videos/${live.vod}` : '';
  aideVod(live.vod ? 'ok' : 'vide');
  resumer(live);
  $('moments').replaceChildren(...trier(live.marques).map((m) => ligneMoment(live, m)));
  majTemps(live);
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
  li.append(el('div', { className: 'moment' }, el('a', { className: 'trait', target: '_blank', rel: 'noopener' }), dessin, choix, oter), note);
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
$('demarrer').onclick = demarrer;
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
document.addEventListener('visibilitychange', () => { tic(); garderEcranAllume(); });
addEventListener('hashchange', afficher);
addEventListener('storage', (e) => { // l'appli est ouverte dans un autre onglet
  if (e.key === CLE || e.key === null) { etat = lire(); afficher(); }
});
setInterval(tic, 250);
afficher();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
