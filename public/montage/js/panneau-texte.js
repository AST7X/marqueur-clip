// Panneaux des textes : modèles, écriture, polices, style, effets, bulles et sous-titres.
import { STICKERS, FAMILLES, LIGNES, calqueSticker, chargerSticker, dessinerSticker } from './stickers.js';
import * as P from './projet.js';
import { h, icone, bouton, curseur, interrupteur, choix, couleur, bloc, bascules, message, choisirFichiers } from './ui.js';
import { TEXTE_BASE, STYLES_TEXTE, DECOR_NEUTRE, EFFETS_TEXTE, BULLES, MODELES, STYLES_SOUSTITRES, FORMES_LIBRES } from './texte.js';
import { CATEGORIES, chargerPolice, nomPolice, policesDe, policesPerso, importerPolice } from './polices.js';
import { grille, parFamille, vignetteTexte, quandVu, assoupi } from './vignettes.js';
import { familles, favorisParmi, chercher, tuile, sensEmoji, RIEN, VIDE } from './favoris.js';

/** Un changement sur un sous-titre automatique vaut pour tous. */
const groupe = (app, c, v) => { if (c.auto) for (const x of app.p.calques) if (x.auto && x !== c) Object.assign(x, structuredClone(v)); };
export function appliquerStyle(app, c, v) { Object.assign(c, structuredClone(v)); groupe(app, c, v); app.change(); }
const neuf = (s) => { const { texte, taille, police, aligne, espacement, interligne, majuscules, ...reste } = TEXTE_BASE; return { ...reste, ...DECOR_NEUTRE, bulle: null, courbure: 0, gras: false, italique: false, police, espacement, majuscules, ...s }; };

export function ajouterModele(app, m) {
  // Les modèles sont dessinés pour une image en largeur : on garde leurs proportions dans les autres formats
  let premier; const { debut, fin } = app.placeAjout(4), [L, H] = app.dimensionsApercu(), petit = Math.min(L, H), k = L < H * 1.2 ? 0.82 : 1, n = m.calques.length, moy = (i) => m.calques.reduce((s, c) => s + c[i], 0) / n, mx = moy(2), my = moy(3), px = L < H * 1.2 ? 0 : mx;
  for (const [texte, s, x0, y0, t0, anim, decalage = 0, boucle] of m.calques) {
    const taille = t0 * k, x = n > 1 ? px + (x0 - mx) * k * (1.78 * petit) / L : x0, y = my + (y0 - my) * k * petit / H;
    const c = P.nouveauClip('texte', { ...TEXTE_BASE, ...s, texte, taille, x, y, debut: Math.min(debut + decalage, fin - 0.3), animE: anim ? { nom: anim, duree: 0.6 } : null, animB: boucle ? { nom: boucle, duree: 1.2 } : null }); c.a = fin - c.debut;
    if (s.bulle && !s.couleur) c.couleur = BULLES[s.bulle.forme].t ?? '#ffffff'; if (s.degrade) c.degrade = structuredClone(s.degrade);
    app.p.calques.push(c); premier ??= c;
  }
  app.change(); app.selectionner(premier.id); app.aller(Math.min(premier.debut + 0.9, P.finClip(premier) - 0.05)); app.panneau('ecrire');
}

const ID = new Map(MODELES.map((m) => [m.nom, m]));
export const LISTE_MODELES = MODELES.map((m) => [m.nom, m.nom, m.cat, m.calques.map((c) => c[0]).join(' ')]);
export const vignetteModele = (v) => vignetteTexte(ID.get(v).calques.map(([t, s, x, y, taille]) => [t, { couleur: s.bulle && !s.couleur ? BULLES[s.bulle.forme].t ?? '#ffffff' : '#ffffff', ...s }, x, y, taille * 1.1]), { l: 240, h: 150 });
export const poserModele = (app, v) => ajouterModele(app, ID.get(v));
export const texte = {
  titre: 'Ajouter un texte', corps: (app) => [
    app.p.styles?.texte && bouton('Texte dans mon style', () => app.ajouterTexte(app.p.styles.texte), { ic: 'rouleau', classe: 'plein' }), bouton('Texte simple', () => app.ajouterTexte(), { ic: 'texte', classe: 'plein' }),
    h('h3', {}, 'Modèles animés'), parFamille('modeles', LISTE_MODELES, undefined, (v) => poserModele(app, v), vignetteModele, { classe: 'larges' }),
    h('h3', {}, 'Styles'), stylesTexte((s) => app.ajouterTexte(s))],
};
export const LISTE_STYLES = Object.entries(STYLES_TEXTE).map(([k, x]) => [k, x.nom]), vignetteStyle = (k) => vignetteTexte([['Texte', STYLES_TEXTE[k].s]], { l: 200, h: 100, remplir: true }), styleDe = (k) => STYLES_TEXTE[k].s;
const stylesTexte = (fait) => parFamille('styles', LISTE_STYLES, undefined, (k) => fait(styleDe(k)), vignetteStyle, { classe: 'larges' });

