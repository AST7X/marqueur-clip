// Cale un montage déjà fait sur sa musique : les coupes et les kills tombent sur les temps. Que des nombres : se teste seul.
import * as P from './projet.js';
import { killsDe } from './kills-donnees.js';
import { ajuster, courbeRalenti, mesure } from './plan-montage.js';
import { AMBIANCES, reperes, recaler } from './effets-kills.js';

/** Temps d'une musique entre de et a, et ses temps forts. frappes : [{ t, f }], f = force de la basse. regulier : vrai si elle a un tempo net. */
export function tempsDe(frappes, de, a) {
  const l = frappes.filter((x) => x.t >= de - 0.05 && x.t <= a), m0 = mesure(l.map((x) => x.t)), m = m0?.nette > 2.6 / Math.sqrt(l.length) ? m0 : null; if (!l.length) return { temps: [], forts: [], regulier: false };
  // Tempo qui bouge, ou passage sans batterie : trop de temps tombent dans le vide, chaque moitié est écoutée à part
  if (a - de > 24 && (!m || tenue(l, m, Math.max(0, de), a) < 0.6)) {
    const c = (de + a) / 2, [x, y] = [tempsDe(frappes, de, c), tempsDe(frappes, c, a)], fin = x.temps.at(-1) ?? -1, neuf = (s) => s > fin + 0.15; if (x.regulier || y.regulier) return { temps: [...x.temps, ...y.temps.filter(neuf)], forts: [...x.forts, ...y.forts.filter(neuf)], regulier: true, periode: (x.regulier ? x : y).periode };
  }
  if (!m) { const haut = [...l].sort((x, y) => y.f - x.f).slice(0, Math.ceil(l.length * 0.3)); return { temps: l.map((x) => x.t), forts: l.filter((x) => haut.includes(x)).map((x) => x.t), regulier: false }; }
  const T = m.periode, n0 = Math.ceil((Math.max(0, de) - m.phase) / T - 0.1), n1 = Math.floor((a - m.phase) / T), fort = tempsFort(l, m), grille = [];
  // Chaque temps se recale sur la frappe la plus proche : un tempo qui bouge un peu ne finit pas à côté
  let j = 0; for (let n = n0; n <= n1; n++) { const b = m.phase + n * T; while (j < l.length - 1 && Math.abs(l[j + 1].t - b) <= Math.abs(l[j].t - b)) j++; grille.push({ t: Math.max(0, Math.abs(l[j].t - b) < 0.05 ? l[j].t : b), fort: (((n - fort) % 4) + 4) % 4 === 0 }); }
  return { temps: grille.map((x) => x.t), forts: grille.filter((x) => x.fort).map((x) => x.t), regulier: true, periode: T };
}
/** Part des temps de la grille où la musique frappe vraiment. */
const tenue = (l, { periode: T, phase }, de, a) => { const n0 = Math.ceil((de - phase) / T), n1 = Math.floor((a - phase) / T), pris = new Set(); for (const { t } of l) { const n = Math.round((t - phase) / T); if (Math.abs(t - phase - n * T) < 0.05) pris.add(n); } return pris.size / Math.max(1, n1 - n0 + 1); };
/** Numéro (0 à 3) du temps où la musique frappe le plus, en comptant par quatre. */
export function tempsFort(frappes, { periode: T, phase }) { const s = [0, 0, 0, 0]; for (const { t, f } of frappes) { const n = Math.round((t - phase) / T); if (Math.abs(t - phase - n * T) < 0.07) s[((n % 4) + 4) % 4] += f; } return s.indexOf(Math.max(...s)); }

