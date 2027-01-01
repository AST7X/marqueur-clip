// « Mes modèles » : le style d'un montage, sans ses vidéos, gardé pour être remis sur un autre ou envoyé par lien. Aucun accès à la page ici : tout se teste sans navigateur.
import * as P from './projet.js';

export const VISUEL = ['filtre', 'reglages', 'etalon', 'rendu', 'effets', 'flouMouv', 'animE', 'animS', 'animB'];
/** Ce qui fait le style d'un texte ou d'un sticker. Son contenu, sa place et son horaire n'en font pas partie. */
const TEXTE = ['police', 'taille', 'aligne', 'espacement', 'interligne', 'majuscules', 'casse', 'gras', 'italique', 'souligne', 'barre', 'courbure', 'couleur', 'couleurs', 'degrade', 'contour', 'epaisseur', 'contour2', 'epaisseur2', 'ombre', 'ombreCouleur', 'ombreDist', 'ombreAngle', 'ombreOp', 'lueur', 'lueurCouleur', 'relief', 'reliefCouleur', 'reliefAngle', 'boite', 'boiteOp', 'boiteRond', 'boiteMarge', 'boiteBloc', 'bulle', 'effetTexte', 'modeMots', 'surligne', 'opacite', 'melange', 'trait', 'allure', 'fige', 'flouMouv', 'animE', 'animS', 'animB'];
const egal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null), copie = (x) => structuredClone(x);
/** Valeur la plus fréquente d'une liste. */
function courante(l) { const n = new Map(); for (const v of l) { const k = JSON.stringify(v ?? null), x = n.get(k) ?? { v, n: 0 }; x.n++; n.set(k, x); } return [...n.values()].sort((a, b) => b.n - a.n)[0]?.v ?? null; }

