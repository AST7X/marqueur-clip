// Petites briques d'interface.
import { ICONES } from './icones.js';
import { naitre, lancer } from './elan.js';

export const TACTILE = matchMedia('(pointer: coarse)').matches;
export const SAFARI = /AppleWebKit/.test(navigator.userAgent) && !/Chrom|Edg/.test(navigator.userAgent);
export const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const insecable = (x) => x.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');
/** h('div.classe', { attributs, onclick }, ...enfants) */
export function h(sel, attrs = {}, ...enfants) {
  const [tag, ...cl] = sel.split('.'), e = document.createElement(tag || 'div');
  if (cl.length) e.className = cl.join(' ');
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  // Dans les phrases, la ponctuation double ne passe jamais seule à la ligne
  const phrase = (x) => (typeof x === 'string' && (tag === 'p' || tag === 'small') ? insecable(x) : x);
  e.append(...enfants.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false).map(phrase));
  return e;
}
export function icone(nom) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 256 256'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONES[nom] ?? '';
  return s;
}
export const bouton = (texte, onclick, { ic, classe = '', ...a } = {}) => h(`button${classe ? `.${classe}` : ''}`, { type: 'button', onclick, ...a }, ic && icone(ic), h('span', {}, texte));

/** Curseur avec valeur lisible. Double-clic sur le nom : valeur d'origine. */
export function curseur(nom, { min, max, pas = 0.01, valeur, defaut, lire = (v) => Math.round(v * 100), change, fin }) {
  const v = h('output', {}, String(lire(valeur)));
  const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(pas), 'aria-label': nom, value: String(valeur),
    oninput: () => { v.textContent = lire(+i.value); teinte(); change(+i.value); }, onchange: () => fin?.() });
  const teinte = () => { const p = (x) => ((x - min) / (max - min)) * 100, a = p(borne(defaut ?? min)), b = p(+i.value); i.style.setProperty('--g', `${Math.min(a, b)}%`); i.style.setProperty('--d', `${Math.max(a, b)}%`); };
  const borne = (x) => Math.min(max, Math.max(min, x));
  teinte();
  const e = h('label.curseur', {}, h('span', { title: 'Double-clic : valeur d’origine', ondblclick: () => { if (defaut === undefined) return; i.value = defaut; i.dispatchEvent(new Event('input')); fin?.(); } }, nom), i, v);
  return e;
}
export function interrupteur(nom, valeur, change, aide) {
  const i = h('input', { type: 'checkbox', role: 'switch', checked: valeur, onchange: () => change(i.checked) });
  return h('label.interrupteur', {}, h('span', {}, nom, aide && h('small', {}, aide)), i);
}
/** Rangée de choix exclusifs : options = [[valeur, texte, sousTexte?]] */
export function choix(options, valeur, change, { classe = '' } = {}) {
  const d = h(`div.choix${classe ? `.${classe}` : ''}`, { role: 'group' });
  for (const [v, t, s] of options) d.append(h('button', { type: 'button', 'aria-pressed': String(v === valeur), onclick: (e) => { for (const b of d.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); change(v); } }, h('span', {}, t), s && h('small', {}, s)));
  return d;
}
const NUANCES = ['#ffffff', '#000000', '#ff3b30', '#ff7a1a', '#ffc21a', '#ffe94a', '#8ee04e', '#22c55e', '#1fd6c1', '#33b8ff', '#2f6bff', '#7a4dff', '#c04bff', '#ff4fb0', '#ff9ac8', '#a0683c', '#8a8a8a', '#e8dcc8'];
/** Couleur : une rangée de nuances toutes prêtes, et le choix libre au bout. */
export function couleur(nom, valeur, change, fin) {
  const libre = h('input', { type: 'color', value: (valeur ?? '#ffffff').slice(0, 7), 'aria-label': `${nom}, autre couleur`, oninput: () => { marquer(libre.value); change(libre.value); }, onchange: () => fin?.() });
  const rang = h('div.nuances', { role: 'group', 'aria-label': nom }, h('span.libre', {}, libre), NUANCES.map((c) => h('button', { type: 'button', 'aria-label': c, 'data-c': c, style: `--c:${c}`, onclick: () => { libre.value = c; marquer(c); change(c); fin?.(); } })));
  const marquer = (v) => { for (const b of rang.querySelectorAll('button')) b.classList.toggle('choisie', b.dataset.c === v); }; marquer(valeur);
  return h('div.couleur', {}, h('span', {}, nom), rang);
}
const ouverts = new Set();
/** Bloc repliable qui se souvient de son état. */
export function bloc(titre, contenu, { cle = titre, ouvert = false, actif = false } = {}) {
  const d = h('details.bloc', { open: ouvert || ouverts.has(cle), ontoggle: () => (d.open ? ouverts.add(cle) : ouverts.delete(cle)) }, h(`summary${actif ? '.actif' : ''}`, {}, titre), h('div', {}, contenu)); return d;
}
/** Boutons ronds à bascule : [[actif, icone, nom, fait]]. */
export const bascules = (l) => h('div.bascules', { role: 'group' }, l.map(([actif, ic, nom, fait]) => h('button', { type: 'button', 'aria-pressed': String(!!actif), 'aria-label': nom, title: nom, onclick: fait }, typeof ic === 'string' && ICONES[ic] ? icone(ic) : h('span', {}, ic))));