/** Change le texte ; pour un sous-titre, garde l'horaire des mots quand leur nombre ne change pas. */
export function changerTexte(c, v) {
  c.texte = v || ' '; if (!c.mots) return; const m = c.texte.trim().split(/\s+/);
  if (m.length === c.mots.length) c.mots.forEach((x, i) => { x.m = m[i]; }); else { const d = P.dureeClip(c) / m.length; c.mots = m.map((x, i) => ({ m: x, t0: i * d, t1: (i + 1) * d })); }
}
export const ecrire = {
  titre: 'Texte', corps: (app) => {
    const c = app.clip, z = h('textarea', { rows: 2, 'aria-label': 'Texte', oninput: () => { changerTexte(c, z.value); app.rendreBientot(); }, onchange: () => app.change() }); z.value = c.texte;
    const refaire = (v) => { appliquerStyle(app, c, v); app.panneau('ecrire'); }; if (app.neuf === c.id) { app.neuf = null; requestAnimationFrame(() => { z.focus({ preventScroll: true }); z.select(); }); }
    return [z, h('div.rang', {},
      bascules([[c.gras, 'gras', 'Gras', () => refaire({ gras: !c.gras })], [c.italique, 'italique', 'Italique', () => refaire({ italique: !c.italique })], [c.souligne, 'souligne', 'Souligné', () => refaire({ souligne: !c.souligne })], [c.barre, 'barre', 'Barré', () => refaire({ barre: !c.barre })]]),
      bascules([[c.aligne === 'left', 'gauche', 'Aligner à gauche', () => refaire({ aligne: 'left' })], [c.aligne === 'center', 'centre', 'Centrer', () => refaire({ aligne: 'center' })], [c.aligne === 'right', 'droite', 'Aligner à droite', () => refaire({ aligne: 'right' })]]),
      bascules([[!c.majuscules && !c.casse, 'Aa', 'Comme écrit', () => refaire({ majuscules: false, casse: null })], [c.majuscules, 'AA', 'Tout en majuscules', () => refaire({ majuscules: true, casse: null })], [c.casse === 'min', 'aa', 'Tout en minuscules', () => refaire({ majuscules: false, casse: 'min' })], [c.casse === 'cap', 'Ab Cd', 'Une majuscule par mot', () => refaire({ majuscules: false, casse: 'cap' })]])),
    c.auto && h('p.aide', {}, 'Le style change pour tous les sous-titres automatiques, le texte seulement pour celui-ci.'),
    c.auto && bouton('Corriger tous les sous-titres', () => { app.selectionner(null); app.panneau('soustitres'); }, { ic: 'liste' }),
    c.mots ? stylesSousTitres(app, c) : stylesTexte((s) => { appliquerStyle(app, c, neuf(s)); app.panneau('ecrire'); })];
  },
};
const stylesSousTitres = (app, c) => grille(Object.entries(STYLES_SOUSTITRES).map(([k, x]) => [k, x.nom]), undefined, (k) => { appliquerStyle(app, c, neuf({ modeMots: 'couleur', surligne: '#ffc247', ...STYLES_SOUSTITRES[k].s })); app.panneau('ecrire'); }, (k) => vignetteSousTitre(k), 'larges');
const vignetteSousTitre = (k) => { const { s } = STYLES_SOUSTITRES[k]; return vignetteTexte([[s.modeMots === 'un' ? 'Mot' : 'Mot à mot', { surligne: '#ffc247', ...s, ...(s.modeMots === 'fond' ? { boite: null } : {}) }]], { l: 200, h: 100, remplir: true }); };

