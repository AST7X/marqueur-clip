// Panneau « Mes modèles » : garder le style du montage, le remettre sur un autre en un geste, l'envoyer par lien, et recevoir celui d'un ami.
import * as P from './projet.js';
import * as M from './mes-modeles.js';
import { lienBraise } from './adresse.js';
import { h, icone, bouton, message, progression, integre } from './ui.js';
import { naitre } from './elan.js';
import { medias, chargerMedias } from './medias.js';
import { EFFETS, FILTRES, TRANSITIONS } from './shaders.js';
import { FUSIONS } from './moteur.js';
import { TEXTE_BASE, BULLES, EFFETS_TEXTE, FORMES_LIBRES, dessinerTexte } from './texte.js';
import { CATEGORIES, chargerPolice, nomPolice } from './polices.js';
import { STICKERS } from './stickers.js';
import { RENDUS, rajeunirRendu } from './rendu.js';
import { cadrer } from './cadrage.js';
import { AMBIANCES, killsDuMontage, retirer } from './effets-kills.js';
import { INTROS, FINS, marque, poserMarque, enleverMarque } from './marque.js';
import { mettreAmbiance } from './panneau-kills.js';
import { poserFacecam } from './panneau-facecam.js';
import { trouverCamera } from './camera.js';
import { analyser } from './panneau-rendu.js';
import { exemple, photo, quandVu } from './vignettes.js';

const noms = (l) => l.map((x) => x[0]), NOM = (l) => new Map(l.map(([k, n]) => [k, n])), effets = NOM(EFFETS), transitions = NOM(TRANSITIONS), bas = (t) => (t ?? '').replace(/^\p{Lu}(?!\p{Lu})/u, (x) => x.toLowerCase());
const CONNUS = {
  formats: Object.keys(P.FORMATS).filter((f) => f !== 'original'), filtres: Object.keys(FILTRES), effets: noms(EFFETS), nomsEffets: [...EFFETS.map((e) => e[1]), ...Object.values(FILTRES).map((f) => f.nom)], transitions: noms(TRANSITIONS), polices: Object.values(CATEGORIES).flat(), bulles: Object.keys(BULLES), effetsTexte: noms(EFFETS_TEXTE), fusions: Object.keys(FUSIONS),
  animations: Object.keys(P.ANIMATIONS_TEXTE).filter((k) => k !== 'null'), boucles: [...Object.keys(P.BOUCLES), ...Object.keys(P.BOUCLES_LETTRES)], ambiances: Object.keys(AMBIANCES), intros: Object.keys(INTROS), fins: Object.keys(FINS), stickers: new Set(STICKERS.keys()), formes: Object.keys(FORMES_LIBRES), texteSticker: (k) => STICKERS.get(k).texte ?? STICKERS.get(k).emoji,
};
const rendu = (r) => { const k = Object.keys(RENDUS).find((k) => Object.entries(RENDUS[k]).every(([n, v]) => n === 'nom' || (r[n] ?? 0) === v)); return k && RENDUS[k].nom; };
const DIRE = { filtre: (k) => FILTRES[k]?.nom ?? k, effet: (k) => effets.get(k) ?? k, transition: (k) => transitions.get(k) ?? k, rendu, police: nomPolice, ambiance: (k) => AMBIANCES[k]?.nom ?? k, intro: (k) => INTROS[k]?.nom ?? k, fin: (k) => FINS[k]?.nom ?? k };
const dire = (s) => { const t = M.resume(s, DIRE).map((x, i) => (i ? x : x.replace(/^\p{Ll}/u, (c) => c.toUpperCase()))).join(', '); return t || 'Style simple'; };

/** Petite image d'un modèle : ses couleurs, ses effets et son texte, sur une photo d'exemple. */
function vignette(s) {
  const [a, b] = (s.format ?? '9:16').split(':').map(Number), k = 176 / Math.max(a, b), c = h('canvas', { width: Math.round(a * k), height: Math.round(b * k) });
  return quandVu(c, async () => {
    const st = s.texte ?? s.auto, [im] = await Promise.all([photo('motos'), st && chargerPolice(st.police ?? TEXTE_BASE.police)]), x = c.getContext('2d'), z = s.effets?.[0], e = [...(s.clip?.effets ?? []), ...(s.effets ?? []).flatMap((q) => q.effets ?? [])].slice(0, 4), r = s.clip?.rendu && { ...s.clip.rendu, reel: 0, agrandir: false };
    const q = exemple(im, { filtre: s.clip?.filtre ?? s.effets?.find((y) => y.filtre)?.filtre ?? null, reglages: { ...P.REGLAGES_NEUTRES, ...(s.clip?.reglages ?? z?.reglages) }, etalon: s.clip?.etalon ?? z?.etalon ?? null, effets: e, rendu: r }), t = Math.max(c.width, c.height); x.drawImage(q, (c.width - t) / 2, (c.height - t) / 2, t, t);
    if (st) { const d = dessinerTexte({ ...TEXTE_BASE, ...st, taille: 0.5, courbure: 0, texte: 'Abc' }, 200, 2000, 200), [L, H] = d.visible ?? d.utile, g = Math.min((c.width * 0.8) / L, (c.height * 0.24) / H); x.drawImage(d, c.width / 2 - (d.width * g) / 2, c.height * (s.auto && !s.texte ? 0.8 : 0.5) - (d.height * g) / 2, d.width * g, d.height * g); d.width = 1; }
  });
}

