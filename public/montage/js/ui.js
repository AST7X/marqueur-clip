// Petites briques d'interface.
import { ICONES } from './icones.js';

export const TACTILE = matchMedia('(pointer: coarse)').matches;
export const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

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
  e.append(...enfants.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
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
export const couleur = (nom, valeur, change, fin) => h('label.couleur', {}, h('span', {}, nom), h('input', { type: 'color', value: valeur, oninput: (e) => change(e.target.value), onchange: () => fin?.() }));

let minuteur;
export function message(texte, { erreur = false, action } = {}) {
  const m = document.querySelector('#message');
  m.replaceChildren(h('span', {}, texte), action ? h('button', { type: 'button', onclick: () => { action[1](); m.hidden = true; } }, action[0]) : '');
  m.classList.toggle('erreur', erreur); m.hidden = false;
  clearTimeout(minuteur); minuteur = setTimeout(() => { m.hidden = true; }, erreur ? 9000 : 3500);
}
/** Fenêtre de progression ; renvoie { avance, fermer, signal }. */
export function progression(titre, { annulable = true } = {}) {
  const ctl = new AbortController(), barre = h('progress', { max: 1, value: 0 }), detail = h('p', { 'aria-live': 'polite' });
  const d = h('dialog.fenetre.petite', { oncancel: (e) => { e.preventDefault(); } }, h('h2', {}, titre), barre, detail, annulable && bouton('Annuler', () => ctl.abort(), { classe: 'discret' }));
  document.body.append(d); d.showModal();
  return { signal: ctl.signal, avance: (v, t) => { if (v === null) barre.removeAttribute('value'); else barre.value = v; if (t) detail.textContent = t; }, fermer: () => { d.close(); d.remove(); } };
}
export function choisirFichiers(accept, multiple = false) {
  return new Promise((ok) => {
    const i = h('input', { type: 'file', accept, multiple, hidden: true, onchange: () => { ok([...i.files]); i.remove(); }, oncancel: () => { ok([]); i.remove(); } });
    document.body.append(i); i.click();
  });
}
export const reste = (s) => (s === null || s === undefined ? '' : s < 60 ? `encore ${Math.max(1, Math.round(s))} s` : s < 3600 ? `encore ${Math.round(s / 60)} min` : `encore ${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);
export const poids = (o) => (o > 1e9 ? `${(o / 1e9).toFixed(1).replace('.', ',')} Go` : `${Math.max(1, Math.round(o / 1e6))} Mo`);
export function enregistrerFichier(f, nom) {
  const u = URL.createObjectURL(f); h('a', { href: u, download: nom }).click(); setTimeout(() => URL.revokeObjectURL(u), 600000);
}