/** Les musiques du montage : les sons longs, sans les bruitages, les voix ni ce que Braise pose elle-même. */
export const musiques = (p, donnees) => p.sons.filter((c) => !c.kill && !c.marque && !c.dit && !c.parole && !c.battement && (donnees(c.media)?.duree ?? 0) > 5);
/** Temps et temps forts posés sur la frise : { temps, forts }, en secondes. */
export function tempsDuMontage(p, donnees) {
  const r = { temps: [], forts: [] }; for (const c of musiques(p, donnees)) for (const k of ['temps', 'forts']) for (const s of (k === 'temps' ? c.rythme : c.forts) ?? []) if (s >= c.de - 1e-3 && s <= c.a) r[k].push(c.debut + (s - c.de) / c.vitesse);
  for (const k of ['temps', 'forts']) r[k] = r[k].sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > 0.05); return r;
}
/** Le temps le plus proche de t entre min et max. Un temps fort un peu plus loin est préféré. */
function proche({ temps, forts }, t, min = -Infinity, max = Infinity, bonus = 0) { const F = new Set(forts); let mieux = null, note = Infinity; for (const x of temps) { if (x < min || x > max) continue; const n = Math.abs(x - t) - (F.has(x) ? bonus : 0); if (n < note) { note = n; mieux = x; } } return mieux; }
const JUSTE = 0.03, collee = (c, d) => c?.genre === 'video' && d?.genre === 'video' && c.media === d.media && Math.abs(c.a - d.de) < 0.03 && !c.marque && !d.marque;
/** Combien de coupes et de kills tombent sur un temps, sur combien. */
export function justesse(p, donnees, r = tempsDuMontage(p, donnees)) {
  const sur = (t) => { const x = proche(r, t); return x !== null && Math.abs(x - t) < JUSTE; }, coupes = p.principale.slice(0, -1).map(P.finClip), kills = p.principale.flatMap((c) => (c.genre === 'video' ? killsDe(donnees(c.media), c.de, c.a).map((k) => c.debut + P.tempsFrise(c, k.t)) : []));
  return { coupes: coupes.filter(sur).length, surCoupes: coupes.length, kills: kills.filter(sur).length, surKills: kills.length };
}
/** Le début du clip a bougé de dd secondes : ce qui est réglé dedans reste sur la même image. */
function reculer(c, dd) { const t = (q) => ({ ...q, t: Math.max(0, q.t - dd) }); c.cles = c.cles.map(t); if (c.volumes?.length) c.volumes = c.volumes.map(t); if (c.masque?.cles) c.masque = { ...c.masque, cles: c.masque.cles.map((q) => ({ ...q, t: q.t - dd })) }; }
/**
 * Déplace un peu le début et la fin de chaque morceau pour que les coupes et les kills tombent sur la musique, sans toucher à l'ordre ni aux textes.
 * Entre deux kills d'un même morceau, la vitesse change de quelques centièmes : ça ne se voit pas. sur : 'temps' ou 'forts' pour les coupes.
 */
