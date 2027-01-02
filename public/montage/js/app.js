// Point d'entrée : accueil, atelier, historique, aperçu et export.
import * as P from './projet.js';
import { Moteur } from './moteur.js';
import { Lecteur } from './lecture.js';
import { Frise } from './frise.js';
import { TEXTE_BASE } from './texte.js';
import { chargerPolicesDe } from './polices.js';
import { RENDU_NEUTRE, rajeunirRendu, veutRelief } from './rendu.js';
import { ecran, preparerMedias, mediasDe } from './preparation.js';
import { cadrer } from './cadrage.js';
import { reprendre as reprendreAnalyses, surFin, enCours, analyserEnFond, estVoulu, vouloir } from './fond.js';
import { matieres, chargerMatieres } from './matieres.js';
import { laisserPasser, chercherAffichage, reliefAFaire, reliefManquant, mesurerImage, tailleMesure, garderSeul, fermerRelief, SOBRE } from './relief.js';
import { Allure, DIRECT, enMain, main } from './allure.js';
import { apprendre } from './apercu-vif.js';
import { medias, importer as lireFichier, lireProjets, ecrireProjet, supprimerProjet, chargerMedias, nettoyer, manquants, fichesDe } from './medias.js';
import { exporter, choisirEncodeur, laisserMonter } from './export.js';
import { preparerApercus, aPreparer, enPreparation, tropLong, copiePour } from './prerendu.js';
import { surFinale, enChargement } from './finale.js';
import { creerVideo, exportEnCours, estExporte, surExport, retrouverVideo } from './tache-export.js';
import { accorderVoix } from './dire.js';
import { NOUVELLE, estAncienne, lienBraise } from './adresse.js';
import { h, icone, bouton, choix, interrupteur, message, progression, choisirFichiers, choixOuvert, poids, enregistrerFichier, IOS, TACTILE, bouger, glisserVers } from './ui.js';
import { naitre, lancer, reprendre as poursuivre, suivreCases, centrer } from './elan.js';
import { melanger, wav } from './son.js';
import { plaque } from './plaque.js';
import { ETALON_NEUTRE } from './etalonnage.js';
import { EFFETS } from './shaders.js';
import { GOOGLE_ID } from './identifiant.js';

const $ = (s) => document.querySelector(s);
const MEDIA = 'video/*,image/*,.mov,.mp4,.mkv,.webm';