// ---------- Prendre le style d'un montage ----------
const film = (c) => (c.genre === 'video' || c.genre === 'image') && !c.marque, libre = (c) => !c.kill && !c.marque;
const partDe = (p, c) => P.dureeClip(c) / Math.max(0.1, P.dureeProjet(p));
/** Filtres et effets posés sur toute la vidéo. */
const surTout = (p, c) => c.genre === 'effet' && libre(c) && partDe(p, c) >= 0.6;
/** Pseudo, logo ou sticker qui reste à l'écran du début à la fin. */
const fixe = (p, c) => (c.genre === 'texte' || c.genre === 'autocollant') && libre(c) && !c.auto && !c.media && partDe(p, c) >= 0.8;
const styleTexte = (c, base) => Object.fromEntries(TEXTE.filter((k) => !egal(c[k], base[k])).map((k) => [k, copie(c[k] ?? null)]));
const etalonUtile = (z) => { if (!z) return null; const { lut, accord, ...e } = z, sert = Object.values(e.roues ?? {}).some((v) => v.some(Boolean)) || Object.values(e.courbes ?? {}).some(Boolean) || e.hsl?.some((v) => v.some(Boolean)) || e.isoler; return sert ? copie(e) : null; }; // une LUT est un fichier : elle ne voyage pas
const reglagesUtiles = (r) => { const s = Object.fromEntries(Object.entries(r ?? {}).filter(([, v]) => v)); return Object.keys(s).length ? s : null; };
/** Style d'un montage. base : réglages d'un texte tout neuf (TEXTE_BASE). */
export function extraire(p, neuf) {
  const base = P.nouveauClip('texte', neuf), s = {}, films = p.principale.filter(film), prendre = (k, f = (x) => x) => f(courante(films.map((c) => c[k]))); if (p.format !== 'original') Object.assign(s, { format: p.format, fond: { type: p.fond.type, couleur: p.fond.couleur } }); if (p.finition > 0) s.finition = p.finition;
  const clip = { filtre: prendre('filtre'), reglages: prendre('reglages', reglagesUtiles), etalon: prendre('etalon', etalonUtile), rendu: prendre('rendu'), effets: prendre('effets', (l) => (l?.length ? l : null)), flouMouv: prendre('flouMouv'), animE: prendre('animE'), animS: prendre('animS'), animB: prendre('animB') }; for (const k of VISUEL) if (clip[k]) (s.clip ??= {})[k] = copie(clip[k]);
  const effets = p.calques.filter((c) => surTout(p, c)).map((c) => ({ nom: c.nom, filtre: c.filtre, effets: c.effets?.length ? c.effets : null, reglages: reglagesUtiles(c.reglages), etalon: etalonUtile(c.etalon), opacite: c.opacite === 1 ? null : c.opacite })).map((x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v))).filter((x) => x.filtre || x.effets || x.reglages || x.etalon); if (effets.length) s.effets = copie(effets.slice(0, 6));
  const coupes = p.principale.filter((c, i) => film(c) && p.principale[i + 1] && film(p.principale[i + 1])).map((c) => c.transition && { nom: c.transition.nom, duree: c.transition.duree }); if (coupes.some(Boolean)) s.transitions = coupes.slice(0, 12);
  const textes = p.calques.filter((c) => c.genre === 'texte' && libre(c) && !c.auto && !fixe(p, c)), autos = p.calques.filter((c) => c.genre === 'texte' && c.auto), un = (l) => courante(l.map((c) => styleTexte(c, base)));
  const t = textes.length ? un(textes) : p.styles?.texte, a = autos.length ? { ...un(autos), y: autos[0].y } : p.styles?.auto; if (t && Object.keys(t).length) s.texte = copie(t); if (a) s.auto = copie(a);
  const fixes = p.calques.filter((c) => fixe(p, c)).map((c) => ({ genre: c.genre, texte: c.texte, x: c.x, y: c.y, rot: c.rot, echelle: c.echelle, ...(c.sticker && { sticker: c.sticker }), ...(c.forme && { forme: c.forme }), style: styleTexte(c, base) })); if (fixes.length) s.fixes = fixes.slice(0, 6);
  const kills = p.kills ?? p.styles?.kills; if (kills?.ambiance) s.kills = { ambiance: kills.ambiance, compteur: !!kills.compteur }; if (p.marque?.intro || p.marque?.fin) s.marque = { ...(p.marque.intro && { intro: p.marque.intro }), ...(p.marque.fin && { fin: p.marque.fin }) };
  const k = films.find((c) => c.camera)?.camera; if (k) s.facecam = { place: k.place, part: k.part, zoom: k.zoom }; return s;
}
/** Vrai s'il n'y a rien à garder : juste un format, ou rien du tout. */
export const vide = (s) => !Object.keys(s).some((k) => k !== 'format' && k !== 'fond');

// ---------- Remettre un style ----------
/** Première partie : tout ce qui ne change pas la durée du montage. L'ancien style est remplacé, pas mélangé. */
export function appliquer(p, s, neuf) {
  const base = P.nouveauClip('texte', neuf);
  if (s.format) { P.changerFormat(p, s.format); if (s.fond) Object.assign(p.fond, s.fond, { choisi: s.fond.type !== 'remplir' }); } p.finition = s.finition ?? 0;
  for (const c of p.principale.filter(film)) { Object.assign(c, { filtre: null, etalon: null, rendu: null, effets: [], flouMouv: null, animE: null, animS: null, animB: null, ...copie(s.clip ?? {}), reglages: { ...P.REGLAGES_NEUTRES, ...s.clip?.reglages } }); for (const k of ['animE', 'animS']) if (c[k]) c[k].duree = Math.min(c[k].duree, P.dureeClip(c) / 2); }
  p.calques = p.calques.filter((c) => !c.modele && !surTout(p, c) && !(fixe(p, c) && s.fixes?.some((x) => x.genre === c.genre && x.texte === c.texte && x.sticker === c.sticker)));
  if (s.transitions) p.principale.filter((c, i) => film(c) && p.principale[i + 1] && film(p.principale[i + 1])).forEach((c, i) => { c.transition = copie(s.transitions[i % s.transitions.length]); });
  const habiller = (c, st) => { const { taille } = c; for (const k of TEXTE) { const v = st[k] ?? base[k]; if (v === undefined) delete c[k]; else c[k] = copie(v); } if (!c.auto && taille !== base.taille) c.taille = taille; if (c.auto && st.y !== undefined) c.y = st.y; for (const k of ['animE', 'animS']) if (c[k]) c[k].duree = Math.min(c[k].duree, P.dureeClip(c) / 2); };
  for (const c of p.calques) if (c.genre === 'texte' && libre(c) && !fixe(p, c)) { const st = c.auto ? s.auto : s.texte; if (st) habiller(c, st); }
  p.styles = { ...(s.texte && { texte: copie(s.texte) }), ...(s.auto && { auto: copie(s.auto) }), ...(s.kills && { kills: { ...s.kills } }) }; // pour les textes, les sous-titres et les kills ajoutés ensuite
  return P.enchainer(p);
}
/** Seconde partie, une fois la durée connue : ce qui couvre toute la vidéo. */
export function couvrir(p, s, neuf) {
  const a = Math.max(1, P.dureeProjet(p)); for (const x of s.effets ?? []) p.calques.push(P.nouveauClip('effet', { ...copie(x), effets: copie(x.effets ?? []), filtre: copie(x.filtre ?? null), reglages: { ...P.REGLAGES_NEUTRES, ...x.reglages }, debut: 0, a, modele: true }));
  for (const { genre, style, ...x } of s.fixes ?? []) p.calques.push(P.nouveauClip(genre, { ...neuf, ...copie(style), ...copie(x), debut: 0, a, modele: true })); return p;
}