// ---------- Remettre un style ----------
const placerCamera = (p, f) => { for (const c of p.principale) { const m = c.camera && medias.get(c.media); if (m) c.camera = { ...P.reglageCamera(c.camera, m.largeur, m.hauteur, f.place), ...f }; } };
let occupe = false;
/** Remet le style s sur le montage ouvert, en un seul geste annulable. */
export async function remettre(app, { nom, s }) {
  if (occupe) return; const avant = app.p; if (!avant.principale.length) return message('Ajoute d’abord une vidéo : le modèle se posera dessus.'); occupe = true; app.pause(); const q = structuredClone(avant), avis = [], donnees = (id) => medias.get(id); let pr = null, stop = false; const attente = setTimeout(() => { pr = progression(`Style « ${nom} »`); pr.avance(null, 'Il se pose sur ton montage'); pr.signal.addEventListener('abort', () => { stop = true; }); }, 250);
  try {
    // Une police importée par la personne : elle n'existe que tant qu'un de ses montages s'en sert
    const perso = [...new Set([s.texte, s.auto, ...(s.fixes ?? []).map((x) => x.style)].map((x) => x?.police).filter((x) => x?.startsWith('perso-')).map((x) => x.slice(6)))]; if (perso.length) { const perdues = new Set(await chargerMedias(perso)); q.medias = [...new Set([...(q.medias ?? []), ...perso.filter((id) => !perdues.has(id))])]; if (perdues.size) { s = structuredClone(s); for (const x of [s.texte, s.auto, ...(s.fixes ?? []).map((y) => y.style)]) if (perdues.has(x?.police?.slice(6))) delete x.police; avis.push('Une police importée n’est plus sur cet appareil.'); } }
    const anciens = q.kills; if (s.kills && anciens) { retirer(q); delete q.kills; } if (s.marque) { for (const k of ['intro', 'fin']) enleverMarque(q, k); delete q.marque; }
    M.appliquer(q, s, TEXTE_BASE); for (const c of q.principale) rajeunirRendu(c.rendu); if (q.format !== 'original') await cadrer(q);
    if (s.facecam && !stop) {
      const deja = q.principale.find((c) => c.camera), sans = [...new Set(q.principale.filter((c) => !c.camera && c.genre === 'video' && medias.get(c.media)?.largeur).map((c) => c.media))]; if (deja) placerCamera(q, s.facecam);
      if (sans.length && !deja) { const ou = []; pr?.avance(null, 'Recherche de ta caméra'); for (const id of sans) { const k = await trouverCamera(medias.get(id), { signal: pr?.signal }).catch((e) => { if (!stop) console.warn('Caméra', e); return null; }); if (k) ou.push([id, k]); } if (ou.length) { await poserFacecam(q, ou); placerCamera(q, s.facecam); } else avis.push('Je n’ai pas trouvé ta caméra : ouvre « Facecam » pour me la montrer.'); }
    }
    if (s.kills && !stop) { if (killsDuMontage(q, donnees).length) await mettreAmbiance(q, s.kills.ambiance, app.dimensionsApercu(), s.kills.compteur); else avis.push('Pour les effets de kills, ouvre « Kills » et touche « Trouver mes kills ».'); }
    if (s.marque && !stop) { const m = marque(); if (m.pseudo.trim()) for (const [quoi, n] of Object.entries(s.marque)) { if (await poserMarque(q, quoi, n, m, app.dimensionsApercu())) (q.marque ??= {})[quoi] = n; } else avis.push('Pour l’intro, écris ton pseudo dans « Intro et fin ».'); }
    if (stop || app.p !== avant) return; M.couvrir(q, s, TEXTE_BASE);
  } catch (e) { console.error(e); return message('Le modèle n’a pas pu être posé. Réessaie.', { erreur: true }); } finally { clearTimeout(attente); pr?.fermer(); occupe = false; }
  app.remplacer(q); if (s.clip?.rendu) analyser(q.principale); if (app.ouvert) app.panneau('mesmodeles');
  message(avis.length ? `Style « ${nom} » posé. ${avis.join(' ')}` : `Style « ${nom} » posé.`, { duree: avis.length ? 9000 : 5000, action: ['Annuler', () => app.voyager(-1)] }); return true;
}