const app = {
  p: null, sel: null, ouvert: null, mode: null, histoire: [], rang: -1,
  get t() { return lecteur.t; },
  get clip() { return this.sel && this.p ? P.trouver(this.p, this.sel) : null; },
  get local() { const c = this.clip; return c ? P.borner(this.t - c.debut, 0, P.dureeClip(c)) : 0; },
  pause() { passage = null; if (lecteur.joue) { lecteur.pause(); majTransport(); frise.placer(); this.rendreBientot(); } },
  aller(t, caler = true) { lecteur.t = P.borner(t, 0, P.dureeProjet(this.p)); if (caler) frise.placer(); majTransport(); this.rendreBientot(); suivrePanneau(); this.suivreCoupe(); },
  selectionner(id) {
    if (this.mode === 'couper' && !this.ouvert) id ??= this.sousLigne()?.id ?? null; const avant = this.clip?.genre; this.sel = id; const c = this.clip; if (!c) this.sel = null;
    if (c && (this.t < c.debut || this.t >= P.finClip(c))) this.aller(P.borner(this.t, c.debut, P.finClip(c) - 0.02));
    if (this.ouvert && ((!c && SEL.has(this.ouvert)) || (c && c.genre !== avant) || !(outils(this).some((o) => o.id === this.ouvert) || ongletsDe(this, this.ouvert)?.includes(this.ouvert)))) this.fermerPanneau(); else if (this.ouvert) this.panneau(this.ouvert);
    frise.dessiner(); majOutils(); majTransport(); this.rendreBientot();
  },
  /** À appeler après chaque modification terminée : range, enregistre, ajoute à l'historique. */
  change({ histoire = true } = {}) {
    P.enchainer(this.p); accorderVoix(this.p); chargerPolicesDe(this.p); lecteur.version++; lecteur.t = P.borner(lecteur.t, 0, P.dureeProjet(this.p));
    if (histoire) {
      const s = JSON.stringify(this.p);
      if (s !== this.histoire[this.rang]) { this.histoire.splice(this.rang + 1); this.histoire.push(s); if (this.histoire.length > 150) this.histoire.shift(); this.rang = this.histoire.length - 1; }
    }
    if (!this.clip) this.sel = this.mode === 'couper' ? this.sousLigne()?.id ?? null : null; if (!this.p.principale.length) this.mode = null;
    majForme(); frise.glisser = !lecteur.joue; frise.dessiner(); frise.placer(); majOutils(); majTransport(); this.rendreBientot(); sauver();
  },
  /** Met le montage q à la place de celui qui est ouvert, en un seul pas annulable. */
  remplacer(q) { this.pause(); this.p = q; lecteur.p = q; this.change(); },
  voyager(d) {
    if (!this.histoire[this.rang + d]) return;
    this.pause(); this.rang += d; this.p = JSON.parse(this.histoire[this.rang]); lecteur.p = this.p;
    this.change({ histoire: false }); if (this.ouvert) this.clip || !SEL.has(this.ouvert) ? this.panneau(this.ouvert) : this.fermerPanneau();
  },
  rendreBientot() { sale = true; reveiller(); },
  panneau(id) {
    if (SEL.has(id) && !this.clip) return this.fermerPanneau();
    this.viseur?.remove(); this.viseur = null; if (moteur.entier) { moteur.entier = false; this.rendreBientot(); } this.ouvert = id; this.pause(); const def = PANNEAUX[id], z = $('#panneau'), haut = z.scrollTop, avantId = z.dataset.id, meme = avantId === id, onglets = ongletsDe(this, id), avant = z.querySelector('.onglets')?.scrollLeft ?? 0;
    const tete = onglets?.length > 1 ? h('div.onglets', { role: 'tablist' }, onglets.map((o) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(o === id), onclick: () => this.panneau(o) }, PANNEAUX[o].onglet ?? PANNEAUX[o].titre))) : h('h2', {}, def.titre);
    z.replaceChildren(h('div.tete-panneau', {}, tete, h('button.rond', { type: 'button', 'aria-label': 'Fermer', onclick: () => this.fermerPanneau() }, icone('ok'))), def.aide && h('p.aide', {}, def.aide) || '', ...[def.corps(this)].flat(Infinity).filter(Boolean));
    const ferme = !z.classList.contains('ouvert'); z.dataset.id = id; const ouvrir = () => { z.classList.add('ouvert'); $('#atelier').classList.add('avec-panneau'); if (ferme) majForme(); }; if (ferme) glisserVers($('#scene'), ouvrir); else ouvrir();
    z.scrollTop = meme ? haut : 0; majOutils(); const cote = onglets && avantId && !ferme && onglets.includes(avantId) ? Math.sign(onglets.indexOf(id) - onglets.indexOf(avantId)) : 0;
    if (ferme && !large()) lancer(z, [{ transform: 'translateY(90px)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'none', opacity: 1 }]); else if (!meme) for (const [i, e] of [...z.children].slice(1, 9).entries()) lancer(e, [{ opacity: 0, transform: cote ? `translateX(${cote * 42}px)` : 'translateY(14px)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }], undefined, { delay: i * 16, fill: 'backwards' });
    if (onglets?.length > 1) { const b = tete.querySelector('[aria-selected=true]'); tete.scrollLeft = avant; if (cote) centrer(tete, b); else if (b.offsetLeft < tete.scrollLeft + 20 || b.offsetLeft + b.offsetWidth > tete.scrollLeft + tete.clientWidth - 20) tete.scrollLeft = b.offsetLeft - 60; } poursuivre(); if (!meme) suivreCases(z);
  },
  /** Réglage « Couleurs » de toute la vidéo : reprend celui qui existe au lieu d'en empiler un nouveau. */
  couleurs() {
    const c = this.p.calques.find((x) => x.genre === 'effet' && x.nom === 'Couleurs' && this.t >= x.debut - 0.05 && this.t <= P.finClip(x) + 0.05);
    if (c) this.selectionner(c.id); else this.ajouterCalque('effet', { nom: 'Couleurs', debut: 0 }, Math.max(1, P.dureeProjet(this.p)));
    this.panneau('reglagesclip');
  },
  /** Enlève les réglages « Couleurs » refermés sans avoir rien changé. */
  enleverVides() {
    const vide = (c) => c.genre === 'effet' && c.nom === 'Couleurs' && !c.filtre && !c.effets.length && Object.values(c.reglages).every((v) => !v) && !c.masque && (!c.etalon || JSON.stringify(c.etalon) === NEUTRE || JSON.stringify(c.etalon) === NEUTRE2);
    if (!this.p?.calques.some(vide)) return; if (this.sel && vide(this.clip ?? {})) this.sel = null;
    this.p.calques = this.p.calques.filter((c) => !vide(c));
    const annule = JSON.stringify(this.p) === this.histoire[this.rang - 1]; if (annule) { this.histoire.splice(this.rang); this.rang--; } this.change({ histoire: !annule });
  },
  fermerPanneau() { const reglait = COULEUR.has(this.ouvert), ouvert = $('#panneau').classList.contains('ouvert') && !$('#atelier').hidden; this.viseur?.remove(); this.viseur = null; if (moteur.entier) { moteur.entier = false; this.rendreBientot(); } this.ouvert = null; if (reglait) queueMicrotask(() => { if (!this.ouvert) this.enleverVides(); }); const fermer = () => { $('#atelier').classList.remove('avec-panneau'); $('#panneau').classList.remove('ouvert'); if (ouvert) majForme(); }; if (ouvert) glisserVers($('#scene'), fermer); else fermer(); accueilPanneau(); majOutils();
    if (ouvert && !large()) for (const e of [$('#zone-frise'), $('#outils')]) lancer(e, [{ transform: 'translateY(30px)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'none', opacity: 1 }]); },
  /** Durée d'un ajout, limitée à la fin de la vidéo principale pour ne pas la prolonger avec du noir. */
  /** Où poser un ajout de d secondes : sous la tête de lecture, ou sur les dernières secondes si elle est à la fin. */
  placeAjout(d) {
    const c = this.p.principale.at(-1), bout = c ? P.finClip(c) : Infinity, t = this.t; if (t >= bout && c && P.dureeProjet(this.p) > bout + 0.3) return { debut: t, fin: t + d };
    return bout - t > 0.3 ? { debut: t, fin: Math.min(t + d, bout) } : { debut: Math.max(0, bout - d), fin: bout };
  },
  /** Demande des fichiers puis les ajoute. ou = 'principale' | 'calque' | 'son'. */
  async importer(ou = 'principale', fichiers) {
    fichiers ??= await choisirFichiers(ou === 'son' ? 'audio/*,video/*' : MEDIA, true);
    if (!fichiers.length) return; const e = [...fichiers].some((f) => !f.type.startsWith('image/')) ? ecran(ou === 'son' ? 'Ajout de ton son' : 'Ajout de ta vidéo') : null;
    try { const l = await lireTout(fichiers, e); if (!l.length) return; if (e) await preparerMedias(l, e); this.ajouter(l, ou); if (ou === 'principale' && this.p.format !== 'original' && await cadrer(this.p)) this.change(); if (e) { e.avance(0.97, 'Première image'); await lecteur.pret(3000); e.avance(1); } } finally { e?.fermer(); }
  },
  ajouter(liste, ou, { garder } = {}) {
    let dernier;
    if (ou === 'principale') {
      // Insère après le clip sous la tête de lecture
      const c0 = P.principaleA(this.p, this.t)?.a; let i = c0 ? this.p.principale.indexOf(c0) + 1 : this.p.principale.length;
      for (const m of liste) { if (m.genre === 'son') { this.ajouter([m], 'son'); continue; } dernier = P.nouveauClip(m.genre, { media: m.id, a: m.duree }); this.p.principale.splice(i++, 0, dernier); }
    } else if (ou === 'calque') for (const m of liste) { if (m.genre === 'son') continue; const { debut, fin } = this.placeAjout(m.duree); dernier = P.nouveauClip(m.genre, { media: m.id, a: fin - debut, debut, echelle: 0.5 }); this.p.calques.push(dernier); }
    else for (const m of liste) { if (!m.son) { message(`« ${m.nom} » ne contient pas de son.`, { erreur: true }); continue; } const total = P.dureeProjet(this.p), debut = this.t >= total - 0.3 ? 0 : this.t, reste = total - debut; dernier = P.nouveauClip('son', { media: m.id, a: reste > 0.3 ? Math.min(m.duree, reste) : m.duree, debut }); this.p.sons.push(dernier); }
    this.change(); if (dernier && !garder) this.selectionner(dernier.id);
  },
  ajouterCalque(genre, plus, duree = 3) {
    const { debut, fin } = this.placeAjout(duree), c = P.nouveauClip(genre, { a: fin - debut, debut, ...plus }); if (plus.debut !== undefined) c.a = duree;
    this.p.calques.push(c); this.change(); this.selectionner(c.id); return c;
  },
  poserEffet(v) { this.ajouterCalque('effet', { nom: EFFETS.find((e) => e[0] === v)?.[1], effets: [{ nom: v, force: 0.7 }] }); this.panneau('effetsclip'); },
  ajouterTexte(plus = {}) { const c = this.ajouterCalque('texte', { ...TEXTE_BASE, ...plus }); this.neuf = c.id; this.panneau('ecrire'); return c; },
  /** Petite image de l'aperçu, pour illustrer les filtres et effets. */
  capture(l = 160) {
    lecteur.dessiner(); const e = $('#ecran'), c = document.createElement('canvas'), k = l / Math.max(e.width, e.height); c.width = Math.max(1, Math.round(e.width * k)); c.height = Math.max(1, Math.round(e.height * k)); c.getContext('2d', { willReadFrequently: true }).drawImage(e, 0, 0, c.width, c.height); return c;
  },
  /** Le montage à l'instant courant, dessiné en l × H points. */
  photographier(l, H) { const e = $('#ecran'), avant = [moteur.l, moteur.h], c = document.createElement('canvas'); c.width = l; c.height = H; moteur.finesse = 1; moteur.direct = false; moteur.taille(l, H); try { lecteur.dessiner(); c.getContext('2d').drawImage(e, 0, 0, l, H); } finally { moteur.taille(...avant); this.rendreBientot(); } return c; },
  /** Image du clip c seul, sans aucun de ses réglages : sert à mesurer ses couleurs d'origine. */
  captureSans(c, l) {
    const garde = { ...c }, autres = this.p.calques, effet = c.genre === 'effet'; this.p.calques = autres.filter((x) => (effet ? x.genre !== 'effet' && x.genre !== 'texte' : x === c));
    Object.assign(c, { reglages: { ...P.REGLAGES_NEUTRES }, filtre: null, etalon: null, effets: [], fondVert: null, detourage: false, masque: null, melange: 'normal', opacite: 1, animE: null, animS: null, animB: null, flouMouv: null });
    try { return this.capture(l); } finally { for (const k of Object.keys(c)) if (!(k in garde)) delete c[k]; Object.assign(c, garde); this.p.calques = autres; this.rendreBientot(); }
  },
  get numeroImage() { return lecteur.numero; },
  attendreImage: () => lecteur.pret(2500),
  jouer() { if (!lecteur.joue) { lecteur.jouer(); majTransport(); } },
  /** Joue un court passage, puis revient où on était. */
  jouerDe(t, d) { this.pause(); const retour = this.t; this.aller(Math.max(0, t)); passage = { fin: Math.max(0, t) + d, retour }; lecteur.jouer(); majTransport(); },
  jouerUnPeu() { const c = this.clip; if (!c) return; const t = this.t > P.finClip(c) - 0.6 ? c.debut : this.t; this.jouerDe(t, Math.min(1.6, P.finClip(c) - t - 0.03)); passage.retour = t; },
  /** Montre une animation : le début, la fin ou un passage du clip. */
  montrer(c, k) { const d = P.dureeClip(c), a = c[k].duree; this.jouerDe(k === 'animS' ? c.debut + Math.max(0, d - a - 0.3) : c.debut, k === 'animS' ? Math.min(d, a + 0.3) - 0.02 : Math.min(d - 0.03, k === 'animB' ? Math.max(1.5, a * 1.5) : a + 0.5)); passage.retour = k === 'animE' ? c.debut + Math.min(d - 0.05, a + 0.1) : k === 'animS' ? c.debut + Math.max(0, d - a - 0.05) : passage.retour; },
  /** Cadre à poser sur l'image pour viser un objet : { zone: { x, y, l, h } } en fractions de l'image, centre et taille. */
  viser(zone) {
    this.viseur?.remove(); const s = $('#scene'), e = h('div.viseur', {}, h('i', { 'data-coin': '' })), o = { zone }, placer = () => { e.style.cssText = `left:${(zone.x - zone.l / 2) * 100}%;top:${(zone.y - zone.h / 2) * 100}%;width:${zone.l * 100}%;height:${zone.h * 100}%`; };
    e.addEventListener('pointerdown', (ev) => {
      ev.stopPropagation(); ev.preventDefault(); this.pause(); e.setPointerCapture(ev.pointerId); const r = s.getBoundingClientRect(), coin = ev.target !== e, x0 = ev.clientX, y0 = ev.clientY, z = { ...zone };
      const bouge = (f) => { const dx = (f.clientX - x0) / r.width, dy = (f.clientY - y0) / r.height; if (coin) { zone.l = P.borner(z.l + dx * 2, 0.04, 1); zone.h = P.borner(z.h + dy * 2, 0.04, 1); } else { zone.x = P.borner(z.x + dx, 0, 1); zone.y = P.borner(z.y + dy, 0, 1); } placer(); }, fin = () => e.removeEventListener('pointermove', bouge);
      e.addEventListener('pointermove', bouge); e.addEventListener('pointerup', fin, { once: true }); e.addEventListener('pointercancel', fin, { once: true });
    });
    placer(); s.append(e); this.viseur = e; return o;
  },
  // Repères de la frise
  repere() { return this.p?.reperes?.find((r) => Math.abs(r - this.t) < 0.05); },
  basculerRepere() { const r = this.repere(); this.p.reperes = r !== undefined ? this.p.reperes.filter((x) => x !== r) : [...(this.p.reperes ?? []), this.t].sort((a, b) => a - b); this.change(); },
  /** Enlève la partie du clip choisi située avant ou après la tête de lecture. */
  // ---------- Couper ----------
  /** Morceau de la vidéo principale sous la ligne blanche. */
  sousLigne() { const l = this.p.principale; return l.find((c) => this.t < P.finClip(c) - 1e-3) ?? l.at(-1); },
  /** Pendant la coupe, le morceau choisi suit la ligne blanche. */
  suivreCoupe() {
    if (this.mode !== 'couper' || this.ouvert) return; const c = this.clip; if (c && this.t >= c.debut - 1e-3 && this.t < P.finClip(c) - 1e-3) return;
    const m = this.sousLigne(); if (m && m.id !== this.sel) { this.sel = m.id; frise.dessiner(); this.rendreBientot(); }
  },
  /** Ouvre ou ferme les outils de coupe : la frise reste visible, et on n'a pas besoin de choisir un clip d'abord. */
  couper(oui) {
    if (oui && !this.p.principale.length) return message('Ajoute d’abord une vidéo.'); this.fermerPanneau(); this.mode = oui ? 'couper' : null; this.selectionner(null);
    if (oui) message('Fais glisser la vidéo sous la ligne blanche, puis touche « Couper ici ».', { duree: 5000 });
  },
  couperIci() {
    const c = this.clip ?? this.sousLigne(), d = c && P.diviser(this.p, c.id, this.t); if (!d) return message('La ligne blanche est au bord du morceau. Avance ou recule un peu, puis coupe.');
    navigator.vibrate?.(12); this.change(); this.selectionner(d.id); message('Coupé. Touche le morceau à enlever, puis « Supprimer ».');
  },
  supprimerMorceau() {
    const c = this.clip; if (!c) return; const piste = P.pisteDe(this.p, c.id); if (piste === 'principale' && this.p.principale.length < 2) return message('Coupe d’abord ta vidéo : là, tout serait supprimé.');
    this.p[piste] = this.p[piste].filter((x) => x !== c); this.sel = null; this.change(); this.suivreCoupe(); message('Morceau supprimé.', { action: ['Annuler', () => this.voyager(-1)] });
  },
  transitionIci(nom = null) {
    const l = this.p.principale.slice(0, -1); if (!l.length) return message('Coupe d’abord ta vidéo en deux : la transition se met entre deux morceaux.');
    const c = l.reduce((a, b) => (Math.abs(P.finClip(b) - this.t) < Math.abs(P.finClip(a) - this.t) ? b : a)); if (nom) { c.transition = { nom, duree: c.transition?.duree ?? 0.6 }; this.change(); } this.selectionner(c.id); this.panneau('transition'); this.aller(P.finClip(c) - 0.02);
  },
  rognerIci(cote) {
    const c = this.clip; if (!c) return; const d = P.diviser(this.p, c.id, this.t); if (!d) return message('Place la tête de lecture au milieu du clip.'); const piste = P.pisteDe(this.p, c.id), t = c.debut;
    this.p[piste] = this.p[piste].filter((x) => x !== (cote === 'avant' ? c : d)); if (cote === 'avant') d.animE = c.animE; else { c.animS = d.animS; c.transition = d.transition; } this.change(); if (cote === 'avant' && piste === 'principale') this.aller(t); this.selectionner((cote === 'avant' ? d : c).id);
  },
  /** Fait un montage complet à partir de clips et d'une musique. Le montage ouvert est gardé à part. */
  async montageAuto() {
    const deja = this.p ? [...new Set(this.p.principale.map((c) => c.media))].map((id) => medias.get(id)).filter((m) => m && !m.temporaire && m.nom !== 'Image figée.png') : [];
    const { dialogueAuto } = await import('./montage-auto.js'); dialogueAuto({ deja, lireTout, ouvrir: async (p) => { navigator.storage?.persist?.(); if (this.p) { this.pause(); await enregistrerProjet(); } p.nom = `${p.nom} du ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`; await ouvrirAtelier(p); this.selectionner(null); this.aller(0); frise.toutVoir(); await lecteur.pret(5000); } });
  },
  majOutils: () => majOutils(), lireTout: (f) => lireTout(f),
  oublierVideo(id) { lecteur.oublier(id); },
  get styleComplet() { return !allure.direct || !allure.fixe; }, set styleComplet(v) { if (v) localStorage.setItem(COMPLET, '1'); else localStorage.removeItem(COMPLET); allure = faireAllure(); reveiller(); },
  dimensionsApercu: () => [moteur.l, moteur.h], moteur: null, get lecture() { return lecteur.joue; },
};
// Panneaux qui règlent le clip choisi (tous, sauf ceux qui ajoutent quelque chose)
const SANS_CLIP = new Set(['recherche', 'mesmodeles', 'facecam', 'kills', 'rythme', 'marque', 'voixoff', 'texte', 'soustitres', 'audio', 'autocollants', 'effets', 'filtres', 'format', 'styletiktok', 'cacher']), SEL = { has: (k) => !SANS_CLIP.has(k) };
// Les panneaux arrivent juste après l'accueil : ils ne servent que dans un montage
let outils, ongletsDe, PANNEAUX, panneauxPrets;
const chargerPanneaux = () => (panneauxPrets ??= import('./panneaux.js').then((m) => { ({ outils, ongletsDe, PANNEAUX } = m); }).catch((e) => { panneauxPrets = null; throw e; }));
const COULEUR = new Set(['reglagesclip', 'roues', 'courbes', 'hsl', 'isoler', 'lut']), NEUTRE = JSON.stringify(ETALON_NEUTRE()), NEUTRE2 = JSON.stringify({ ...ETALON_NEUTRE(), accord: null });
let passage = null;
const ORDI = matchMedia('(min-width: 900px) and (min-height: 521px)'), large = () => ORDI.matches; // sur ordinateur, le panneau est une colonne toujours là ; un grand téléphone couché n'en est pas un
window.app = app;

let moteur, lecteur, frise, sale = false, minuterieSauver;
// Sur un téléphone, le style est toujours appliqué en une étape pendant la lecture, sauf si on demande le style complet
const ALLURE = 'braise-allure', COMPLET = 'braise-complet', faireAllure = () => TACTILE && !localStorage.getItem(COMPLET) ? new Allure(DIRECT, true) : new Allure(P.borner(Number(localStorage.getItem(ALLURE) ?? (TACTILE ? 2 : 0)) || 0, 0, DIRECT)); let allure = faireAllure();
/** Apprend le style des clips tant que rien ne joue : une vignette à la fois. Renvoie faux quand tout est su. */
function apprendreStyles() {
  const l = [...app.p.principale, ...app.p.calques].filter((c) => c.genre === 'video' && c.rendu);
  return l.some((c) => { const m = medias.get(c.media); return m && apprendre(moteur, c, m, l.filter((x) => x.media === c.media).map((x) => [x.de, x.a])); });
}
let apprisVu = 0;
/** Prépare ensuite, en arrière-plan, la copie des clips analysés où le style complet est déjà calculé : la lecture la montre dès qu'elle est prête. */
function preparerStyles() {
  const { p } = app, ok = () => app.p === p && allure.direct && !exportEnCours() && !enCours(), pret = () => { if (!app.p) return; app.rendreBientot(); if (app.ouvert === 'renduia') app.panneau('renduia'); };
  if (ok() && !enMain(2500) && !document.querySelector('dialog[open]')) preparerApercus(p, ok, pret, estVoulu, (id) => vouloir(id, false));
}
const styles = () => [...app.p.principale, ...app.p.calques].filter((c) => c.genre === 'video' && veutRelief(c.rendu) && medias.has(c.media));
/** Sur un téléphone, la qualité finale se charge toute seule dès que la main s'arrête : ce qui manque au relief des clips est analysé, puis leur lecture complète est calculée. */
const pannes = new Set(), aCharger = () => styles().filter((c) => { const m = medias.get(c.media); return estVoulu(m.id) && !pannes.has(m.id) && !tropLong(c, m, app.p) && reliefAFaire(m, c.de, c.a); });
function completer() {
  const l = aCharger(); if (l.length && !exportEnCours() && !enMain(1200) && !document.querySelector('dialog[open]')) analyserEnFond(l.map((c) => ({ m: medias.get(c.media), de: c.de, a: c.a }))); return l.length > 0;
}
/** Vrai si une lecture complète attend la fin de l'analyse. Sur l'accueil d'un téléphone aussi : le pourcentage ne recule pas quand on rentre dans le montage. */
const lectureSuivra = () => !app.p ? SOBRE : allure.direct && styles().some((c) => estVoulu(c.media) && !tropLong(c, medias.get(c.media), app.p) && !copiePour(c, medias.get(c.media), app.p));
const lectureSuit = () => !!app.p && allure.direct && !exportEnCours() && aPreparer(app.p, estVoulu);
const POSE = 2500; let mesure = null, panneMesure = -1e9;
/** Le style réaliste se voit tout de suite, d'après un relief estimé ; une image qui reste à l'écran sans qu'on y touche est ensuite mesurée pour de bon, même pendant une analyse. */
function affiner(ici) {
  if (mesure || !moteur.manques || exportEnCours() || ici - panneMesure < 30000) return; if (moteur.manques.length && enMain(POSE)) return 500;
  const { p } = app, x = moteur.manques.shift(), m = x && medias.get(x.media); if (!m) return;
  mesure = mesurerImage(m, x.s, moteur.photographier(x.img, ...tailleMesure(m))).then((z) => { if (app.p !== p) return; garderSeul(m, z); if (!lecteur.joue) app.rendreBientot(); }).catch((e) => { if (e?.message !== 'Arrêté') { panneMesure = performance.now(); console.warn('Relief d’une image', e); } }).finally(() => { mesure = null; if (app.p) reveiller(); });
}

// ---------- Clavier du téléphone ----------
/** Quand on écrit, la page se resserre dans ce que le clavier laisse libre : on voit toujours le texte sur la vidéo. */
if (TACTILE && globalThis.visualViewport) {
  const v = visualViewport; let prevu = 0, haute = 0, large0 = 0;
  const ajuster = () => {
    prevu = 0; if (innerWidth !== large0) { large0 = innerWidth; haute = 0; } haute = Math.max(haute, innerHeight); const z = $('#atelier'), e = document.activeElement, ecrit = !!app.p && v.scale < 1.05 && $('#panneau').contains(e) && e.matches('textarea,input:not([type=range],[type=checkbox],[type=color],[type=file])'), oui = ecrit && haute - v.height > 120, avant = z.classList.contains('clavier');
    if (oui) { z.style.setProperty('--vue', `${Math.round(v.height)}px`); z.style.setProperty('--decale', `${Math.round(v.offsetTop)}px`); } if (oui === avant) return; z.classList.toggle('clavier', oui); if (oui) e.scrollIntoView({ block: 'nearest' }); else if (scrollY) scrollTo(0, 0);
  }, bientot = () => { prevu ||= requestAnimationFrame(ajuster); };
  for (const e of ['resize', 'scroll']) v.addEventListener(e, bientot); for (const e of ['focusin', 'focusout']) addEventListener(e, bientot);
}

// ---------- Aperçu ----------
function majForme() {
  const r = P.rapport(app.p, medias), z = $('#apercu'); z.classList.toggle('cadre-choisi', app.p.format !== 'original'); const g = getComputedStyle(z), l = z.clientWidth - 2 * parseFloat(g.paddingLeft), H = z.clientHeight - 2 * parseFloat(g.paddingTop); if (l <= 0 || H <= 0) return;
  const large = Math.min(l, H * r), haut = large / r, s = $('#scene'); s.style.width = `${large}px`; s.style.height = `${haut}px`;
  const k = Math.min(3, devicePixelRatio || 1), max = TACTILE ? 1600 : 1920, q = Math.min(k, max / Math.max(large, haut)), pair = (v) => Math.max(2, Math.round((v * q) / 2) * 2);
  moteur.taille(pair(large), pair(haut)); app.rendreBientot();
}
let rapideVu = 0;
/** Pendant la lecture, dit quand l'image n'est qu'un aperçu : sans ça, on croit que le style est raté. La pastille du chargement le dit déjà. */
function majRapide(ici = 0) {
  if (ici && ici < rapideVu) return; rapideVu = ici + 400; const { t } = lecteur; $('#rapide').hidden = !(ici && allure.direct && !enChargement() && styles().some((c) => t >= c.debut && t < c.debut + P.dureeClip(c) && !copiePour(c, medias.get(c.media), app.p)));
}
let calme = 0, reste2 = false, prevu = 0, reveil = 0, prochain = 0;
/** Relance la boucle de l'aperçu. À l'arrêt, elle dort : un écran où rien ne bouge ne doit rien coûter à la batterie. */
function reveiller() { if (!prevu) { clearTimeout(reveil); prevu = requestAnimationFrame(boucle); } }
function boucle(image) {
  prevu = 0; if (!app.p) return; const attend = tour(image); if (attend === 0) reveiller(); else if (attend && !prevu) { clearTimeout(reveil); reveil = setTimeout(reveiller, attend); }
}
/** Un tour de boucle. Renvoie dans combien de millisecondes refaire un tour (0 : à la prochaine image de l'écran), ou rien si tout est fini. */
function tour(image) {
  const ici = performance.now();
  if (lecteur.joue) {
    const encore = lecteur.avancer(); if (passage && lecteur.t >= passage.fin) { const { retour } = passage; passage = null; app.pause(); app.aller(retour); return 0; }
    // On ne redessine que si l'image a changé, et jamais plus de 60 fois par seconde sur un téléphone à écran rapide, sauf si la vidéo en montre davantage
    const pas = 1000 / Math.max(60, lecteur.cadence), fait = moteur.pret() && !(TACTILE && !sale && image < prochain - 2 && image > prochain - 100); if (fait) { prochain = Math.max(prochain, image - pas) + pas; moteur.finesse = Math.min(allure.finesse, 0.99); moteur.direct = allure.direct; moteur.vives = !allure.simple; if (lecteur.dessiner(!sale)) moteur.poserJalon(); sale = false; }
    if (lecteur.attente !== null) allure.debut(ici); else if (allure.tic(ici, fait, moteur.lourd, lecteur.cadence)) localStorage.setItem(ALLURE, allure.n);
    if (lecteur.joue) lecteur.entretenir(); frise.placer(); majTransport(); app.suivreCoupe(); if (!encore) sale = true; majCadre(); majRapide(ici); return 0;
  }
  if (!$('#rapide').hidden) majRapide();
  if (sale) {
    if (!moteur.pret()) return 0; // pendant un glissement, on dessine au rythme de la puce ; les détails reviennent dès que la main s'arrête
    const vite = main.bas && enMain(160); moteur.finesse = vite ? 0.7 : 1; moteur.direct = !!vite && allure.direct; if (SOBRE) moteur.manques = []; sale = false; calme = ici; lecteur.dessiner(); moteur.poserJalon(); lecteur.entretenir(); majCadre(); reste2 = vite && moteur.lourd; return reste2 ? 0 : 360;
  }
  if (reste2) { if (!(main.bas && enMain(160))) { reste2 = false; sale = true; } return 0; }
  if (calme) { const reste = 350 - (ici - calme); if (reste > 0) return reste + 5; calme = 0; lecteur.preparer(); return allure.direct || SOBRE ? 0 : undefined; } // le son de la suite est prêt avant l'appui sur Lire
  if (!(allure.direct || SOBRE) || document.hidden) return; if (enMain(400)) return 200;
  let attend; if (SOBRE) { if (lecteur.affineEncore()) return 250; for (const c of styles()) { const m = medias.get(c.media); if (!matieres) chargerMatieres().catch(() => {}); if (!m.cadres && m.apercusFaits) chercherAffichage(m).then((x) => { if (x) { app.rendreBientot(); reveiller(); } }); } attend = affiner(ici); if (!allure.direct) return attend; } // d'abord la vraie image, puis son relief : jamais les deux à la fois
  if (ici < apprisVu) return apprisVu - ici + 5; if (!moteur.pret()) return 0;
  if (apprendreStyles()) { moteur.poserJalon(); return 0; } if (SOBRE && (enCours() || !completer() && !aPreparer(app.p, estVoulu))) return attend; // plus rien à faire : la boucle dort jusqu'au prochain geste
  preparerStyles(); apprisVu = ici + 1000; return 1000;
}
/** Safari peut retirer la puce graphique à une page restée en arrière-plan : on refait le moteur, sur une toile neuve s'il le faut. */
function surveillerMoteur(toile) {
  const refaire = () => { moteur = app.moteur = new Moteur($('#ecran')); moteur.vite = true; if (TACTILE) moteur.coteFlux = 288; lecteur.changerMoteur(moteur); if (app.p) majForme(); };
  toile.addEventListener('webglcontextrestored', refaire);
  toile.addEventListener('webglcontextlost', (e) => { e.preventDefault(); setTimeout(() => { if (toile !== $('#ecran') || !moteur.gl.isContextLost()) return; const n = h('canvas', { id: 'ecran' }); toile.replaceWith(n); surveillerMoteur(n); refaire(); }, 1200); });
}
let temps0, joue0, part0;
function majTransport() {
  const d = Math.floor(app.t * 10 + 1e-6), s = `${P.duree(d / 10)},${d % 10}`, fin = P.duree(P.dureeProjet(app.p)); if (s + fin !== temps0) { temps0 = s + fin; $('#temps b').replaceChildren(...[...s].map((c) => (/\d/.test(c) ? h('i', {}, c) : c))); // chiffres de même largeur : le temps ne tremble pas
    $('#temps span').textContent = fin; }
  const g = $('#glisse'), part = Math.round((app.t / (P.dureeProjet(app.p) || 1)) * 2000) / 2000; if (part !== part0) { part0 = part; g.value = part; g.style.setProperty('--d', `${part * 100}%`); } // moins d'un point d'écran : rien à redessiner
  if (lecteur.joue !== joue0) { joue0 = lecteur.joue; const b = $('#jouer'); b.replaceChildren(icone(joue0 ? 'pause' : 'jouer')); b.setAttribute('aria-label', joue0 ? 'Pause' : 'Lire'); }
  const c = app.clip, k = $('#cle'); k.hidden = !c || c.genre === 'son' || c.genre === 'effet';
  if (!k.hidden) k.classList.toggle('actif', c.cles.some((q) => Math.abs(q.t - app.local) < P.TOLERANCE_CLE));
  $('#annuler').disabled = app.rang <= 0; $('#refaire').disabled = app.rang >= app.histoire.length - 1;
}
let suivi;
/** Certains réglages dépendent de l'instant : leur panneau suit la tête de lecture. */
const depend = () => app.ouvert === 'volume' || (app.ouvert === 'position' && app.clip?.cles.length);
function suivrePanneau() { if (depend()) { clearTimeout(suivi); suivi = setTimeout(() => depend() && !lecteur.joue && !document.querySelector('#panneau input:active') && app.panneau(app.ouvert), 120); } }

// ---------- Sélection dans l'image ----------
function tailleDe(c) {
  if (c.genre === 'texte' || c.genre === 'autocollant') { const x = moteur.textes.get(c.id); return x && (x.utile ?? [x.l, x.h]); }
  const m = medias.get(c.media); return m?.largeur && [m.largeur, m.hauteur];
}
function boiteDe(c) { const t = tailleDe(c); return t && moteur.boite(c, app.t - c.debut, ...t); }
function majCadre() {
  const c = app.clip, z = $('#cadre'), vu = c && c.genre !== 'son' && c.genre !== 'effet' && app.t >= c.debut && app.t <= P.finClip(c) && !lecteur.joue, b = vu && boiteDe(c);
  z.hidden = !b; if (!b) return;
  const k = $('#scene').clientWidth / moteur.l; z.style.cssText = `width:${b.l * k}px;height:${b.h * k}px;transform:translate(${b.cx * k}px,${b.cy * k}px) translate(-50%,-50%) rotate(${b.rot}rad)`;
}
function gestesApercu() {
  const z = $('#apercu'), doigts = new Map(); let g = null;
  const point = (e) => { const r = $('#scene').getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const sous = (e) => {
    const [x, y] = point(e), l = [...app.p.calques].reverse().filter((c) => c.genre !== 'effet').sort((a, b) => (b.genre === 'texte') - (a.genre === 'texte')); const m = P.principaleA(app.p, app.t)?.a; if (m) l.push(m);
    return l.find((c) => { if (app.t < c.debut || app.t >= P.finClip(c)) return false; const b = boiteDe(c); if (!b) return false; const dx = x * moteur.l - b.cx, dy = y * moteur.h - b.cy, co = Math.cos(b.rot), si = Math.sin(b.rot); return Math.abs(co * dx + si * dy) < b.l / 2 && Math.abs(-si * dx + co * dy) < b.h / 2; });
  };
  const depart = () => { const c = app.clip; g = c && { c, e: P.etatA(c, app.local), pts: [...doigts.values()], bouge: g?.bouge ?? false }; };
  z.addEventListener('pointerdown', (e) => {
    if (moteur.entier) return; app.pause(); z.setPointerCapture(e.pointerId); doigts.set(e.pointerId, [e.clientX, e.clientY]);
    const coin = e.target.dataset?.coin !== undefined;
    if (doigts.size === 1 && !coin) { const c = sous(e), sel = app.clip; const dansSel = sel && c && (c === sel); if (!dansSel) { z.aSel = c?.id ?? null; if (c && c.genre !== 'video' && c.genre !== 'image' || !sel) { app.selectionner(c?.id ?? null); z.aSel = undefined; } } else z.aSel = undefined; }
    depart(); if (g && coin) { const r = $('#scene').getBoundingClientRect(), b = boiteDe(g.c); g.coin = [r.left + (b.cx / moteur.l) * r.width, r.top + (b.cy / moteur.h) * r.height]; }
    if (g && ['son', 'effet'].includes(g.c.genre)) g = null;
  });
  z.addEventListener('pointermove', (e) => {
    if (!doigts.has(e.pointerId)) return; doigts.set(e.pointerId, [e.clientX, e.clientY]); if (!g) return;
    const pts = [...doigts.values()], r = $('#scene').getBoundingClientRect(), v = {}, ang = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const net = (a) => { const k = Math.round(a / 90) * 90; return Math.abs(a - k) < 4 ? k : a; };
    if (!g.bouge && dist(pts[0], g.pts[0]) < 5 && pts.length < 2) return; g.bouge = true;
    if (g.coin) { v.echelle = P.borner(g.e.echelle * dist(g.coin, pts[0]) / dist(g.coin, g.pts[0]), 0.03, 20); v.rot = net(g.e.rot + ang(g.coin, pts[0]) - ang(g.coin, g.pts[0])); }
    else {
      const mi = (l) => [l.reduce((s, q) => s + q[0], 0) / l.length, l.reduce((s, q) => s + q[1], 0) / l.length], a = mi(g.pts), b = mi(pts);
      v.x = g.e.x + (b[0] - a[0]) / r.width; v.y = g.e.y + (b[1] - a[1]) / r.height;
      if (Math.abs(v.x) < 0.012) v.x = 0; if (Math.abs(v.y) < 0.008) v.y = 0; $('#axe-v').hidden = v.x !== 0; $('#axe-h').hidden = v.y !== 0;
      const Z = Math.abs(g.e.rot % 180) < 1 && moteur.places(g.c)?.jeu;
      if (Z) { const q = boiteDe(g.c), L = Math.max(0, (q.l - Z.l) / 2 / moteur.l), T = Math.max(0, (q.h - Z.h) / 2 / moteur.h), d = g.c.camera.decal; v.x = P.borner(v.x, -L - d, L - d); v.y = P.borner(v.y, -T, T); } // facecam : le jeu reste dans sa place
      else if (moteur.plein?.has(g.c.id) && Math.abs(g.e.rot % 180) < 1) { const q = boiteDe(g.c), m = [(q.l / moteur.l - 1) / 2, (q.h / moteur.h - 1) / 2]; if (m[0] >= 0) v.x = P.borner(v.x, -m[0], m[0]); if (m[1] >= 0) v.y = P.borner(v.y, -m[1], m[1]); } // cadre rempli : pas de bord vide
      if (pts.length > 1 && g.pts.length > 1) { v.echelle = P.borner(g.e.echelle * dist(pts[0], pts[1]) / dist(g.pts[0], g.pts[1]), 0.03, 20); v.rot = net(g.e.rot + ang(pts[0], pts[1]) - ang(g.pts[0], g.pts[1])); }
    }
    P.regler(g.c, v, app.local); app.rendreBientot();
  });
  const fin = (e) => {
    if (!doigts.delete(e.pointerId)) return; $('#axe-v').hidden = $('#axe-h').hidden = true; const b = g?.bouge;
    if (doigts.size) { depart(); return; }
    g = null; if (b) { app.change(); if (app.ouvert === 'position') app.panneau('position'); } else if (z.aSel !== undefined && e.type === 'pointerup') app.selectionner(z.aSel); z.aSel = undefined;
  };
  z.addEventListener('pointerup', fin); z.addEventListener('pointercancel', fin);
  z.addEventListener('dblclick', () => { if (app.clip?.genre === 'texte') app.panneau('ecrire'); });
  z.addEventListener('wheel', (e) => { const c = app.clip; if (!c || c.genre === 'son' || c.genre === 'effet') return; e.preventDefault(); P.regler(c, { echelle: P.borner(P.etatA(c, app.local).echelle * Math.exp(-e.deltaY * 0.0012), 0.03, 20) }, app.local); app.rendreBientot(); clearTimeout(z.roue); z.roue = setTimeout(() => app.change(), 300); }, { passive: false });
}

// ---------- Outils ----------
let cleOutils;
const OUTILS = []; let signeOutils = '';
/** Barre d'outils : refaite seulement quand elle change, pour garder le doigt et le défilement en place. */
function majOutils() {
  const l = outils(app), n = $('#outils'), cle = app.mode ?? `${app.clip?.genre ?? ''}`; const neuf = cle !== cleOutils, x = neuf ? 0 : n.scrollLeft, signe = JSON.stringify([cle, app.ouvert, l.map((o) => [o.id, o.nom, o.ic, o.non])]); cleOutils = cle; OUTILS.length = 0; OUTILS.push(...l); if (signe === signeOutils) return; signeOutils = signe;
  n.replaceChildren(...l.map((o) => h(`button.outil${o.id === app.ouvert ? '.actif' : ''}${o.fort ? '.fort' : ''}`, { type: 'button', disabled: o.non ?? false, title: o.titre, onclick: () => { const q = OUTILS.find((y) => y.id === o.id) ?? o; if (q.fait) q.fait(); else if (q.id === app.ouvert) app.fermerPanneau(); else app.panneau(q.id); } }, icone(o.ic), h('span', {}, o.nom))));
  n.scrollLeft = x; if (neuf) for (const [i, e] of [...n.children].slice(0, 9).entries()) lancer(e, [{ transform: 'translateX(34px)', opacity: 0 }, { opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], undefined, { delay: i * 20, fill: 'backwards' });
}
/** Ce que montre la colonne de gauche sur ordinateur quand aucun outil n'est ouvert. */
function accueilPanneau() {
  const z = $('#panneau'), utiles = [...medias.values()].filter((m) => app.p.medias?.includes(m.id) && ['video', 'image', 'son'].includes(m.genre)); z.dataset.id = '';
  z.replaceChildren(h('div.tete-panneau', {}, h('h2', {}, 'Tes fichiers')), h('p.aide', {}, utiles.length ? 'Clique sur un fichier pour l’ajouter à l’endroit de la tête de lecture.' : 'Dépose tes vidéos ici, ou choisis-les.'),
    bouton('Importer', () => app.importer('principale'), { ic: 'plus', classe: 'plein' }),
    h('div.fichiers', {}, utiles.map((m) => { const c = h('canvas', { width: 160, height: 100 }), v = m.vignettes?.liste[0] ?? m.image; if (v) { const k = Math.max(160 / v.width, 100 / v.height); c.getContext('2d').drawImage(v, 80 - (v.width * k) / 2, 50 - (v.height * k) / 2, v.width * k, v.height * k); }
      return h('button', { type: 'button', title: m.nom, onclick: () => app.ajouter([m], m.genre === 'son' ? 'son' : 'principale') }, v ? c : h('span.sans-image', {}, icone('musique')), h('span', {}, m.nom)); })));
}

// ---------- Projets ----------
async function lireTout(fichiers, e = null) {
  if (!fichiers.length) return [];
  const pr = e ? { avance: (v, nom) => e.avance(v * 0.01, `Ouverture de ${nom}`), fermer() {} } : progression(fichiers.length > 1 ? 'Ouverture de tes fichiers' : 'Ouverture de ton fichier', { annulable: false }), l = [], rates = [];
  for (const [i, f] of fichiers.entries()) { pr.avance(i / fichiers.length, f.name); try { l.push(await lireFichier(f)); } catch (e) { rates.push(e.message); } }
  const pasGarde = l.find((m) => m.nonEnregistre), muet = l.find((m) => m.sonPerdu), avis = rates.length ? rates.join(' ')
    : pasGarde ? `${l.some((m) => m.nonEnregistre === 'place') ? 'Plus assez de place pour garder ce fichier' : 'Ton navigateur ne garde pas ce fichier (navigation privée ?)'} : exporte ta vidéo avant de fermer la page.`
      : muet && `Le son de « ${muet.nom} » n’est pas lisible par ton navigateur. Mets ton appareil à jour, ou ajoute le son avec l’outil Son.`;
  pr.fermer(); if (avis) { if (e) l.avis = avis; else message(avis, { erreur: true }); }
  return l;
}
function sauver() {
  clearTimeout(minuterieSauver); const depuis = performance.now();
  // On attend que la main et la lecture s'arrêtent, 4 s au plus : enregistrer ne doit jamais faire sauter une image
  const essai = () => { if ((lecteur.joue || main.bas || enMain(400)) && performance.now() - depuis < 4000) minuterieSauver = setTimeout(essai, 300); else enregistrerProjet(true); }; minuterieSauver = setTimeout(essai, 500);
}
let vuDuProjet = null;
/** leger : l'image de l'accueil n'est refaite que si elle date, car relire l'écran arrête la puce graphique un instant. */
async function enregistrerProjet(leger = false) {
  clearTimeout(minuterieSauver); const p = app.p; if (!p) return;
  p.modifie = Date.now(); p.medias = [...new Set([...(p.medias ?? []), ...P.tousLesClips(p).map((c) => c.media).filter(Boolean)])];
  if (!app.ouvert) accueilPanneau();
  try {
    if (!leger || vuDuProjet?.id !== p.id || (!lecteur.joue && performance.now() - vuDuProjet.a > 20000)) vuDuProjet = { id: p.id, a: performance.now(), url: app.capture(240).toDataURL('image/jpeg', 0.7) };
    await ecrireProjet({ ...p, apercu: vuDuProjet.url, duree: P.dureeProjet(p), fiches: await fichesDe(p.medias) }); compte?.change();
  } catch (e) { console.warn('Enregistrement', e); }
}
async function ouvrirAtelier(p) {
  try { await chargerPanneaux(); } catch (e) { message('La connexion a coupé pendant le chargement. Réessaie.', { erreur: true }); throw e; }
  $('#accueil').hidden = true; $('#atelier').hidden = false;
  if (!moteur) { moteur = app.moteur = new Moteur($('#ecran')); moteur.vite = true; if (TACTILE) moteur.coteFlux = 288; surveillerMoteur($('#ecran')); lecteur = new Lecteur(moteur, () => app.rendreBientot(), (m) => message(`« ${m.nom} » ne s’ouvre plus. Ferme puis rouvre le montage.`, { erreur: true })); lecteur.copies = () => allure.direct; lecteur.auManque = () => { if (!mesure && !enCours()) fermerRelief(); }; lecteur.auDepart = reveiller; frise = new Frise(app); gestesApercu(); new ResizeObserver(() => app.p && majForme()).observe($('#apercu')); }
  lecteur.toutOublier(); const change = rajeunir(p); Object.assign(app, { p, sel: null, ouvert: null, mode: null, histoire: [], rang: -1 }); lecteur.p = p; lecteur.t = 0; $('#nom').value = p.nom;
  app.fermerPanneau(); app.change(); frise.toutVoir(); if (frise.zoom > 120) frise.zoomer(120);
  if (p.format !== 'original' && await cadrer(p) && app.p === p) app.change();
  // Un clip mesuré par une ancienne version : ce qui lui manque est ajouté en arrière-plan. Sur un téléphone, tout ce qui manque l'est, dès que la main s'arrête
  pannes.clear(); if (!SOBRE) analyserEnFond([...p.principale, ...p.calques].filter((c) => { const m = medias.get(c.media); return m && veutRelief(c.rendu) && !reliefManquant(m, c.de, c.a).length && reliefAFaire(m, c.de, c.a); }).map((c) => ({ m: medias.get(c.media), de: c.de, a: c.a })));
  if (change) message('Le Style DLSS 5 de ce montage est passé à la dernière version.', { duree: 6000 });
  if (TACTILE) sonPret ??= setTimeout(() => navigator.serviceWorker?.controller && fetch('vendor/aac.js').catch(() => {}), 15000);
}
let sonPret; // sur téléphone, l'encodeur de son est gardé sur l'appareil pour pouvoir exporter sans réseau
/** Met à jour un montage fait avec une ancienne version. Renvoie vrai si son rendu a changé. */
function rajeunir(p) {
  let change = false; for (const c of [...p.principale, ...p.calques]) change = rajeunirRendu(c.rendu) || change;
  if (p.format !== 'original' && !p.fond.choisi && p.fond.type === 'couleur') p.fond.type = 'remplir'; return change;
}
let compte = null, listeVue = ''; // compte Google : chargé après le démarrage, et seulement si la connexion est proposée
async function accueil() {
  if (app.p) { app.pause(); if (P.dureeProjet(app.p)) await enregistrerProjet(); else await supprimerProjet(app.p.id); lecteur.toutOublier(); app.p = null; }
  clearTimeout(minuterieSauver); $('#atelier').hidden = true; $('#accueil').hidden = false; listeVue = ''; await lister(); compte?.synchroniser();
}
async function lister() {
  let l = []; try { l = (await lireProjets()).sort((a, b) => b.modifie - a.modifie); } catch { message('Ton navigateur bloque l’enregistrement (navigation privée ?) : tes montages ne seront pas gardés.', { erreur: true }); }
  const ailleurs = compte?.cartes(l) ?? [], vue = JSON.stringify([l.map((p) => [p.id, p.nom, p.modifie]), ailleurs.map((x) => x.textContent)]); if (vue === listeVue) return; listeVue = vue;
  $('#projets').hidden = !l.length && !ailleurs.length; $('#accueil').classList.toggle('connu', l.length + ailleurs.length > 0);
  $('#liste').replaceChildren(...l.map((p) => h('li', {}, h('button.projet', { type: 'button', onclick: () => reprendre(p) }, p.apercu ? h('img', { src: p.apercu, alt: '' }) : '', h('strong', {}, p.nom), h('span', {}, `${P.duree(p.duree ?? 0)}, ${new Date(p.modifie).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`)),
    h('button.rond', { type: 'button', 'aria-label': `Supprimer ${p.nom}`, onclick: async () => { if (estExporte(p.id)) return message('Sa vidéo est en train d’être créée. Attends qu’elle soit prête pour supprimer ce montage.'); if (await demander(`Supprimer « ${p.nom} » ?`, `Le montage et ses fichiers importés seront effacés de cette appli. Tes vidéos d’origine ne bougent pas.${compte?.dansLeDrive(p.id) ? ' La copie dans ton Google Drive reste.' : ''}`, 'Supprimer')) { await supprimerProjet(p.id); accueil(); } } }, icone('supprimer')))), ...ailleurs); suivreCases($('#liste'));
}
function demander(titre, texte, oui) {
  return new Promise((ok) => { const d = h('dialog.fenetre.petite', { onclose: () => { ok(d.returnValue === 'oui'); d.remove(); } }, h('h2', {}, titre), h('p', {}, texte), h('div.actions', {}, bouton('Garder', () => d.close(''), { classe: 'discret' }), bouton(oui, () => d.close('oui'), { classe: 'principal' }))); document.body.append(d); naitre(d); });
}
async function reprendre(p) {
  const servis = new Set(P.tousLesClips(p).map((c) => c.media).filter(Boolean)), perdus = await manquants([...servis]); let retrouves = [], sans = false;
  if (perdus.length) {
    const { retrouver } = await import('./absents.js'), r = await retrouver(p.nom, perdus.map((id) => p.fiches?.find((f) => f.id === id) ?? { id }), compte?.drive() ?? null); if (!r.ouvrir) { listeVue = ''; return lister(); } retrouves = r.trouves; sans = r.sans;
    if (sans) p = { ...p, id: P.nouvelId(), nom: `${p.nom} (sans les fichiers perdus)`.slice(0, 60) }; // l'original reste entier dans la liste
  }
  const e = ecran(`Ouverture de « ${p.nom} »`); e.avance(0.01, 'Lecture de tes fichiers');
  try {
  const { apercu, duree, fiches, ...propre } = p, manque = new Set(await chargerMedias([...new Set([...(p.medias ?? []), ...servis])]));
  propre.medias = [...new Set([...(p.medias ?? []), ...servis])].filter((id) => !manque.has(id)); if (sans) for (const k of ['principale', 'calques', 'sons']) propre[k] = propre[k].filter((c) => !manque.has(c.media));
  await preparerMedias(mediasDe(propre), e); await ouvrirAtelier(propre); e.avance(0.97, 'Première image'); await Promise.all([lecteur.pret(5000), chargerPolicesDe(propre)]); e.avance(1);
  } finally { e.fermer(); }
  if (retrouves.length) refaireMesures(app.p, new Set(retrouves));
}
/** Fichiers remis à leur place sur un nouvel appareil : l'analyse du style et la stabilisation sont refaites en arrière-plan. */
async function refaireMesures(p, ids) {
  const l = [...p.principale, ...p.calques].filter((c) => ids.has(c.media)); if (!SOBRE) analyserEnFond(l.filter((c) => veutRelief(c.rendu) && reliefAFaire(medias.get(c.media), c.de, c.a)).map((c) => ({ m: medias.get(c.media), de: c.de, a: c.a })));
  const bougent = new Set(l.filter((c) => c.stab > 0).map((c) => medias.get(c.media)).filter((m) => !m.stab)); if (!bougent.size) return; const { mesurerCamera } = await import('./analyse.js'); for (const m of bougent) await mesurerCamera(m).then(() => { if (app.p === p) app.change({ histoire: false }); }).catch((x) => console.warn('Stabilisation', x));
}
/** Nouveau montage : tout est lu et préparé avant d'entrer dans l'atelier. */
async function commencer(fichiers) {
  if (!fichiers.length) return; navigator.storage?.persist?.(); const e = ecran('Préparation de ton montage'); let l;
  try {
    l = await lireTout(fichiers, e); if (!l.length) return; await preparerMedias(l, e);
    await ouvrirAtelier(P.nouveauProjet(`Montage du ${new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`)); app.ajouter(l, 'principale'); app.selectionner(null); app.aller(0); frise.toutVoir();
    e.avance(0.97, 'Première image'); await lecteur.pret(5000); e.avance(1);
  } finally { e.fermer(); if (l?.avis) message(l.avis, { erreur: true }); } // après l'écran de préparation, qui le cacherait
}

// ---------- Export ----------
const CHOIX = 'braise-export';
/** Réglages plus légers à proposer quand un export échoue. */
const secours = ({ petit, ips }) => [ips > 60 && [petit, 60, `${petit === 2160 ? '4K' : `${petit}p`} 60`], petit > 1080 && [1080, ips, `1080p ${ips}`], petit <= 1080 && ips > 30 && ips <= 60 && [petit, 30, `${petit}p 30`]].filter(Boolean);
/** Nom du fichier et réglages donnés à l'export. */
const commande = (p, o) => { const [l, h] = P.dimensions(P.rapport(p, medias), o.petit); return { nom: `${(p.nom || 'video').replace(/[\\/:*?"<>|]+/g, ' ').trim()} ${o.petit === 2160 ? '4K' : `${o.petit}p`} ${o.ips}ips.mp4`, options: { l, h, ips: o.ips, qualite: o.qualite, codec: o.codec, fluide: o.fluide, prudent: p.finition > 0, nettete: o.rendu ? o.nettete / 3 : o.nettete, rendu: o.rendu ? RENDU_NEUTRE() : null } }; };
function dialogueExport(p, { direct = false, choisi = null } = {}) {
  const o = { petit: 2160, ips: 120, qualite: 1, codec: 'auto', fluide: true, nettete: 0.35, rendu: false, ...(direct ? {} : JSON.parse(localStorage.getItem(CHOIX) ?? '{}')), ...choisi };
  const total = P.dureeProjet(p), r = P.rapport(p, medias), source = P.tousLesClips(p).map((c) => medias.get(c.media)).filter((m) => m?.genre === 'video'), ipsSource = Math.max(0, ...source.map((m) => m.ips));
  const resume = h('p.resume', { 'aria-live': 'polite' });
  const maj = () => {
    const [l, H] = P.dimensions(r, o.petit), d = P.debit(l, H, o.ips, o.qualite, o.codec === 'auto' ? (l * H * o.ips > 3840 * 2160 * 61 ? 'hevc' : 'avc') : o.codec, o.rendu || [...p.principale, ...p.calques].some((c) => medias.has(c.media) && veutRelief(c.rendu)));
    resume.replaceChildren(h('strong', {}, `${l} × ${H}`), h('span', {}, `${o.ips} images par seconde, environ ${poids(((d + 256000) * total) / 8)}`));
    if (!direct) localStorage.setItem(CHOIX, JSON.stringify(o));
  };
  const regle = (k) => (v) => { o[k] = v; maj(); };
  const m0 = source[0];
  const corps = h('div', {},
    direct && m0 && h('p', {}, `Ta vidéo : ${m0.largeur} × ${m0.hauteur}, ${Math.round(m0.ips)} images par seconde, ${P.duree(total)}.`),
    h('h3', {}, 'Définition'), choix([[2160, '4K'], [1440, '2K'], [1080, '1080p'], [720, '720p']], o.petit, regle('petit')),
    h('h3', {}, 'Images par seconde'), choix([[120, '120'], [60, '60'], [50, '50'], [30, '30'], [25, '25'], [24, '24']], o.ips, regle('ips')),
    interrupteur('Mouvement fluide', o.fluide, regle('fluide'), ipsSource ? `Crée les images manquantes entre celles de ta vidéo (${Math.round(ipsSource)} i/s au départ).` : 'Crée les images manquantes entre celles de ta vidéo.'),
    interrupteur('Netteté renforcée', o.nettete > 0, (v) => { o.nettete = v ? 0.35 : 0; maj(); }, 'Utile quand la vidéo est agrandie en 4K.'),
    [...p.principale, ...p.calques].some((c) => medias.has(c.media) && !c.rendu) && interrupteur('Style DLSS 5', o.rendu, regle('rendu'), 'Rend toute la vidéo ultra réaliste, dans l’esprit du DLSS 5. L’export est bien plus long.'),
    h('h3', {}, 'Qualité'), choix([[0.6, 'Légère'], [1, 'Haute'], [1.7, 'Maximale']], o.qualite, regle('qualite')),
    h('details', {}, h('summary', {}, 'Format vidéo'), choix([['auto', 'Automatique'], ['avc', 'H.264'], ['hevc', 'HEVC'], ['av1', 'AV1']], o.codec, regle('codec')), h('p.aide', {}, 'Laisse sur automatique, sauf si un site refuse ta vidéo : essaie alors H.264.')));
  const copie = structuredClone(p); // le montage peut changer pendant que la vidéo se crée
  const lancer = () => {
    const rect = d.querySelector('.principal').getBoundingClientRect(); d.close();
    creerVideo({ p: copie, rect, ...commande(p, o),
      secours: secours(o).map(([petit, ips, texte]) => [`Réessayer en ${texte}`, () => { Object.assign(o, { petit, ips }); lancer(); }]), regler: () => dialogueExport(copie, { direct }) });
  };
  const plus = !direct && h('details', {}, h('summary', {}, 'Autres exports'), h('div.actions', {},
    bouton('Image affichée (PNG)', () => { const e = $('#ecran'), avant = [moteur.l, moteur.h], [l, H] = P.dimensions(r, 1080); moteur.taille(l, H); lecteur.dessiner(); e.toBlob((b) => enregistrerFichier(b, `${p.nom}.png`)); moteur.taille(...avant); app.rendreBientot(); }, { ic: 'image' }),
    bouton('Son seul (WAV)', async () => { enregistrerFichier(new Blob([wav(await melanger(p, 0, total))], { type: 'audio/wav' }), `${p.nom}.wav`); }, { ic: 'musique' }),
    bouton('Sous-titres (SRT)', () => { const t = p.calques.filter((c) => c.genre === 'texte'); if (!t.length) return message('Ce montage n’a pas de texte.'); enregistrerFichier(new Blob([P.versSrt(t)], { type: 'text/plain' }), `${p.nom}.srt`); }, { ic: 'soustitres' })));
  const d = h('dialog.fenetre', { onclose: () => d.remove() }, h('h2', {}, direct ? 'Passer en 4K 120' : 'Exporter ta vidéo'), resume, corps, plus, h('div.actions', {}, bouton('Annuler', () => d.close(), { classe: 'discret' }), bouton(direct ? 'Convertir' : 'Exporter', lancer, { classe: 'principal' })));
  document.body.append(d); maj(); naitre(d);
}
async function conversionDirecte(fichier) {
  fichier ??= (await choisirFichiers('video/*,.mov,.mp4,.mkv,.webm'))[0]; if (!fichier) return;
  const pr = progression('Ouverture de ta vidéo', { annulable: false }); pr.avance(null);
  try { const m = await lireFichier(fichier, { temporaire: true }); pr.fermer(); if (m.genre !== 'video') throw new Error('Choisis une vidéo.'); const p = P.nouveauProjet(m.nom.replace(/\.\w+$/, '')); p.principale.push(P.nouveauClip('video', { media: m.id, a: m.duree })); P.enchainer(p); dialogueExport(p, { direct: true }); }
  catch (e) { pr.fermer(); message(e.message, { erreur: true }); }
}

/** Une longue partie devient plusieurs petits montages. Un message si la connexion coupe pendant le chargement. */
async function meilleursMoments(fichier = null) {
  let M; try { [M] = await Promise.all([import('./meilleurs-moments.js'), chargerPanneaux()]); } catch (e) { console.warn(e); return message('La connexion a coupé pendant le chargement. Réessaie.', { erreur: true }); }
  const retour = () => { if (!app.p) { listeVue = ''; lister(); } };
  M.dialogueMoments({ ouvrir: async (p) => { const x = (await lireProjets()).find((y) => y.id === p.id); if (x) reprendre(x); }, fini: retour, exporter: (l, q) => { for (const p of l) creerVideo({ p: structuredClone(p), ...commande(p, { qualite: 1, codec: 'auto', fluide: true, nettete: 0.35, rendu: false, ...q }), ouverte: false }); message(l.length > 1 ? `La création de tes ${l.length} vidéos commence, l’une après l’autre. Garde Braise ouverte.` : 'La création de ta vidéo commence. Garde Braise ouverte.', { duree: 6000 }); } }, fichier);
}

// ---------- Démarrage ----------
const images = plaque($('#plaque'), $('#plaque-images')), LEGENDES = { 30: 'Au ralenti, une vidéo ordinaire saccade.', 60: 'Deux fois plus d’images : c’est déjà plus doux.', 120: $('#legende').textContent };
$('#cadence').replaceWith(choix([[30, '30'], [60, '60'], [120, '120']], 120, (v) => { images.cadence(v); $('#legende').textContent = LEGENDES[v]; }));
for (const [id, ic] of [['quitter', 'retour'], ['annuler', 'annuler'], ['refaire', 'refaire'], ['debut', 'debut'], ['cle', 'cle'], ['moins', 'zoommoins'], ['plus', 'zoomplus'], ['tout', 'cadre'], ['jouer', 'jouer'], ['plein', 'plein']]) $(`#${id}`).replaceChildren(icone(ic));
$('#exporter').append(icone('telecharger'), h('span', {}, 'Exporter'));
$('#outils').addEventListener('wheel', (e) => { if (e.deltaY) { e.currentTarget.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
const lire = () => { if (lecteur.joue) app.pause(); else { lecteur.jouer(); majTransport(); } };
$('#jouer').onclick = lire; for (const e of ['police', 'reseau']) addEventListener(e, () => app.rendreBientot()); // un texte se redessine quand sa police arrive
$('#glisse').oninput = (e) => { app.pause(); app.aller(e.target.value * P.dureeProjet(app.p)); };
$('#debut').onclick = () => { app.pause(); app.aller(0); };
$('#annuler').onclick = () => app.voyager(-1); $('#refaire').onclick = () => app.voyager(1); $('#quitter').onclick = () => accueil().then(nouveaute);
$('#plus').onclick = () => frise.zoomer(frise.zoom * 1.5); $('#moins').onclick = () => frise.zoomer(frise.zoom / 1.5); $('#tout').onclick = () => frise.toutVoir();
/** Montre le montage en grand. Le vrai plein écran n'existe pas sur iPhone : l'atelier se réduit alors à l'image. */
const pleinEcran = (v = !$('#atelier').classList.contains('plein')) => {
  $('#atelier').classList.toggle('plein', v); const b = $('#plein'); b.setAttribute('aria-pressed', String(v)); b.setAttribute('aria-label', v ? 'Quitter le plein écran' : 'Plein écran'); b.replaceChildren(icone(v ? 'pasplein' : 'plein'));
  if (TACTILE && v) document.documentElement.requestFullscreen?.().catch(() => {}); else if (!v && document.fullscreenElement) document.exitFullscreen(); if (app.p) { majForme(); frise.placer(); }
};
$('#plein').onclick = () => pleinEcran(); document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && $('#atelier').classList.contains('plein')) pleinEcran(false); });
$('#cle').onclick = () => { P.basculerCle(app.clip, app.local); app.change(); if (app.ouvert === 'position') app.panneau('position'); };
$('#nom').onchange = (e) => { app.p.nom = e.target.value.trim() || 'Mon montage'; e.target.value = app.p.nom; sauver(); };
app.exporter = (choisi = null) => { app.pause(); if (!P.dureeProjet(app.p)) return message('Ajoute d’abord une vidéo ou une photo.'); dialogueExport(app.p, { choisi }); };
$('#exporter').onclick = () => app.exporter();
$('#nouveau').onclick = async () => commencer(await choisirFichiers(MEDIA, true));
$('#convertir').onclick = () => conversionDirecte(); $('#auto').onclick = () => app.montageAuto(); $('#moments').onclick = () => meilleursMoments();
$('#inviter').onclick = async () => { const url = lienBraise(), mot = { title: 'Braise', text: 'Monte tes clips en 4K 120, gratuitement et sans compte.', url }; try { if (navigator.share) return void await navigator.share(mot); await navigator.clipboard.writeText(url); message('Lien copié. Colle-le à tes amis.'); } catch (e) { if (e.name !== 'AbortError') message(url, { duree: 15000 }); } };
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', async (e) => { e.preventDefault(); const f = [...(e.dataTransfer?.files ?? [])]; if (!f.length || document.querySelector('dialog[open]')) return; if (app.p) app.importer('principale', f); else if (e.target.closest?.('#convertir')) conversionDirecte(f[0]); else if (e.target.closest?.('#moments')) meilleursMoments(f[0]); else commencer(f); });
addEventListener('keydown', (e) => {
  if (!app.p || document.querySelector('dialog[open]') || e.target.matches('input:not([type=range]),textarea,select')) return;
  const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), clic = (id) => outils(app).find((o) => o.id === id)?.fait?.();
  if (k === ' ' && e.target.tagName !== 'BUTTON') lire(); else if (ctrl && k === 'z') app.voyager(e.shiftKey ? 1 : -1); else if (ctrl && k === 'y') app.voyager(1);
  else if (k === 'delete' || k === 'backspace') clic('supprimer'); else if ((ctrl && k === 'b') || (!ctrl && k === 's')) clic('diviser'); else if (ctrl && k === 'd') clic('dupliquer'); else if (ctrl && k === 'c' && app.clip) clic('copierstyle'); else if (ctrl && k === 'v' && app.styleCopie && app.clip) clic('collerstyle');
  else if (!ctrl && k === 'm') app.basculerRepere(); else if (!ctrl && k === 'q') app.rognerIci('avant'); else if (!ctrl && k === 'w') app.rognerIci('apres');
  else if ((k === 'arrowup' || k === 'arrowdown') && !e.target.closest('#panneau')) { const l = [...new Set([0, ...P.tousLesClips(app.p).flatMap((c) => [c.debut, P.finClip(c)]), ...(app.p.reperes ?? [])])].sort((a, b) => a - b), t = k === 'arrowup' ? l.findLast((x) => x < app.t - 0.02) : l.find((x) => x > app.t + 0.02); if (t !== undefined) { app.pause(); app.aller(t); } }
  else if (!ctrl && k === 'f') pleinEcran(); else if (k === 'escape') $('#atelier').classList.contains('plein') ? pleinEcran(false) : app.ouvert ? app.fermerPanneau() : app.mode ? app.couper(false) : app.selectionner(null);
  else if ((k === 'arrowleft' || k === 'arrowright') && e.target.type !== 'range') { app.pause(); app.aller(app.t + (k === 'arrowleft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)); } else return;
  e.preventDefault();
});
laisserPasser(() => (lecteur?.joue ? 'lecture' : main.bas || enMain(600) ? 'main' : null)); laisserMonter(() => (app.p && lecteur?.joue ? 'lecture' : app.p && !document.querySelector('dialog[open]') && (main.bas || enMain(350)) ? 'main' : null)); surExport((x, nom) => { app.dernierExport = { ...x, nom }; app.rendreBientot(); }); surFin((m, panne) => { if (panne) pannes.add(m.id); if (!app.p) return; app.rendreBientot(); if (app.ouvert === 'renduia') app.panneau('renduia'); }, lectureSuit); surFinale({ suite: lectureSuivra, actif: () => enCours() || enPreparation() || lectureSuit(), lire: () => app.p && !lecteur.joue && lire() });
document.addEventListener('visibilitychange', () => { if (!app.p) return; if (document.hidden) { app.pause(); enregistrerProjet(); } else lecteur.reveiller(); });
// Une page peut rester ouverte des jours sur l'iPhone : on regarde au retour s'il y a une nouvelle version
const VERSION = 41; $('#version').textContent = `Version ${VERSION}`; $('#version').onclick = () => message(lecteur?.dernierBilan ? `Dernière lecture : ${lecteur.dernierBilan}.` : 'Lis une vidéo quelques secondes, puis reviens ici pour voir les mesures.', { duree: 30000 });
// Une nouvelle version se télécharge en fond (sw.js), puis prend la place de l'ancienne : toute seule si on ne fait rien. Dans un montage ouvert, il est enregistré puis rouvert au même endroit.
const SECOURS = 'serviceWorker' in navigator && !/[?&]sanscache/.test(location.search); let vueLe = -1e9;
const RETOUR = 'braise-retour', tranquille = () => app.p && !lecteur.joue && !enCours() && !enPreparation() && !exportEnCours() && !choixOuvert() && !enMain(4000) && !document.querySelector('dialog[open],.preparation') && !mediasDe(app.p).some((m) => m.temporaire || m.nonEnregistre);
const libre = () => !app.p && !enCours() && !exportEnCours() && !choixOuvert() && !enMain(4000) && !document.querySelector('dialog[open],.preparation');
/** Télécharge la version v. Renvoie faux si le téléchargement n'a pas abouti : on réessaiera. */
async function telecharger() {
  const r = SECOURS && await navigator.serviceWorker.getRegistration(); if (!r) return true; try { await r.update(); } catch { return !!r.waiting; }
  const w = r.installing; if (w) await new Promise((ok) => { const f = () => { if (w.state !== 'installing') ok(); }; w.addEventListener('statechange', f); f(); }); return !w || w.state !== 'redundant';
}
async function changerVersion(v, demande) {
  const w = SECOURS && (await navigator.serviceWorker.getRegistration())?.waiting, partir = () => location.reload(); if (w) { navigator.serviceWorker.addEventListener('controllerchange', partir, { once: true }); w.postMessage('maj'); setTimeout(partir, 5000); return; }
  if (!demande && sessionStorage.getItem('braise-maj') === String(v)) return; sessionStorage.setItem('braise-maj', v); // une seule fois : jamais de rechargement en boucle
  if (globalThis.caches) for (const c of await caches.keys()) if (c.startsWith('braise-appli-')) await caches.delete(c); partir();
}
/** Change de version sans perdre sa place : le montage ouvert se rouvre au même instant. */
async function changerIci(v, demande) { await enregistrerProjet(true); sessionStorage.setItem(RETOUR, JSON.stringify({ id: app.p.id, t: app.t, v })); message('Braise se met à jour, ton montage revient tout de suite.', { duree: 8000 }); return changerVersion(v, demande); }
async function revenir() {
  let r; try { r = JSON.parse(sessionStorage.getItem(RETOUR)); sessionStorage.removeItem(RETOUR); } catch {} if (!r || app.p || r.v > VERSION) return;
  const p = (await lireProjets()).find((x) => x.id === r.id); if (!p || app.p) return; await reprendre(p); if (app.p?.id === r.id) { app.aller(Math.min(r.t, P.dureeProjet(app.p))); message('Braise est à jour. Ton montage est comme tu l’as laissé.', { duree: 4000 }); }
}
async function nouveaute() {
  if (document.hidden || performance.now() - vueLe < 60000 || lecteur?.joue) return; vueLe = performance.now(); let v; try { v = Number(await (await fetch('version.txt', { cache: 'no-store' })).text()); } catch { return; } if (!(v > VERSION) || !(await telecharger())) return;
  for (let i = 0; !app.p && !libre() && i < 20; i++) await new Promise((r) => setTimeout(r, 1500)); if (libre()) return changerVersion(v); const rang = app.rang, deja = sessionStorage.getItem('braise-maj') === String(v);
  for (let i = 0; !deja && app.p && app.rang === rang && i < 12; i++) { if (tranquille() && !document.hidden) return changerIci(v); await new Promise((r) => setTimeout(r, 1000)); } if (!app.p || exportEnCours()) return;
  message('Une nouvelle version de Braise est prête.', { duree: 20000, action: ['Mettre à jour', () => (app.p ? changerIci(v, true) : changerVersion(v, true))] });
}
document.addEventListener('visibilitychange', nouveaute); setInterval(nouveaute, 300000);
app.outilsTests = { dialogueExport, exporter, P, medias, lireFichier, choisirEncodeur, conversionDirecte };
await Promise.all([document.fonts.load('500 16px "Mona Sans"').catch(() => {}), accueil().then(nettoyer).then(reprendreAnalyses).then(retrouverVideo).catch((e) => console.warn('Démarrage', e))]).then(() => app.rendreBientot());
document.documentElement.dataset.pret = '';
// Un grand bouton touché pendant le chargement (voir index.html) : ses vidéos sont déjà choisies, ou vont l'être
const { avance } = window; avance?.choix.then((f) => { avance.fini(); if (app.p || document.querySelector('dialog[open]')) return; if (avance.id === 'auto') app.montageAuto(); else if (avance.id === 'moments') meilleursMoments(); else if (f.length) avance.id === 'convertir' ? conversionDirecte(f[0]) : commencer(f); });
// Le modèle d'un ami est dans l'adresse, après le dièse : cette partie ne part jamais au serveur
async function modeleRecu() {
  const l = location.hash; if (!l.startsWith('#modele=')) return; history.replaceState(null, '', location.pathname + location.search);
  try { await (await import('./panneau-modeles.js')).recevoir(app, l, { choisir: () => choisirFichiers(MEDIA, true), commencer }); } catch (e) { console.warn('Modèle reçu', e); message('La connexion a coupé. Ouvre le lien encore une fois.', { erreur: true }); }
}
// À l'ancienne adresse seulement, une fois la nouvelle connue
if (NOUVELLE && location.origin !== NOUVELLE) estAncienne(location.origin).then((oui) => oui && $('#accueil > header').after(h('div.demenage', {}, h('p', {}, h('strong', {}, 'Braise a une nouvelle adresse'), h('span', {}, NOUVELLE.replace('https://', ''))), h('a', { href: 'demenager/' }, 'Y aller'))));
addEventListener('hashchange', modeleRecu); demanderSuite(); chargerPanneaux().catch(() => {}); modeleRecu(); revenir().catch((e) => console.warn('Retour', e));
// L'appli d'abord ; ensuite seulement, sa copie sur l'appareil et la recherche d'une nouvelle version
if (GOOGLE_ID) import('./compte.js').then((c) => { compte = c; c.installer({ ouvert: () => app.p?.id ?? null, occupe: exportEnCours, liste: () => app.p || lister(), reprendre, demander }); }).catch((e) => console.warn('Compte', e));
if (SECOURS) setTimeout(() => navigator.serviceWorker.register('sw.js').then((r) => r.waiting?.postMessage(VERSION)).catch(() => {}), 1200); setTimeout(nouveaute, 2500);
