// Le plan d'un montage automatique : quels passages garder, dans quel ordre, coupés sur les temps de la musique.
// Que des nombres : ni page, ni vidéo. Se teste seul.
import { nouveauClip, dureeClip, tempsFrise, borner } from './projet.js';

/** Temps régulier d'une musique d'après ses attaques : { periode, phase } en secondes, ou null si elle n'a pas de rythme net. */
export function mesure(attaques) {
  if (attaques.length < 6) return null; const fin = attaques.at(-1) - attaques[0]; if (fin < 3) return null; let mieux = null;
  const note = (T) => { let c = 0, s = 0; for (const a of attaques) { const w = (2 * Math.PI * a) / T; c += Math.cos(w); s += Math.sin(w); } return { n: Math.hypot(c, s) / attaques.length, phase: (((Math.atan2(s, c) / (2 * Math.PI)) * T) % T + T) % T }; };
  // Plus le morceau est long, plus un petit écart de tempo décale la fin : le pas de recherche en tient compte
  for (let T = 0.33; T < 0.86; T *= 1 + Math.min(0.004, (0.06 * T) / fin)) { const x = note(T), pres = Math.exp(-((Math.log2(T / 0.5) / 0.9) ** 2)), v = x.n * (0.7 + 0.3 * pres); if (!mieux || v > mieux.v) mieux = { v, n: x.n, periode: T, phase: x.phase }; }
  return mieux.n > 0.3 ? { periode: mieux.periode, phase: mieux.phase, nette: mieux.n } : null;
}
/** Où commencer la musique : sur un temps, là où elle est la plus forte. energie : niveau moyen par seconde. */
export function departMusique(energie, duree, total, m) {
  const T = m?.periode ?? 0, phase = m?.phase ?? 0, long = Math.min(total, duree); let mieux = 0, note = -1;
  for (let d = 0; d + long <= duree + 0.01; d += 1) { const a = Math.floor(d), b = Math.max(a + 1, Math.ceil(d + long)); let s = 0; for (let i = a; i < b; i++) s += energie[i] ?? 0; const debut = energie[a] ?? 0; s = s / (b - a) + debut * 0.25 - d * 1e-4 * (s / (b - a)); if (s > note) { note = s; mieux = d; } }
  const x = T ? phase + Math.round((mieux - phase) / T) * T : mieux; return Math.max(0, x < 0 ? x + T : x);
}

/** Courbe de vitesse d'un passage : ralenti juste après chaque kill. r = { v, avant, apres } en secondes de vidéo. */
export function courbeRalenti(de, a, kills, r) {
  if (!r || !kills.length) return null; const L = a - de, pts = [[0, 1]], douce = 0.07, ajoute = (s, v) => { const x = (s - de) / L; if (x > pts.at(-1)[0] + 1e-4 && x < 1 - 1e-4) pts.push([x, v]); };
  kills.forEach((k, i) => { const suivant = kills[i + 1] ?? Infinity, fin = Math.min(k + r.apres, suivant - r.avant - 2 * douce); if (fin < k) return; ajoute(k - r.avant - douce, 1); ajoute(k - r.avant, r.v); ajoute(fin, r.v); ajoute(fin + douce * 2, 1); });
  const x = pts.at(-1); return [...pts, [1, x[1]]];
}

/** Les moments forts d'un clip : ses kills, sinon ses passages les plus sonores, sinon un passage régulier. */
export function momentsDe(clip, pas) {
  if (clip.kills?.length) return clip.kills.map((t) => ({ t, note: 3, kill: true }));
  const l = (clip.forts ?? []).filter((f) => f.t > 0.3 && f.t < clip.duree - 0.2).sort((a, b) => b.f - a.f), pris = []; for (const f of l) if (pris.every((p) => Math.abs(p.t - f.t) > pas) && pris.length < Math.max(1, clip.duree / (pas * 1.6))) pris.push({ t: f.t, note: 1 + Math.min(0.9, f.f), kill: false });
  if (pris.length) return pris.sort((a, b) => a.t - b.t);
  const n = Math.max(1, Math.round(clip.duree / (pas * 1.8))); return Array.from({ length: n }, (_, i) => ({ t: ((i + 0.5) * clip.duree) / n, note: 0.5, kill: false }));
}
/** Prolonge ou raccourcit le bord « de » ou « a » pour que f(clip) vaille exactement voulu, sans sortir du fichier. */
export function ajuster(c, bord, bas, haut, voulu, f) { for (let i = 0; i < 40; i++) { const m = (bas + haut) / 2; c[bord] = m; if ((f(c) > voulu) === (bord === 'a')) haut = m; else bas = m; } c[bord] = (bas + haut) / 2; return c; }

/**
 * clips : [{ media, duree, genre, kills: [t], forts: [{ t, f }] }], periode : un temps de la musique (0,5 s sans musique), vise : durée voulue (0 = tout garder).
 * modele : { avant, apres (en temps), ralenti, ordre: 'fil' | 'crescendo', un, pas: les morceaux durent un multiple de tant de temps }. Renvoie { morceaux: [{ media, de, a, courbe, kills, note, rang }], duree }.
 */