// ---------- Polices ----------
let cherche = '';
export const polices = {
  titre: 'Police', corps: (app) => {
    const c = app.clip, liste = h('div.liste-polices'), toutes = Object.entries(CATEGORIES).flatMap(([f, l]) => l.map((n) => [n, f])); let famille = c.police && toutes.find(([n]) => n === c.police)?.[1];
    const ligne = (n) => { const b = h('button', { type: 'button', 'aria-pressed': String(n === c.police), onclick: () => { for (const x of liste.querySelectorAll('button:not(.etoile)')) x.setAttribute('aria-pressed', String(x === b)); chargerPolice(n).then((ok) => { if (!ok) message('Cette police n’a pas pu se charger. Vérifie ta connexion.', { erreur: true }); app.rendreBientot(); }); appliquerStyle(app, c, { police: n }); } }, h('span', { style: `font-family:"${n}"` }, exempleDe(n, c)), h('small', {}, nomPolice(n))); return tuile(quandVu(b, () => chargerPolice(n)), 'polices', n, nomPolice(n)); };
    const montrer = () => { const q = cherche.trim(), perso = policesPerso(app.p), servies = policesDe(app.p).filter((n) => !perso.includes(n)); liste.replaceChildren(...(q ? chercher(q, toutes.map(([n, f]) => [n, n, f])).map(([n]) => ligne(n)) : famille === 'Favoris' ? favorisParmi('polices', [...perso, ...toutes.map(([n]) => n)].map((n) => [n])).map(([n]) => ligne(n)) : famille === 'Mes polices' ? [...perso, ...servies].map(ligne) : toutes.filter(([, f]) => f === famille).map(([n]) => ligne(n)))); if (!liste.children.length) liste.append(h('p.aide', {}, q ? 'Aucune police de ce nom.' : famille === 'Favoris' ? VIDE : 'Les polices de ce montage seront ici.')); };
    famille ??= 'Mes polices'; const chips = h('div.familles', { role: 'tablist' }, ['Favoris', 'Mes polices', ...Object.keys(CATEGORIES)].map((f) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(f === famille), onclick: (e) => { famille = f; cherche = champ.value = ''; for (const b of chips.children) b.setAttribute('aria-selected', String(b === e.currentTarget)); montrer(); } }, f === 'Favoris' ? [icone('etoile'), h('span', {}, f)] : f)));
    const champ = h('input', { type: 'search', placeholder: `Chercher parmi ${toutes.length} polices`, 'aria-label': 'Chercher une police', oninput: () => { cherche = champ.value; montrer(); } }); champ.value = cherche; montrer(); requestAnimationFrame(() => { const b = chips.querySelector('[aria-selected=true]'); if (b) chips.scrollLeft = b.offsetLeft - 40; });
    return [h('div.rang', {}, champ, bouton('Importer', async () => { const [f] = await choisirFichiers('.ttf,.otf,.woff,.woff2,font/*'); if (!f) return; try { const n = await importerPolice(app.p, f); appliquerStyle(app, c, { police: n }); app.panneau('polices'); message('Police ajoutée à ce montage.'); } catch (e) { message(e.message, { erreur: true }); } }, { ic: 'importer' })), chips, liste];
  },
};
const exempleDe = (n, c) => { const t = (c.texte ?? '').replace(/\s+/g, ' ').trim(); return t && /[a-zà-ÿ0-9]/i.test(t) ? t.slice(0, 22) : 'Abc été 123'; };