export function calerMontage(p, donnees, sur = 'temps') {
  const r = tempsDuMontage(p, donnees); if (r.temps.length < 2) return null; const coupes = sur === 'forts' && r.forts.length > 1 ? { temps: r.forts, forts: [] } : r;
  for (const c of p.principale) if (c.courbeRythme) { c.courbe = null; delete c.courbeRythme; } P.enchainer(p);
  const garde = new Set(musiques(p, donnees)), avant = reperes(p).filter((x) => !garde.has(x.x)), ralenti = AMBIANCES[p.kills?.ambiance]?.ralenti; let s = 0, fixe = false;
  p.principale.forEach((c, i) => {
    const m = donnees(c.media), suite = p.principale[i + 1], lie = collee(c, suite); if (c.marque) { s += P.dureeClip(c); fixe = false; return; }
    if (c.genre === 'video' && m) {
      const libre = !c.courbe, de0 = c.de, V = c.vitesse, ks = libre || c.courbeKill ? killsDe(m, c.de, c.a).map((k) => k.t).filter((t) => t > c.de + 0.1) : [], forme = (de, a) => { c.de = de; c.a = a; if (c.courbeKill) c.courbe = courbeRalenti(de, a, ks.filter((t) => t > de + 0.12 && t < a - 0.15), ralenti); return c; };
      if (ks.length) {
        // Le premier kill : on avance ou on recule le début du morceau
        const ici = s + P.tempsFrise(c, ks[0]), tot = fixe ? ici : s + 0.2, tard = fixe ? ici : s + ks[0] / (c.courbeKill ? 1 : V), b = fixe ? null : proche(r, ici, Math.max(tot, ici - 0.6), Math.min(tard, ici + 0.6), 0.12);
        if (b !== null) { if (libre) forme(ks[0] - (b - s) * V, c.a); else { const voulu = b - s, f = (x) => P.tempsFrise(forme(x.de, x.a), ks[0]), x = ajuster({ de: c.de, a: c.a }, 'de', 0, ks[0] - 0.05, voulu, f); forme(x.de, x.a); } }
        if (libre) { // Les suivants : la vitesse s'ajuste à peine entre deux kills
          const pts = [], L = c.a - c.de, pose = (t, v) => { const x = (t - c.de) / L; if (x < 1 - 1e-4) pts.push([x, v]); }; let t = c.de, ou = s, change = false;
          for (const k of ks) { const d = (k - t) / V, n = ou + d, b2 = proche(r, n, ou + d * 0.84, ou + d * 1.19, 0.06), ok = b2 !== null && Math.abs(b2 - n) > 0.004 && d > 0.25, fin = ok ? b2 : n, v = (k - t) / (fin - ou); pts.length ? pose(t + 0.02, v) : pts.push([0, v]); pose(k, v); change ||= ok; t = k; ou = fin; }
          if (change) { pose(t + 0.02, V); c.courbe = [...pts, [1, V]]; c.courbeRythme = true; }
        }
        const dd = (c.de - de0) / V; if (Math.abs(dd) > 1e-4) reculer(c, dd);
      }
      // La fin du morceau, sur un temps elle aussi
      const d = P.dureeClip(c), bord = lie ? suite.a - 0.3 : m.duree, dernier = Math.max(0.3, ...ks.map((k) => P.tempsFrise(c, k) + 0.2)), pts = c.courbeRythme && c.courbe.map(([x, v]) => [c.de + x * (c.a - c.de), v]), fin = (a) => { forme(c.de, a); if (pts) c.courbe = [...pts.slice(0, -1).filter(([t]) => t < a).map(([t, v]) => [(t - c.de) / (a - c.de), v]), [1, V]]; return P.dureeClip(c); }, a0 = c.a;
      const max = fin(bord), e = proche(coupes, s + d, s + dernier, s + max + 1e-6, sur === 'forts' ? 0 : 0.1); if (e !== null && e - s > 0.25) ajuster({ de: c.de, a: a0 }, 'a', Math.max(c.de + 0.05, ...ks), bord, e - s, (x) => fin(x.a)); else fin(a0); if (e !== null) P.dureeClip(c);
      if (lie) suite.de = c.a; fixe = lie;
    } else { const e = proche(coupes, s + P.dureeClip(c), s + 0.4); if (e !== null && Math.abs(e - s - P.dureeClip(c)) < 2) c.a = c.de + (e - s) * c.vitesse; fixe = false; }
    s += P.dureeClip(c);
  });
  P.enchainer(p); recaler(p, avant); return justesse(p, donnees, r);
}

/** Petits effets posés à chaque temps fort. */
export const BATTEMENTS = { zoom: ['Zoom', { pulse: 0.45 }, 0.34], flash: ['Flash', { flash: 0.28 }, 0.2], secousse: ['Secousse', { secousse: 0.45 }, 0.2], rvb: ['Couleurs', { rvb: 0.7 }, 0.24] };
/** Pose, change ou enlève (nom vide) l'effet des temps forts. Un kill a déjà le sien : on n'en ajoute pas par-dessus. */
export function battre(p, donnees, nom) {
  p.calques = p.calques.filter((c) => !c.battement); delete p.battement; const B = BATTEMENTS[nom]; if (!B) return 0; p.battement = nom; const fin = Math.max(0, ...p.principale.map(P.finClip)), kills = p.calques.filter((c) => c.kill && c.genre === 'effet'); let n = 0;
  for (const t of tempsDuMontage(p, donnees).forts) { if (t > fin - 0.2 || n > 79) break; if (kills.some((k) => t > k.debut - 0.3 && t < P.finClip(k) + 0.05)) continue; p.calques.push(P.nouveauClip('effet', { nom: `${B[0]} en rythme`, effets: Object.entries(B[1]).map(([x, force]) => ({ nom: x, force })), filtre: null, debut: t, a: Math.min(B[2], fin - t), battement: true })); n++; }
  return n;
}
