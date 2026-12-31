// Prépare un texte pour la voix off : nombres en lettres, abréviations de joueurs, phrases séparées. Sans page ni son, pour être testé seul.
import { dureeClip } from './projet.js';
const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'], DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
const petit = (n) => { // moins de 100
  if (n < 20) return UNITES[n]; const d = Math.floor(n / 10), u = d === 7 || d === 9 ? n - (d - 1) * 10 : n % 10; if (!u) return d === 8 ? 'quatre-vingts' : DIZAINES[d]; return `${DIZAINES[d]}${(u === 1 || u === 11) && d < 8 ? ' et ' : '-'}${UNITES[u]}`;
};
/** Un nombre entier en toutes lettres. */
export function enLettres(n) {
  if (n < 0) return `moins ${enLettres(-n)}`; if (n < 100) return petit(n);
  if (n < 1000) { const c = Math.floor(n / 100), r = n % 100; return `${c > 1 ? `${UNITES[c]} ` : ''}cent${c > 1 && !r ? 's' : ''}${r ? ` ${petit(r)}` : ''}`; }
  for (const [v, nom] of [[1e9, 'milliard'], [1e6, 'million'], [1e3, 'mille']]) if (n >= v) { const k = Math.floor(n / v), r = n % v, tete = nom === 'mille' ? (k > 1 ? `${enLettres(k).replace(/(cent|vingt)s$/, '$1')} mille` : 'mille') : `${enLettres(k)} ${nom}${k > 1 ? 's' : ''}`; return r ? `${tete} ${enLettres(r)}` : tete; }
  return String(n);
}
// Ce que les joueurs écrivent, et comment ça se dit
const ARGOT = { mdr: 'mort de rire', ptdr: 'pété de rire', xptdr: 'pété de rire', gg: 'gégé', wp: 'bien joué', tkt: 't’inquiète', jsp: 'je sais pas', pk: 'pourquoi', pq: 'pourquoi', pcq: 'parce que', bcp: 'beaucoup', svp: 's’il vous plaît', stp: 's’il te plaît', tlm: 'tout le monde', qqn: 'quelqu’un', mtn: 'maintenant', ajd: 'aujourd’hui', msg: 'message', rdv: 'rendez-vous', vs: 'contre', spas: 'spasse', ez: 'izi', hs: 'headshot', pov: 'pé o vé', dm: 'dé èm', yt: 'YouTube', insta: 'Insta', max: 'maxe', wtf: 'non mais quoi' };
const ORDRES = { 1: 'premier', 5: 'cinquième', 9: 'neuvième' };
const ordinal = (n, fem) => (n === 1 ? (fem ? 'première' : 'premier') : ORDRES[n] ?? `${enLettres(n).replace(/e$/, '').replace(/cinq$/, 'cinqu').replace(/neuf$/, 'neuv').replace(/s$/, '')}ième`);
/** Le texte tel qu'il doit être prononcé. */
export function aDire(texte) {
  return texte.normalize('NFC').replace(/\p{Extended_Pictographic}|\p{Emoji_Modifier}|[\u200d\ufe0f\u20e3]/gu, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/[@#](?=\p{L})/gu, '').replace(/_/g, ' ')
    .replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, '$1').replace(/(\d+)\s*(?:v|vs|contre)\s*(\d+)/gi, '$1 contre $2').replace(/(\d+)\s*(?:fps|ips|hz)\b/gi, '$1 images par seconde').replace(/(\d+)\s*k\b/gi, (_, n) => (n === '4' || n === '8' || n === '2' ? `${n} ka` : `${n} mille`))
    .replace(/(\d+)\s*(er|ère|ere|e|ème|eme)\b/gi, (_, n, s) => ordinal(+n, /^[eè]re$/i.test(s))).replace(/(\d{1,2})\s*h\s*(\d{2})\b/gi, '$1 heures $2').replace(/\bx\s*(\d+)/gi, 'fois $1').replace(/(\d+)\s*x\b/gi, '$1 fois')
    .replace(/(^|[\s(])(?:[-−–]\s?|moins\s+)(?=\d)/gi, '$1moinsse ') /* sans le s, « moins deux cents » s'entend « moins de cent » */
    .replace(/\+\s*(?=\d)/g, 'plus ').replace(/(\d)\s*%/g, '$1 pour cent').replace(/(\d)\s*€/g, '$1 euros').replace(/\s*&\s*/g, ' et ')
    .replace(/(\p{L})-(?=\d)/gu, '$1 ').replace(/(\d+)[.,](\d+)/g, (_, a, b) => `${enLettres(+a)} virgule ${b.startsWith('0') ? [...b].map((c) => UNITES[+c]).join(' ') : enLettres(+b)}`).replace(/\d{1,12}/g, (n) => ` ${enLettres(+n)} `)
    .replace(/[\p{L}’']+/gu, (m) => ARGOT[m.toLowerCase()] ?? (m.length > 3 && m === m.toUpperCase() ? m.toLowerCase() : m))
    .replace(/[*=<>[\]{}|\\^~]/g, ' ').replace(/([!?])[!?]+/g, (s) => (s.includes('?') ? '?' : '!')).replace(/\s+/g, ' ').replace(/ ([,.;:!?])/g, '$1').trim();
}
/** Découpe un texte en phrases courtes : [{ texte (tel qu'écrit), dit (tel que prononcé), pause (secondes après) }]. */
export function enPhrases(texte, max = 170) {
  const r = []; for (const ligne of texte.split(/\n+/)) for (const brute of ligne.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|[.!?…]+(?=\S)|$)/g) ?? []) {
    let reste = brute.trim(); if (!/[\p{L}\p{N}]/u.test(reste)) continue;
    // Une phrase trop longue est coupée à une virgule, sinon entre deux mots
    while (reste.length > max) { const bout = reste.slice(0, max), i = Math.max(bout.lastIndexOf(', '), bout.lastIndexOf(' ; '), bout.lastIndexOf(' : ')), k = i > max * 0.35 ? i + 1 : Math.max(1, bout.lastIndexOf(' ')); r.push({ texte: reste.slice(0, k).trim(), pause: 0.12 }); reste = reste.slice(k).trim(); }
    r.push({ texte: reste, pause: /…$|\.\.\.$/.test(reste) ? 0.45 : 0.22 });
  }
  // « 1.5 » et les sigles ne sont pas des fins de phrase : un bout collé au suivant sans espace lui est rendu
  const l = []; for (const x of r) { const a = l.at(-1); if (a && /\d[.]$/.test(a.texte) && /^\d/.test(x.texte)) { a.texte += x.texte; a.pause = x.pause; } else l.push(x); }
  return l.map((x) => ({ ...x, dit: aDire(x.texte) })).filter((x) => /\p{L}/u.test(x.dit));
}
/** Place approximative de chaque mot, d'après sa longueur, dans les phrases dites : [{ m, t0, t1 }]. */
export function motsPlaces(morceaux, vitesse = 1) {
  return morceaux.flatMap(({ texte, de, a }) => { const mots = texte.split(/\s+/).filter(Boolean), poids = mots.map((m) => m.length + 1.5), k = (a - de) / poids.reduce((s, v) => s + v, 0); let t = de; return mots.map((m, i) => { const t0 = t; t += poids[i] * k; return { m, t0: t0 / vitesse, t1: t / vitesse }; }); });
}
const BAS = 0.3;
/** Baisse le jeu et la musique pendant que la voix off parle. Refait à chaque changement : bouger ou enlever la voix suffit. Un volume réglé à la main n'est pas touché. */
export function accorderVoix(p) {
  const voix = p.sons.filter((c) => c.dit?.baisse), tous = [...p.principale, ...p.calques.filter((c) => c.genre === 'video'), ...p.sons.filter((c) => !c.parole && !c.kill)]; if (!voix.length && !tous.some((c) => c.volumesVoix)) return;
  const zones = []; for (const [a, b] of voix.flatMap((c) => c.dit.morceaux.map((m) => [c.debut + Math.max(0, m.de - c.de) / c.vitesse, c.debut + Math.min(dureeClip(c), (m.a - c.de) / c.vitesse)])).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])) if (zones.length && a - zones.at(-1)[1] < 0.8) zones.at(-1)[1] = Math.max(zones.at(-1)[1], b); else zones.push([a, b]);
  for (const c of tous) {
    if (c.volumes?.length && !c.volumesVoix) continue; const d = dureeClip(c), l = zones.map(([a, b]) => [a - c.debut, b - c.debut]).filter(([a, b]) => b > 0.05 && a < d - 0.05); if (!l.length) { if (c.volumesVoix) { c.volumes = []; delete c.volumesVoix; } continue; }
    const pts = [{ t: 0, v: l[0][0] < 0.25 ? BAS : 1 }]; for (const [a, b] of l) { if (a >= 0.25) pts.push({ t: Math.max(pts.at(-1).t + 0.01, a - 0.25), v: 1 }, { t: a, v: BAS }); if (b + 0.5 < d) pts.push({ t: Math.max(pts.at(-1).t + 0.01, b + 0.1), v: BAS }, { t: b + 0.5, v: 1 }); else pts.push({ t: d, v: BAS }); } c.volumes = pts; c.volumesVoix = true;
  }
}