// ---------- Style ----------
const DEGRADES = [['#ffe259', '#ff7b3a', '#d6246e'], ['#b8fff4', '#27a6ff', '#1b3fd6'], ['#fff6c8', '#f3c74a', '#9a5b10', '#ffe58a', '#b97a1c'], ['#ffffff', '#b9c4cf', '#4c5865', '#e8eef4'], ['#ff7ac6', '#ffb86c', '#fff27a'], ['#9dfcff', '#d7a6ff', '#ffb3e6', '#fff3a8'], ['#ff3b3b', '#ff9f1a', '#ffe93b', '#37d67a', '#2d9cff', '#a24bff'], ['#d4ff6a', '#17b978', '#086972'], ['#ff9a9e', '#fad0c4'], ['#38e8ff', '#ff3fb4', '#6a1fd0']];
export const style = {
  titre: 'Style du texte', onglet: 'Style', corps: (app) => {
    const c = app.clip, vif = () => app.rendreBientot(), garde = (...k) => () => { groupe(app, c, Object.fromEntries(k.map((n) => [n, c[n]]))); app.change(); }, refaire = (v) => { appliquerStyle(app, c, v); app.panneau('style'); };
    const s = (nom, k, min, max, defaut, lire, plus = {}) => curseur(nom, { min, max, valeur: c[k] ?? defaut, defaut, lire, change: (v) => { Object.assign(c, plus); c[k] = v; vif(); }, fin: garde(k, ...Object.keys(plus)) }), teinte = (nom, k, defaut) => couleur(nom, c[k] ?? defaut, (v) => { c[k] = v; vif(); }, garde(k)), degres = (v) => `${Math.round(v)}°`, neutre = (k, v) => c[k] ?? v;
    const actifs = { contour: c.epaisseur > 0, contour2: c.epaisseur2 > 0, ombre: c.ombre > 0, lueur: c.lueur > 0, relief: c.relief > 0, fond: !!c.boite };
    return [c.auto && h('p.aide', {}, 'Ces changements s’appliquent à tous les sous-titres automatiques.'),
      c.mots && [h('h3', {}, 'Mot prononcé'), choix([['couleur', 'Coloré'], ['fond', 'Encadré'], ['pop', 'Grossit'], ['dit', 'Karaoké'], ['apparait', 'Au fil des mots'], ['un', 'Un seul mot'], ['aucun', 'Rien']], c.modeMots ?? 'couleur', (v) => refaire({ modeMots: v }), { classe: 'large' }), !['un', 'apparait', 'aucun'].includes(c.modeMots) && teinte('Couleur du mot prononcé', 'surligne')],
      s('Taille', 'taille', 0.02, 0.5, 0.11),
      choix([[false, 'Couleur unie'], [true, 'Dégradé']], !!c.degrade, (v) => refaire({ degrade: v ? { angle: 90, couleurs: DEGRADES[0] } : null })),
      c.degrade ? [h('div.degrades', {}, DEGRADES.map((l) => h('button', { type: 'button', 'aria-label': 'Dégradé', class: JSON.stringify(l) === JSON.stringify(c.degrade.couleurs) ? 'choisie' : '', style: `background:linear-gradient(${l.join(',')})`, onclick: () => refaire({ degrade: { ...c.degrade, couleurs: l } }) }))),
        couleur('Première couleur', c.degrade.couleurs[0], (v) => { c.degrade.couleurs[0] = v; vif(); }, garde('degrade')), couleur('Dernière couleur', c.degrade.couleurs.at(-1), (v) => { c.degrade.couleurs[c.degrade.couleurs.length - 1] = v; vif(); }, garde('degrade')), curseur('Direction', { min: 0, max: 360, pas: 1, valeur: c.degrade.angle, defaut: 90, lire: degres, change: (v) => { c.degrade.angle = v; vif(); }, fin: garde('degrade') })]
        : teinte('Couleur du texte', 'couleur', '#ffffff'),
      bloc('Contour', [s('Épaisseur', 'epaisseur', 0, 0.4, 0), teinte('Couleur du contour', 'contour', '#000000')], { actif: actifs.contour }),
      bloc('Deuxième contour', [s('Épaisseur', 'epaisseur2', 0, 0.4, 0, undefined, { contour2: neutre('contour2', '#ffffff') }), teinte('Couleur du deuxième contour', 'contour2', '#ffffff')], { actif: actifs.contour2 }),
      bloc('Ombre', [s('Flou', 'ombre', 0, 2, 0.4), s('Distance', 'ombreDist', 0, 0.3, c.ombreCouleur ? 0 : 0.05), s('Direction', 'ombreAngle', 0, 360, 90, degres), s('Opacité', 'ombreOp', 0, 1, 0.75), couleur('Couleur de l’ombre', c.ombreCouleur ?? '#000000', (v) => { c.ombreDist ??= 0.05; c.ombreCouleur = v; c.ombre ||= 0.4; vif(); }, garde('ombreCouleur', 'ombreDist', 'ombre'))], { actif: actifs.ombre }),
      bloc('Lueur', [s('Force', 'lueur', 0, 1.5, 0, undefined, { lueurCouleur: neutre('lueurCouleur', '#ff3fb4') }), teinte('Couleur de la lueur', 'lueurCouleur', '#ff3fb4')], { actif: actifs.lueur }),
      bloc('Relief 3D', [s('Profondeur', 'relief', 0, 0.5, 0, undefined, { reliefCouleur: neutre('reliefCouleur', '#7a1f1f') }), s('Direction', 'reliefAngle', 0, 360, 60, degres), teinte('Couleur du relief', 'reliefCouleur', '#7a1f1f')], { actif: actifs.relief }),
      bloc('Fond', [interrupteur('Fond derrière le texte', !!c.boite, (v) => refaire({ boite: v ? '#000000' : null })), c.boite && [teinte('Couleur du fond', 'boite'), s('Opacité', 'boiteOp', 0, 1, 1), s('Coins ronds', 'boiteRond', 0, 0.8, 0.2), s('Marge', 'boiteMarge', 0, 1, 0.26), interrupteur('Un seul bloc pour toutes les lignes', !!c.boiteBloc, (v) => refaire({ boiteBloc: v }))]], { actif: actifs.fond }),
      bloc('Espacement et courbure', [s('Entre les lettres', 'espacement', -0.05, 0.4, 0), s('Entre les lignes', 'interligne', 0.8, 2, 1.15), s('Courbure', 'courbure', -1, 1, 0)], { actif: !!c.courbure }),
      bouton('Tout remettre à zéro', () => refaire(neuf({ police: c.police })), { classe: 'discret' })];
  },
};