const CALME = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
/** Petit mouvement qui montre ce qui vient de changer. Ne fait rien si l'appareil demande moins d'animations. */
export const bouger = (e, images, duree = 240) => { if (!e || CALME?.matches || !e.animate) return null; return e.animate(images, { duration: duree, easing: 'cubic-bezier(.2,.8,.25,1)' }); };
/** Fait f(), puis fait glisser e de sa place d'avant à sa nouvelle place. */
export function glisserVers(e, f, duree = 260) {
  const a = e.getBoundingClientRect(); f(); const b = e.getBoundingClientRect(); if (!a.width || !b.width || (Math.abs(a.width - b.width) < 2 && Math.abs(a.top - b.top) < 2)) return;
  bouger(e, [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})` }, { transform: 'none' }], duree);
}

/** Pile des tâches en cours (analyse, création de la vidéo), en haut de l'écran. */
export const pile = () => document.querySelector('.taches') ?? document.body.appendChild(h('div.taches'));

let minuteur;
export function message(texte, { erreur = false, action, duree } = {}) {
  const m = document.querySelector('#message');
  m.replaceChildren(h('span', {}, insecable(texte)), action ? h('button', { type: 'button', onclick: () => { action[1](); m.hidden = true; } }, action[0]) : '');
  m.classList.toggle('erreur', erreur); if (m.hidden) { m.hidden = false; lancer(m, [{ opacity: 0, transform: 'translateY(-26px) scale(.9)' }, { opacity: 1, offset: 0.3 }, { opacity: 1, transform: 'none' }]); }
  clearTimeout(minuteur); minuteur = setTimeout(() => { const x = bouger(m, [{ opacity: 1 }, { opacity: 0 }], 160); if (x) x.onfinish = () => { m.hidden = true; }; else m.hidden = true; }, duree ?? (erreur ? 9000 : 3500));
}
const TRAITS = [['M256 438L196 265L263 103', 'a'], ['M256 438L265 258L292 72', 'a'], ['M256 438L334 265L321 103', 'a'], ['M256 438L127 272L234 134', 'i'], ['M256 438L403 272L350 134', 'i']];
const COEUR = [TRAITS[0], TRAITS[2]]; // flammes placées en travers : vu de côté, le logo reste plein
const dessin = (etat, l = TRAITS) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '96 56 330 400'); s.setAttribute('class', etat); s.innerHTML = l.map(([d, t]) => `<path class="${t}" d="${d}"/>`).join(''); return s; };
/** Le même, tout petit et plat : une seule couche à faire tourner, pour une pastille qui reste longtemps à l'écran. */
export function logoPlat() { const e = h('div.logo-plat', { 'aria-hidden': 'true' }, dessin('eteint'), dessin('allume')); e.niveau = (v) => e.style.setProperty('--v', v); return e; }
/** Logo en relief qui tourne sur lui-même. Il s'allume du bas vers le haut : niveau(0 à 1), ou niveau(null) quand on ne sait pas où on en est. */
export function logoTournant(classe = '') {
  const n = 6, e = h(`div.logo-tournant${classe ? `.${classe}` : ''}`, { 'aria-hidden': 'true' }, h('div', {}, Array.from({ length: n }, (_, i) => h(`i${i % (n - 1) ? '.tranche' : ''}`, { style: `--z:${(i / (n - 1) - 0.5).toFixed(2)}` }, dessin('eteint'), dessin('allume'))), [-0.5, 0, 0.5].map((z) => h(`i.travers${z ? '' : '.tranche'}`, { style: `--z:${z}` }, dessin('eteint', COEUR), dessin('allume', COEUR)))));
  e.niveau = (v) => { e.classList.toggle('sans-fin', v === null); e.style.setProperty('--v', v ?? 1); }; e.niveau(0); return e;
}
/** Fenêtre de progression ; renvoie { avance, fermer, signal }. */
export function progression(titre, { annulable = true } = {}) {
  const ctl = new AbortController(), barre = h('progress', { max: 1, value: 0 }), detail = h('p', { 'aria-live': 'polite' }), logo = logoTournant('petit');
  const d = h('dialog.fenetre.petite.attente', { oncancel: (e) => { e.preventDefault(); } }, logo, h('h2', {}, titre), barre, detail, annulable && bouton('Annuler', () => ctl.abort(), { classe: 'discret' }));
  document.body.append(d); naitre(d);
  return { signal: ctl.signal, avance: (v, t) => { logo.niveau(v); if (v === null) barre.removeAttribute('value'); else barre.value = v; if (t) detail.textContent = t; }, fermer: () => { d.close(); d.remove(); } };
}
let ouvertA = -1e9;
/** Vrai pendant qu'on choisit un fichier. Certains téléphones ne disent pas quand on ferme la fenêtre sans rien choisir : au bout de deux minutes, on n'attend plus. */
export const choixOuvert = () => performance.now() - Math.max(ouvertA, globalThis.avance?.a ?? -1e9) < 120000;
export function choisirFichiers(accept, multiple = false) {
  ouvertA = performance.now(); return new Promise((ok) => {
    const i = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { ouvertA = -1e9; ok([...i.files]); i.remove(); }, oncancel: () => { ouvertA = -1e9; ok([]); i.remove(); } });
    document.body.append(i); i.click();
  });
}
export const reste = (s) => (s === null || s === undefined ? '' : s < 60 ? `encore ${Math.max(1, Math.round(s))} s` : s < 3600 ? `encore ${Math.round(s / 60)} min` : `encore ${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
/** Vrai dans le navigateur intégré à une autre appli (TikTok, Instagram…) : ce qu'on y garde n'est pas retrouvé dans Safari ou Chrome. */
export const integre = (ua) => /musical_ly|BytedanceWebview|TikTok|Instagram|FBAN|FBAV|Snapchat|Twitter|; wv\)/i.test(ua);
export const poids = (o) => (o > 1e9 ? `${(o / 1e9).toFixed(1).replace('.', ',')}\u00a0Go` : `${Math.max(1, Math.round(o / 1e6))}\u00a0Mo`);
export function enregistrerFichier(f, nom) {
  const u = URL.createObjectURL(f); h('a', { href: u, download: nom.replace(/[\\/:*?"<>|]+/g, ' ').trim() }).click(); setTimeout(() => URL.revokeObjectURL(u), 600000);
}