// ---------- Dire ce qu'il y a dedans ----------
/** Petite liste lisible. noms : { filtre, effet, transition, rendu, ambiance, intro, fin, police } → nom affiché. */
export function resume(s, noms) {
  const filtre = s.clip?.filtre?.nom ?? s.effets?.find((x) => x.filtre)?.filtre.nom, effet = [...(s.clip?.effets ?? []), ...(s.effets ?? []).flatMap((x) => x.effets ?? [])][0]?.nom, tr = s.transitions?.find(Boolean)?.nom, police = s.texte?.police ?? s.auto?.police ?? s.fixes?.find((x) => x.style.police)?.style.police;
  return [s.format, s.facecam && 'facecam', s.clip?.rendu && (noms.rendu(s.clip.rendu) ? `DLSS ${noms.rendu(s.clip.rendu)}` : 'Style DLSS 5'), s.finition && 'Style TikTok', filtre && `filtre ${noms.filtre(filtre)}`, !filtre && (s.clip?.reglages || s.clip?.etalon || s.effets?.some((x) => x.reglages || x.etalon)) && 'couleurs', effet && `effet ${noms.effet(effet)}`, tr && `transition ${noms.transition(tr)}`, police ? `police ${noms.police(police)}` : (s.texte || s.auto) && 'textes', s.clip?.flouMouv && 'flou de mouvement', s.kills && `kills ${noms.ambiance(s.kills.ambiance)}`, s.marque?.intro && `intro ${noms.intro(s.marque.intro)}`, s.marque?.fin && `fin ${noms.fin(s.marque.fin)}`, s.fixes && (s.fixes.some((x) => x.genre === 'autocollant') ? 'sticker à l’écran' : 'texte à l’écran')].filter(Boolean);
}