// ---------- Lien ----------
const ADRESSE = /#modele=([\w-]+)/;
async function envoyer(m) {
  let url; try { url = `${lienBraise()}#modele=${await M.coder(m)}`; } catch (e) { console.warn('Lien', e); return message('Ton navigateur est trop ancien pour créer un lien.', { erreur: true }); }
  try { if (navigator.share) return void await navigator.share({ title: 'Braise', text: `Mon style de montage « ${m.nom} », à mettre sur tes clips :`, url }); await navigator.clipboard.writeText(url); message('Lien copié. Colle-le à tes amis.'); } catch (e) { if (e.name !== 'AbortError') message(url, { duree: 20000 }); }
}
/** Montre un modèle reçu. app.p peut être vide : on est alors sur l'accueil. commencer(fichiers) ouvre un nouveau montage. */
export async function recevoir(app, texte, { choisir, commencer }) {
  const code = texte.match(ADRESSE)?.[1] ?? '', m = code && await M.decoder(code, CONNUS); if (!m) return message('Ce lien de modèle est abîmé. Demande à ton ami de te le renvoyer.', { erreur: true });
  const garder = () => { const pris = M.lire(), meme = pris.find((x) => x.nom === m.nom); if (meme && JSON.stringify(meme.s) !== JSON.stringify(m.s)) m.nom = M.nomLibre(m.nom); if (M.garder({ nom: m.nom, s: m.s, le: Date.now() })) return true; message('Ce navigateur ne garde rien (navigation privée ?). Ouvre le lien dans Safari ou Chrome.', { erreur: true }); return false; };
  const essayer = async () => { d.close(); if (app.p) return void remettre(app, m); const f = await choisir(); if (!f.length) return; await commencer(f); if (app.p) await remettre(app, m); };
  const d = h('dialog.fenetre.petite.modele-recu', { onclose: () => d.remove() }, h('div.apercu-modele', {}, vignette(m.s)), h('h2', { tabindex: '-1', autofocus: '' }, `Modèle « ${m.nom} »`), h('p', {}, dire(m.s)), integre(navigator.userAgent) ? h('p.aide', {}, 'Pour le garder, ouvre ce lien dans Safari ou Chrome.') : '',
    h('div.actions', {}, bouton('Garder', () => { if (garder()) { d.close(); message(app.p ? 'Gardé dans « Mes modèles ».' : 'Gardé. Tu le retrouveras dans « Mes modèles » de tes montages.', { duree: 5000 }); if (app.ouvert === 'mesmodeles') app.panneau('mesmodeles'); } }), bouton(app.p ? 'L’utiliser ici' : 'Choisir une vidéo', () => { garder(); essayer(); }, { classe: 'principal' })), bouton('Non merci', () => d.close(), { classe: 'discret' })); document.body.append(d); naitre(d);
}

// ---------- Panneau ----------
export const mesmodeles = {
  titre: 'Mes modèles', corps: (app) => {
    const s = M.extraire(app.p, TEXTE_BASE), l = M.lire(), refaire = () => app.panneau('mesmodeles'), vide = M.vide(s);
    const nom = h('input', { type: 'text', maxlength: '32', value: M.nomLibre(), 'aria-label': 'Nom du modèle', spellcheck: 'false', onkeydown: (e) => { if (e.key === 'Enter') garder(); } });
    const garder = () => { const n = M.nomPropre(nom.value || M.nomLibre()), remplace = l.some((x) => x.nom === n); if (!M.garder({ nom: n, s, le: Date.now() })) return message('Ce navigateur ne garde rien (navigation privée ?).', { erreur: true }); refaire(); message(remplace ? `Modèle « ${n} » remplacé.` : `Modèle « ${n} » gardé.`); };
    const recu = h('input', { type: 'text', placeholder: 'Colle ici le lien d’un ami', 'aria-label': 'Lien reçu', inputmode: 'url', autocomplete: 'off', oninput: () => { if (ADRESSE.test(recu.value)) { const t = recu.value; recu.value = ''; recu.blur(); recevoir(app, t, {}); } } });
    const carte = (m) => h('li', {}, h('button.poser', { type: 'button', 'aria-label': `Mettre le style « ${m.nom} »`, onclick: () => remettre(app, m) }, vignette(m.s), h('span', {}, h('strong', {}, m.nom), h('small', {}, dire(m.s)))),
      h('button.rond', { type: 'button', 'aria-label': `Envoyer « ${m.nom} »`, title: 'Envoyer à un ami', onclick: () => envoyer(m) }, icone('lien')), h('button.rond', { type: 'button', 'aria-label': `Supprimer « ${m.nom} »`, title: 'Supprimer', onclick: () => { M.oublier(m.nom); refaire(); message(`« ${m.nom} » supprimé.`, { action: ['Annuler', () => { M.garder(m); if (app.ouvert === 'mesmodeles') refaire(); }] }); } }, icone('supprimer')));
    return [l.length > 0 && [h('ul.mes-modeles', {}, l.map(carte)), h('p.aide', {}, 'Touche un modèle pour le mettre sur ce montage. Le lien ne contient que le style, jamais tes vidéos, tes textes ni ton pseudo.')],
      h('h3', {}, 'Garder le style de ce montage'), vide ? h('p.aide', {}, 'Ce montage n’a pas encore de style. Ajoute un filtre, des transitions, un effet ou un texte à ton goût, puis reviens ici pour le garder.') : [h('p.aide', {}, dire(s)), h('div.garder', {}, nom, bouton('Garder', garder, { classe: 'principal' }))],
      h('h3', {}, 'Un ami t’a envoyé un modèle ?'), recu];
  },
};
