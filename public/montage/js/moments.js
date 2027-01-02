// Les meilleurs moments d'une longue partie : lesquels garder, où les couper, comment les appeler. Que des nombres : se teste seul.
import { brut, memeNom } from './mots-kills.js';

const AVANT = 4, APRES = 3, borner = (v, a, b) => Math.min(b, Math.max(a, v));
export const nomMoment = (n) => (n ? ['Un kill', 'Double kill', 'Triple kill', 'Quadruple kill'][n - 1] ?? `${n} kills d’affilée` : 'Moment fort');
/**
 * kills : instants en secondes ; forts : passages sonores [{ t, f }], utilisés quand il y a trop peu de kills. nombre : clips voulus (0 = tous), long : durée à ne pas dépasser.
 * Renvoie [{ de, a, kills, fort, note, nom }], du meilleur au moins bon.
 */
export function choisirMoments({ duree, kills = [], forts = [] }, { nombre = 5, long = 30 } = {}) {
  const ecart = borner(long * 0.45, 7, 16), vise = Math.min(duree, 4 + long * 0.35), groupes = [];
  for (const t of [...kills].filter((t) => t >= 0 && t <= duree).sort((x, y) => x - y)) { const g = groupes.at(-1); if (g && t - g.at(-1) < ecart && t - g[0] < long - AVANT - APRES) g.push(t); else groupes.push([t]); }
  const l = groupes.map((g, i) => {
    const k0 = g[0], k1 = g.at(-1), bas = i ? (groupes[i - 1].at(-1) + k0) / 2 : 0, haut = i < groupes.length - 1 ? (k1 + groupes[i + 1][0]) / 2 : duree; let de = Math.max(bas, k0 - AVANT), a = Math.min(haut, k1 + APRES);
    // Trop court : on montre surtout ce qui se passe avant le kill, sans prendre sur le moment d'à côté
    for (const part of [0.7, 1]) { const m = vise - (a - de); if (m > 0) de = Math.max(bas, de - m * part); const r = vise - (a - de); if (r > 0) a = Math.min(haut, a + r); }
    return { de, a, kills: g, fort: k0, note: g.length * 3 + g.length / (1 + (k1 - k0) / 10) };
  });
  const mini = nombre ? Math.min(nombre, 3) : 3;
  for (const { t, f } of l.length < mini ? [...forts].sort((x, y) => y.f - x.f) : []) {
    if (l.length >= mini) break; const de = borner(t - vise * 0.6, 0, Math.max(0, duree - vise)), a = Math.min(duree, de + vise); if (l.every((x) => a < x.de + 0.5 || de > x.a - 0.5)) l.push({ de, a, kills: [], fort: t, note: f, nom: '' });
  }
  return l.sort((x, y) => y.note - x.note || x.de - y.de).slice(0, nombre || 20).map((x) => ({ ...x, nom: nomMoment(x.kills.length) }));
}
/** Kills d'une nouvelle tranche, sans ceux que la tranche d'avant a déjà comptés : encore écrit à l'écran, ou mis à terre puis achevé. tranche : son début. */
export const sansDoublon = (avant, neufs, tranche) => neufs.filter((k) => !avant.some((x) => (k.t - tranche < 0.3 && tranche - x.t < 6 && x.genre === k.genre) || (x.genre === 'terre' && k.genre === 'elim' && k.t - x.t < 25 && brut(x.nom) && brut(k.nom) && memeNom(x.nom, k.nom))));