// ---------- Lien ----------
const versTexte = (o) => { let s = ''; for (const x of o) s += String.fromCharCode(x); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''); };
const versOctets = (t) => Uint8Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
/** Modèle à envoyer, en une suite de lettres. Les textes écrits par la personne (son pseudo à l'écran, par exemple) n'en font jamais partie. */
export async function coder({ nom, s }) {
  const { fixes, ...reste } = s, l = (fixes ?? []).filter((x) => x.genre === 'autocollant').map(({ texte, ...x }) => (x.sticker || x.forme ? x : { ...x, texte })), r = new Blob([JSON.stringify({ n: nom, s: { ...reste, ...(l.length && { fixes: l }) } }, (k, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : typeof v === 'string' && v.startsWith('perso-') ? undefined : v))]).stream().pipeThrough(new CompressionStream('deflate-raw')); return versTexte(new Uint8Array(await new Response(r).arrayBuffer()));
}
/** Relit un modèle reçu. Renvoie { nom, s } après contrôle, ou null si le lien est abîmé. */
export async function decoder(texte, connus) {
  if (!/^[\w-]{4,16000}$/.test(texte)) return null; try {
    const l = new Blob([versOctets(texte)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), m = []; let n = 0; for (;;) { const { done, value } = await l.read(); if (done) break; if ((n += value.length) > 200000) { l.cancel().catch(() => {}); return null; } m.push(value); }
    const x = JSON.parse(await new Blob(m).text()), s = controler(x?.s, connus); return vide(s) ? null : { nom: nomPropre(x.n), s };
  } catch { return null; }
}
export const nomPropre = (n) => (typeof n === 'string' ? [...n.normalize().replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').trim()].slice(0, 32).join('').trim() : '') || 'Modèle';

// Contrôle de ce qui vient d'un lien : on ne garde que ce que Braise connaît, avec des valeurs possibles. Tout le reste est ignoré.
const objet = (x) => x !== null && typeof x === 'object' && !Array.isArray(x), N = (min, max) => (v) => (typeof v === 'number' && Number.isFinite(v) ? P.borner(v, min, max) : undefined), B = (v) => (typeof v === 'boolean' ? v : undefined), C = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(v) ? v : undefined), U = (l) => { const e = l instanceof Set ? l : new Set(l); return (v) => (typeof v === 'string' && e.has(v) ? v : undefined); }, rien = (f) => (v) => (v === null ? null : f(v));
/** Objet dont chaque champ a son contrôle. exige : champs sans lesquels il ne vaut rien. */
const O = (champs, exige = []) => (v) => { if (!objet(v)) return undefined; const r = {}; for (const [k, f] of Object.entries(champs)) if (Object.hasOwn(v, k)) { const x = f(v[k]); if (x !== undefined) r[k] = x; } return exige.some((k) => r[k] === undefined || r[k] === null) || !Object.keys(r).length ? undefined : r; };
const L = (f, max, min = 0) => (v) => { if (!Array.isArray(v)) return undefined; const r = v.slice(0, max).map(f).filter((x) => x !== undefined); return r.length < min ? undefined : r; };
/** connus : listes de noms { formats, filtres, effets, transitions, polices, bulles, animations, boucles, ambiances, intros, fins, stickers, formes, effetsTexte }. */
export function controler(s, connus) {
  const u = N(0, 1), pm = N(-1, 1), v3 = L(pm, 3, 3), points = rien(L(L(u, 2, 2), 12, 2)), anim = (noms) => O({ nom: U(noms), duree: N(0.05, 6) }, ['nom', 'duree']), nomme = (noms) => O({ nom: U(noms), force: N(0, 1) }, ['nom', 'force']);
  const reglages = O(Object.fromEntries(Object.keys(P.REGLAGES_NEUTRES).map((k) => [k, pm]))), etalon = O({ roues: O({ ombres: v3, moyens: v3, hautes: v3, tout: v3 }, ['ombres', 'moyens', 'hautes', 'tout']), courbes: O({ m: points, r: points, v: points, b: points }), hsl: rien(L(v3, 8, 8)), isoler: rien(O({ couleur: C, tolerance: u, douceur: u, gris: B, voir: B, inverse: B, teinte: pm, saturation: pm, exposition: pm, temperature: pm }, ['couleur', 'tolerance', 'douceur'])) }, ['roues', 'courbes']);
  const flouMouv = O({ force: u, trainee: u, image: B, gestes: B }, ['force']), rendu = O({ ...Object.fromEntries(['details', 'lumiere', 'peinture', 'couleurs', 'eclat', 'contours', 'hdr', 'reel', 'photo', 'matiere', 'brume', 'ambiance', 'fidele'].map((k) => [k, u])), agrandir: B, cadres: B }, ['details', 'lumiere']), effets = L(nomme(connus.effets), 4), filtre = nomme(connus.filtres), animes = { animE: rien(anim(connus.animations)), animS: rien(anim(connus.animations)), animB: rien(anim(connus.boucles)) };
  const texte = O({
    police: U(connus.polices), aligne: U(['left', 'center', 'right']), modeMots: U(['couleur', 'fond', 'pop', 'dit', 'apparait', 'un', 'aucun']), casse: rien(U(['min', 'cap'])), effetTexte: rien(U(connus.effetsTexte)), taille: N(0.01, 1.5), epaisseur: u, epaisseur2: u, ombre: N(0, 3), ombreDist: rien(u), ombreAngle: N(0, 360), ombreOp: u, lueur: N(0, 2), relief: u, reliefAngle: N(0, 360), boiteOp: u, boiteRond: u, boiteMarge: N(0, 2), espacement: N(-0.2, 1), interligne: N(0.5, 3), courbure: pm, opacite: u, trait: N(0.1, 5), y: pm, allure: N(0.1, 5),
    couleur: C, contour: C, contour2: C, surligne: C, ombreCouleur: rien(C), lueurCouleur: C, reliefCouleur: C, boite: rien(C), couleurs: L(C, 3, 1), majuscules: B, gras: B, italique: B, souligne: B, barre: B, boiteBloc: B, fige: B,
    degrade: rien(O({ angle: N(0, 360), couleurs: L(C, 8, 2) }, ['angle', 'couleurs'])), bulle: rien(O({ forme: U(connus.bulles), couleur: C, bord: C }, ['forme'])), melange: U(connus.fusions), flouMouv: rien(flouMouv), ...animes,
  }), emoji = (v) => (typeof v === 'string' && v.length < 24 && /^[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u.test(v) ? v : undefined);
  const r = O({
    format: U(connus.formats), fond: O({ type: U(['couleur', 'flou', 'remplir']), couleur: C }, ['type', 'couleur']), finition: u, clip: O({ filtre, reglages, etalon, rendu, effets, flouMouv, animE: animes.animE, animS: animes.animS, animB: animes.animB }),
    effets: L(O({ nom: U([...connus.nomsEffets, 'Couleurs']), filtre, effets, reglages, etalon, opacite: u }), 6, 1), transitions: L(rien(O({ nom: U(connus.transitions), duree: N(0.1, 3) }, ['nom', 'duree'])), 12, 1), texte, auto: texte,
    fixes: L((x) => { const y = O({ genre: U(['autocollant']), x: pm, y: pm, rot: N(-360, 360), echelle: N(0.05, 5), sticker: U(connus.stickers), forme: U(connus.formes), texte: emoji }, ['genre'])(x); if (!y) return undefined; const q = y.sticker ? connus.texteSticker(y.sticker) : y.forme ? y.forme : y.texte; return q ? { ...y, texte: q, style: texte(x.style) ?? {} } : undefined; }, 6, 1),
    kills: O({ ambiance: U(connus.ambiances), compteur: B }, ['ambiance']), marque: O({ intro: U(connus.intros), fin: U(connus.fins) }), facecam: O({ place: U(['haut', 'bas', 'dessus']), part: N(0.12, 0.6), zoom: N(1, 2.5) }, ['place', 'part', 'zoom']),
  })(s) ?? {}; return r;
}

// ---------- Garder ----------
const CLE = 'braise-modeles', MAX = 40;
export const lire = () => { try { const l = JSON.parse(localStorage.getItem(CLE)); return Array.isArray(l) ? l.filter((x) => objet(x) && objet(x.s) && typeof x.nom === 'string') : []; } catch { return []; } };
const ecrire = (l) => { try { localStorage.setItem(CLE, JSON.stringify(l)); return true; } catch { return false; } };
/** Garde un modèle, en tête de liste. Le même nom remplace l'ancien. Renvoie faux si l'appareil n'a plus de place. */
export const garder = (m) => ecrire([m, ...lire().filter((x) => x.nom !== m.nom)].slice(0, MAX));
export const oublier = (nom) => ecrire(lire().filter((x) => x.nom !== nom));
/** Nom libre : « Mon style », puis « Mon style 2 »… */
export const nomLibre = (debut = 'Mon style') => { const pris = new Set(lire().map((x) => x.nom)); let n = debut; for (let i = 2; pris.has(n); i++) n = `${debut} ${i}`; return n; };