// ---------- Effets et bulles ----------
export const effetstexte = {
  titre: 'Effets de texte', onglet: 'Effets', corps: (app) => { const c = app.clip, E = new Map(EFFETS_TEXTE);
    return parFamille('effetstexte', EFFETS_TEXTE.map(([nom]) => [nom, nom]), c.effetTexte ?? undefined, (n) => { const e = n === null ? { effetTexte: null, ombre: 0.4 } : { ...E.get(n), effetTexte: n }; appliquerStyle(app, c, { ...DECOR_NEUTRE, ...e }); }, (n) => n !== null && vignetteTexte([['Abc', { police: 'Poppins', ...DECOR_NEUTRE, ...E.get(n) }]], { l: 160, h: 100, remplir: true }), { aucun: 'Aucun', classe: 'larges' }); },
};
export const bulles = {
  titre: 'Bulles', corps: (app) => { const c = app.clip, b = c.bulle, vif = () => app.rendreBientot(), fin = () => { groupe(app, c, { bulle: c.bulle }); app.change(); };
    return [b && [couleur('Couleur de la bulle', b.couleur ?? BULLES[b.forme]?.c, (v) => { b.couleur = v; vif(); }, fin), !['pensee', 'sms', 'cadre', 'coins', 'neon', 'guillemets', 'postit', 'papier', 'pinceau', 'marqueur'].includes(b.forme) && couleur(b.forme === 'barre' ? 'Couleur du trait' : 'Couleur du contour', b.bord ?? BULLES[b.forme]?.o ?? '#000000', (v) => { b.bord = v; vif(); }, fin)],
      parFamille('bulles', Object.entries(BULLES).map(([k, x]) => [k, x.nom]), b?.forme ?? null, (k) => { const avant = b && BULLES[b.forme]?.t, t = k && BULLES[k].t; appliquerStyle(app, c, { bulle: k && { forme: k }, ...(k && t ? { couleur: t, degrade: null, ombre: 0 } : {}), ...(!k && avant === c.couleur ? { couleur: '#ffffff' } : {}) }); app.panneau('bulles'); }, (k) => k && vignetteTexte([['Salut', { police: 'Poppins', couleur: BULLES[k].t ?? '#ffffff', ombre: 0, bulle: { forme: k } }]], { l: 200, h: 120, remplir: true }), { aucun: 'Aucune', classe: 'larges' })]; },
};

// ---------- Sous-titres : import et correction ----------
export async function importerSrt(app) {
  const [f] = await choisirFichiers('.srt,.vtt,text/plain'); if (!f) return; const l = P.lireSrt(await f.text()); if (!l.length) return message('Ce fichier ne contient pas de sous-titres lisibles (SRT ou VTT).', { erreur: true });
  app.p.calques = app.p.calques.filter((c) => !c.auto);
  for (const s of l) { const m = s.texte.replace(/\s+/g, ' ').split(' '), d = (s.t1 - s.t0) / m.length; app.p.calques.push(P.nouveauClip('texte', { ...TEXTE_BASE, ...STYLES_SOUSTITRES.contour.s, modeMots: 'aucun', taille: 0.075, auto: true, y: 0.3, debut: s.t0, a: s.t1 - s.t0, texte: m.join(' '), mots: m.map((x, i) => ({ m: x, t0: i * d, t1: (i + 1) * d })) })); }
  app.change(); app.panneau('soustitres'); message(`${l.length} sous-titres importés.`);
}
/** Regroupe les mots des sous-titres automatiques en lignes de n mots au plus. */
export function regrouper(app, n) {
  const l = app.p.calques.filter((c) => c.auto && c.mots).sort((a, b) => a.debut - b.debut); if (!l.length) return; const mots = l.flatMap((c) => c.mots.map((m) => ({ m: m.m, t0: c.debut + m.t0, t1: c.debut + m.t1 }))), { id, debut, a, de, texte: t, mots: _, cles, ...s } = l[0];
  app.p.calques = app.p.calques.filter((c) => !l.includes(c)); for (const g of P.grouperMots(mots, n, n < 3 ? 1.6 : 1.2 + n * 0.35)) app.p.calques.push(P.nouveauClip('texte', { ...structuredClone(s), debut: g.t0, a: g.t1 - g.t0, texte: g.mots.map((m) => m.m).join(' '), mots: g.mots.map((m) => ({ ...m, t0: m.t0 - g.t0, t1: m.t1 - g.t0 })) })); app.change();
}
export function listeSousTitres(app) {
  const l = app.p.calques.filter((c) => c.auto).sort((a, b) => a.debut - b.debut), avecMots = l.some((c) => c.mots && c.modeMots !== undefined || c.mots);
  return [avecMots && [h('h3', {}, 'Mots par ligne'), choix([[1, '1'], [2, '2'], [3, '3'], [4, '4'], [6, '6'], [9, '9']], undefined, (n) => { regrouper(app, n); app.panneau('soustitres'); })],
    h('div.actions', {}, bouton('Changer le style de tous', () => { app.selectionner(l[0].id); app.panneau('ecrire'); }, { ic: 'style' }), bouton('Tout retirer', () => { app.p.calques = app.p.calques.filter((c) => !c.auto); app.change(); app.panneau('soustitres'); }, { classe: 'discret' })),
    h('div.liste-textes', {}, l.map((c) => { const z = h('textarea', { rows: 1, 'aria-label': `Sous-titre à ${P.duree(c.debut)}`, onfocus: () => { app.aller(c.debut + 0.02); }, oninput: () => { changerTexte(c, z.value); app.rendreBientot(); }, onchange: () => app.change() }); z.value = c.texte;
      return h('div', {}, h('button.discret', { type: 'button', onclick: () => app.aller(c.debut + 0.02) }, P.duree(c.debut)), z, h('button.rond', { type: 'button', 'aria-label': 'Supprimer ce sous-titre', onclick: () => { app.p.calques = app.p.calques.filter((x) => x !== c); app.change(); app.panneau('soustitres'); } }, icone('supprimer'))); }))];
}