export function planifier(q) {
  // Peu de moments forts : on garde plus de temps autour, pour approcher la durée voulue sans dépasser les fichiers
  let r = plan(q); const { avant, apres } = q.modele; for (const k of [1.5, 2, 3, 4]) { if (!q.vise || r.duree >= q.vise * 0.6) break; const n = plan({ ...q, modele: { ...q.modele, avant: Math.round(avant * k), apres: Math.round(apres * k) } }); if (n.duree > r.duree + 0.1) r = n; }
  return r;
}
function plan({ clips, periode: T = 0.5, vise = 0, modele }) {
  const { avant, apres, ralenti = null, ordre = 'fil' } = modele, groupes = [];
  clips.forEach((clip, i) => {
    if (clip.genre === 'image') return groupes.push({ i, clip, image: true, t: [0], note: 0.8, kills: [] });
    let g = null; for (const m of momentsDe(clip, (avant + apres) * T)) { if (g && m.t - g.t.at(-1) < (avant + apres) * T * 0.85) { g.t.push(m.t); g.note += m.note; if (m.kill) g.kills.push(m.t); } else groupes.push(g = { i, clip, t: [m.t], note: m.note, kills: m.kill ? [m.t] : [] }); }
  });
  let faits = groupes.map((g) => ({ ...g, ...passage(g, T, avant, apres, ralenti, modele.pas) })).filter((g) => g.d > T * 0.9);
  if (modele.un && faits.length) faits = [faits.reduce((a, b) => (b.note > a.note ? b : a))];
  if (modele.max) faits = garder(faits, modele.max);
  if (vise) { let total = faits.reduce((s, g) => s + g.d, 0); for (const g of [...faits].sort((a, b) => a.note - b.note || b.d - a.d)) { if (total <= vise + T / 2 || faits.length < 2) break; if (total - g.d < vise * 0.55) continue; faits.splice(faits.indexOf(g), 1); total -= g.d; }
    if (total > vise + T / 2) { const n = Math.max(2, Math.floor(vise / faits.length / T)); faits = faits.map((g) => (g.d > n * T + 1e-3 ? raccourcir(g, n * T) : g)); } }
  // Le plus fort pour la fin
  const mieux = faits.length > 2 ? faits.reduce((a, b) => (b.note >= a.note ? b : a)) : null;
  if (ordre === 'crescendo') faits.sort((a, b) => a.note - b.note || a.i - b.i); else if (mieux && mieux.note > 3) faits = [...faits.filter((x) => x !== mieux), mieux];
  return { morceaux: faits.map((g, rang) => ({ media: g.clip.media, genre: g.clip.genre ?? 'video', de: g.de, a: g.a, courbe: g.courbe, kills: g.kills, note: g.note, rang })), duree: faits.reduce((s, g) => s + g.d, 0) };
}
const garder = (l, n) => { const top = new Set([...l].sort((a, b) => b.note - a.note).slice(0, n)); return l.filter((x) => top.has(x)); };
const faux = (g, de, a, courbe) => nouveauClip('video', { de, a, courbe });
/** Le passage autour d'un moment : le kill tombe sur un temps, le début et la fin aussi. */
function passage(g, T, avant, apres, ralenti, pas = 1) {
  if (g.image) { const d = Math.max(2, Math.round((avant + apres) / 2)) * T; return { de: 0, a: d, courbe: null, d }; }
  const D = g.clip.duree, k0 = g.t[0], k1 = g.t.at(-1); if (D < T) return { de: 0, a: D, courbe: null, d: D };
  let n = avant; while (n > 0 && k0 - n * T < -0.02) n--; const essai = (de, a) => faux(g, de, a, courbeRalenti(de, a, g.kills, ralenti)), c = { de: Math.max(0, k0 - n * T), a: Math.min(D, k1 + apres * T) };
  // Un ralenti qui commence avant le kill décale un peu l'image : on recule le début jusqu'à retomber sur le temps
  const debut = (x) => { const q = essai(x.de, x.a); return tempsFrise(q, k0); };
  if (ralenti && g.kills.length) while (n > 0 && debut({ de: 0, a: c.a }) < n * T) n--; if (ralenti && n > 0) ajuster(c, 'de', 0, k0, n * T, debut);
  const long = (x) => dureeClip(essai(x.de, x.a)), total = long(c); let m = Math.round(total / T / pas) * pas; while (m > pas && long({ de: c.de, a: D }) < m * T - 1e-6) m -= pas; if (pas > 1 && (!m || long({ de: c.de, a: D }) < m * T - 1e-6)) m = Math.round(total / T); if (m * T > total + 1e-6 && long({ de: c.de, a: D }) < m * T - 1e-6) m--; m = Math.max(1, m); if (long({ de: c.de, a: D }) >= m * T - 1e-6) ajuster(c, 'a', Math.min(k1, D), D, m * T, long);
  const q = essai(c.de, c.a); return { de: c.de, a: c.a, courbe: q.courbe, d: dureeClip(q) };
}
/** Raccourcit un passage à d secondes en gardant le dernier kill près de la fin. */
function raccourcir(g, d) {
  const c = nouveauClip('video', { de: g.de, a: g.a, courbe: g.courbe }), k = g.t.at(-1), fin = Math.min(g.d, tempsFrise(c, k) + d * 0.45), T0 = Math.max(0, fin - d), s = (t) => { let bas = g.de, haut = g.a; for (let i = 0; i < 40; i++) { const m = (bas + haut) / 2; if (tempsFrise(c, m) < t) bas = m; else haut = m; } return (bas + haut) / 2; }, de = s(T0), a = s(T0 + d);
  let courbe = null; if (g.courbe) { const v = (x) => { const p = g.courbe, i = Math.max(1, p.findIndex((q) => q[0] >= x)), u = borner((x - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1), 0, 1); return p[i - 1][1] * (p[i][1] / p[i - 1][1]) ** u; }, L = g.a - g.de, x0 = (de - g.de) / L, x1 = (a - g.de) / L; courbe = [[0, v(x0)], ...g.courbe.filter(([x]) => x > x0 + 1e-3 && x < x1 - 1e-3).map(([x, y]) => [(x - x0) / (x1 - x0), y]), [1, v(x1)]]; }
  return { ...g, de, a, courbe, kills: g.kills.filter((t) => t >= de && t <= a), t: g.t.filter((t) => t >= de && t <= a), d };
}