// ---------- Autocollants et formes ----------
const EMOJIS = {
  'Les plus utilisés': '😂 😭 😱 🤯 😎 🥶 🤡 💀 👀 🔥 ❤️ 💯 ✨ 🎉 👑 💸 🎮 🏆 🎯 💥 ⚡ 🚀 🌟 👍 👎 👏 🙏 💪 👉 👇 ✅ ❌ ❓ ❗ 🔴 🎵 🔔 📢 📸 🎬 🍿 🐐',
  'Visages': '😀 😃 😄 😁 😆 😅 🤣 😊 😇 🙂 🙃 😉 😍 🥰 😘 😋 😜 🤪 🤑 🤗 🤭 🤫 🤔 🤨 😐 😶 😏 😒 🙄 😬 😴 🤤 😷 🤒 🤢 🤮 🥵 🥴 😵 🤠 🥳 🤓 🧐 😕 😮 🥺 😢 😤 😡 🤬 😈 👿 👻 👽 🤖 💩 😺 🙈 🙉 🙊',
  'Mains et gens': '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 👂 👀 👁️ 👅 👄 🧠 💋 👶 👦 👧 👨 👩 🧔 👴 👵 👮 🕵️ 💂 👷 🤴 👸 🦸 🦹 🧙 🧛 🧟 💃 🕺 🏃 🚶 🧘',
  'Amour et fête': '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💌 💍 💐 🌹 🎁 🎂 🍾 🥂 🎈 🎉 🎊 🪩 🎆 🎇 ✨ 🎄 🎃 🎅 🕯️',
  'Animaux et nature': '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦅 🦉 🐺 🐴 🦄 🐝 🦋 🐢 🐍 🐙 🦀 🐠 🐬 🐳 🦈 🐘 🐐 🌵 🌴 🌲 🍀 🌸 🌻 🌈 ☀️ 🌙 ⭐ ☁️ ⛈️ ❄️ 🌊 🔥 🌍',
  'Nourriture': '🍏 🍎 🍌 🍉 🍇 🍓 🍒 🍑 🥭 🍍 🥥 🥑 🍅 🌶️ 🌽 🥕 🍞 🥐 🥖 🧀 🥚 🥞 🥓 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🍝 🍜 🍣 🍤 🍚 🍦 🍩 🍪 🍫 🍭 🍿 ☕ 🧋 🥤 🍺 🍷',
  'Sport et jeux': '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥊 🥋 ⛳ 🏹 🎣 🛹 ⛷️ 🏂 🏋️ 🚴 🏆 🥇 🥈 🥉 🏅 🎮 🕹️ 🎲 ♟️ 🎯 🎳 🎤 🎧 🎸 🥁 🎹 🎨 🎬',
  'Objets et voyages': '📱 💻 ⌚ 📷 🎥 📺 🔋 💡 🔦 💰 💸 💳 💎 🔑 🔒 🔨 ⚙️ 🧨 💣 🔪 🛡️ ⏰ ⏳ 📌 📍 📎 ✂️ 📚 ✏️ 📈 📉 🚗 🏎️ 🚓 🚑 🚕 🏍️ 🚲 ✈️ 🚁 🚀 🛸 ⛵ 🗼 🗽 🏠 🏰 🏝️ 🏔️',
  'Symboles': '✅ ❌ ⭕ 🚫 ⛔ ❗ ❓ ‼️ ⁉️ 💯 🔞 ⚠️ ♻️ 🆕 🆓 🆒 🆘 🔝 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🔺 🔻 ➡️ ⬅️ ⬆️ ⬇️ ↗️ 🔄 ➕ ➖ ✖️ ♾️ 🎵 🎶 🔔 🔕 💬 💭 🗯️ 💤 ⏩ ⏪ ⏯️ #️⃣ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣',
};
let famEmoji = 'Les plus utilisés', famSticker = FAMILLES[0];
const CALME = matchMedia('(prefers-reduced-motion: reduce)');
/** Les stickers d'une famille, qui bougent dans leur vignette. */
export const LISTE_STICKERS = [...STICKERS.values()].map((s) => [s.cle, s.nom, s.famille, `${s.texte ?? ''} ${s.emoji ? sensEmoji(s.emoji) : ''}`]), LISTE_FORMES = Object.entries(FORMES_LIBRES).map(([k, f]) => [k, f.nom, 'Flèches']);
export function grilleStickers(app, cles) {
  const L = cles.map((k) => STICKERS.get(k)).filter(Boolean), cote = Math.round(84 * Math.min(2, devicePixelRatio || 1)), debut = performance.now();
  const cartes = L.map((s) => { const toile = h('canvas', { width: 2, height: 2 }), b = h('button', { type: 'button', 'aria-label': s.nom, title: s.nom, onclick: () => { const [l, k] = app.dimensionsApercu(); app.ajouterCalque('autocollant', { ...TEXTE_BASE, ombre: 0, ...calqueSticker(s.cle, l, k) }, s.modele === 'rebours' ? 3 : undefined); if (s.texte) app.panneau('sticker'); } }, toile); if (s.police) chargerPolice(s.police); chargerSticker(s.cle, true); return { s, toile, b, c: { sticker: s.cle, taille: 1, police: s.police } }; });
  const z = h('div.stickers', {}, cartes.map((x) => tuile(x.b, 'stickers', x.s.cle, x.s.nom))); let vu = 0;
  const dessiner = (t) => { const cadre = z.parentElement?.getBoundingClientRect(); for (const x of cartes) { const r = x.b.getBoundingClientRect(); if (cadre && (r.bottom < cadre.top - 40 || r.top > Math.min(cadre.bottom, innerHeight) + 40)) continue; const { s } = x; dessinerSticker(x.c, cote, s.code ? { t: s.boucle ? Math.floor(((t % s.boucle) / s.boucle) * 36) : 0 } : { t: CALME.matches ? 1.6 : t % 4.5, d: 4.5, r: 1 }, x.toile, true); } };
  const tourner = (n) => { if (!z.isConnected) { if (vu) return; } else { vu = 1; if (!assoupi()) dessiner((performance.now() - debut) / 1000 + 0.9); if (CALME.matches && n - debut > 3000) return; } setTimeout(() => requestAnimationFrame(tourner), assoupi() ? 300 : app.lecture ? 225 : 52); };
  requestAnimationFrame(tourner); return z;
}
const TOUS_EMOJIS = [...new Set(Object.values(EMOJIS).flatMap((l) => l.split(' ')))].map((e) => [e, e, '', sensEmoji(e)]);
export const boutonsEmojis = (app, l) => h('div.emojis', {}, l.map((e) => h('button', { type: 'button', 'aria-label': e, onclick: () => app.ajouterCalque('autocollant', { ...TEXTE_BASE, texte: e, taille: 0.28, ombre: 0, animE: { nom: 'rebond', duree: 0.5 } }) }, e)));
export const boutonsFormes = (app, l) => grille(l, undefined, (k) => { app.ajouterCalque('autocollant', { ...TEXTE_BASE, texte: FORMES_LIBRES[k].nom, forme: k, taille: 0.45, couleur: '#ff3b30', contour: '#ffffff', ombre: 0.6, ...(FORMES_LIBRES[k].plein ? { animE: { nom: 'rebond', duree: 0.5 } } : { animE: { nom: 'machine', duree: 0.6 } }) }); app.panneau('forme'); }, (k) => vignetteForme(k), 'formes-libres', 'formes');
export const emojisTrouves = (q) => chercher(q, TOUS_EMOJIS).map(([e]) => e);
export const autocollants = {
  titre: 'Stickers', corps: (app) => {
    const z = h('div.zone-stickers'), emojis = () => { const g = h('div'), montrer = (f) => { famEmoji = f; g.replaceChildren(boutonsEmojis(app, EMOJIS[f].split(' '))); }; montrer(famEmoji); return [familles(Object.keys(EMOJIS), famEmoji, montrer), g]; };
    const poser = (s, f, e, vide) => z.replaceChildren(...(s.length || f.length || e.length ? [s.length && grilleStickers(app, s.map(([k]) => k)), f.length && boutonsFormes(app, f), e.length && boutonsEmojis(app, e)].filter(Boolean) : [h('p.aide', {}, vide)]));
    const montrer = (f) => { famSticker = f; if (f === 'Émojis') z.replaceChildren(...emojis()); else if (f === 'Flèches') poser([], LISTE_FORMES, []); else if (f === 'Favoris') poser(favorisParmi('stickers', LISTE_STICKERS), favorisParmi('formes', LISTE_FORMES), [], VIDE); else poser(LISTE_STICKERS.filter((x) => x[2] === f), [], []); }; montrer(famSticker);
    return [familles([...FAMILLES, 'Flèches', 'Émojis'], famSticker, montrer, (q) => poser(chercher(q, LISTE_STICKERS), chercher(q, LISTE_FORMES), emojisTrouves(q), RIEN)), z, h('p.aide', {}, 'Touche un sticker pour le poser, puis déplace-le sur l’image. Son texte et ses couleurs se changent. Pour une image à toi, utilise « Par-dessus ».')]; },
};
/** Réglages du sticker choisi. */
export const sticker = {
  titre: 'Sticker', corps: (app) => {
    const c = app.clip, s = STICKERS.get(c.sticker); if (!s) return [h('p.aide', {}, 'Ce sticker n’existe plus dans cette version.')]; const vif = () => app.rendreBientot(), fin = () => app.change();
    const z = s.texte && h('textarea', { rows: Math.min(4, Math.max(2, s.texte.split('\n').length)), 'aria-label': 'Texte du sticker', oninput: () => { c.texte = z.value; vif(); }, onchange: fin }); if (z) z.value = c.texte;
    const teintes = (s.couleurs ?? []).map((v, i) => couleur(['Couleur', 'Deuxième couleur', 'Troisième couleur'][i], c.couleurs?.[i] ?? v, (n) => { c.couleurs = s.couleurs.map((d, j) => (j === i ? n : c.couleurs?.[j] ?? d)); vif(); }, fin));
    return [z, z && h('p.aide', {}, LIGNES[s.modele] ? `Une ligne pour chaque partie. ${LIGNES[s.modele]}.` : 'Écris ce que tu veux. Entrée pour aller à la ligne.'), teintes,
      curseur('Taille', { min: 0.05, max: 2, valeur: c.taille, defaut: s.taille, change: (v) => { c.taille = v; vif(); }, fin }),
      !(s.code && !s.boucle) && [curseur('Vitesse du mouvement', { min: 0.25, max: 3, valeur: c.allure ?? 1, defaut: 1, lire: (v) => `${v.toFixed(2).replace('.', ',')}×`, change: (v) => { c.allure = v; vif(); }, fin }), interrupteur('Figer le mouvement', !!c.fige, (v) => { c.fige = v; fin(); })],
      h('div.actions', {}, bouton('Autres stickers', () => { famSticker = s.famille; app.panneau('autocollants'); }, { ic: 'autocollant' }), bouton('Animation d’entrée', () => app.panneau('animations'), { classe: 'discret', ic: 'animations' }))]; },
};
const vignetteForme = (k) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), f = FORMES_LIBRES[k]; s.setAttribute('viewBox', '-.56 -.56 1.12 1.12'); s.innerHTML = `<path d="${f.d}" ${f.plein ? 'fill="currentColor"' : `fill="none" stroke="currentColor" stroke-width="${f.e}" stroke-linecap="round" stroke-linejoin="round"`}/>`; return s; };
export const forme = {
  titre: 'Forme', corps: (app) => { const c = app.clip, vif = () => app.rendreBientot(), fin = () => app.change(), s = (nom, k, min, max, defaut) => curseur(nom, { min, max, valeur: c[k] ?? defaut, defaut, change: (v) => { c[k] = v; vif(); }, fin });
    return [couleur('Couleur', c.couleur, (v) => { c.couleur = v; vif(); }, fin), !FORMES_LIBRES[c.forme]?.plein && s('Épaisseur du trait', 'trait', 0.3, 2.5, 1), s('Contour', 'epaisseur', 0, 0.3, 0), c.epaisseur > 0 && couleur('Couleur du contour', c.contour, (v) => { c.contour = v; vif(); }, fin), s('Ombre', 'ombre', 0, 2, 0.6), s('Lueur', 'lueur', 0, 1, 0),
      !FORMES_LIBRES[c.forme]?.plein && interrupteur('Se dessine toute seule', c.animE?.nom === 'machine', (v) => { c.animE = v ? { nom: 'machine', duree: 0.6 } : null; fin(); app.panneau('forme'); }),
      grille(LISTE_FORMES, c.forme, (k) => { c.forme = k; c.texte = FORMES_LIBRES[k].nom; fin(); app.panneau('forme'); }, (k) => vignetteForme(k), 'formes-libres')]; },
};
