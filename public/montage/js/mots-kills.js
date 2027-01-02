// Ce que les jeux écrivent à l'écran quand on met quelqu'un à terre. Sans page ni vidéo : se teste seul.
/** Sans accents ni signes, avec les lettres que la lecture confond ramenées à la même. */
export const brut = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase().replace(/0/g, 'O').replace(/[1|!]/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B').replace(/[^A-Z]/g, '');
const MOTS = { // mot affiché → ce qu'il veut dire
  terre: ['KNOCKED', 'KNOCKEDOUT', 'DOWNED', 'MISATERRE', 'MISEATERRE', 'ATERRE', 'MISAUSOL', 'AUSOL', 'DERRIBADO', 'DERRIBASTE', 'DERRUBADO', 'DERRUBOU', 'NIEDERGESTRECKT', 'AUSGEKNOCKT', 'ATTERRATO'],
  elim: ['ELIMINATED', 'ELIMINATION', 'ELIMINE', 'ELIMINEE', 'ELIMINADO', 'ELIMINASTE', 'ELIMINOU', 'ELIMINIERT', 'ELIMINATO', 'ABATTU', 'ENEMYDOWN', 'HEADSHOT', 'KILLED', 'DOUBLEKILL', 'TRIPLEKILL', 'WIPEDOUT', 'SQUADWIPED'],
};
const PAR = /\b(by|par|por|von|da)\b|\S+ (a|has|have been|was) (.?limin|knock|mis )/i; // « Éliminé par … », « Untel a éliminé … » : ce n'est pas ton kill
/** Nombre de lettres à changer pour passer de a à b. */
export function ecart(a, b) { let l = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); l = n; } return l[b.length]; }
/** Sens d'une ligne lue : { genre, nom } si elle annonce un kill, sinon null. */
export function sensLigne(texte) {
  const mots = texte.trim().split(/\s+/).filter(Boolean); if (!mots.length || PAR.test(texte)) return null;
  for (let n = Math.min(3, mots.length); n > 0; n--) for (let i = 0; i + n <= mots.length && i < 3; i++) {
    const b = brut(mots.slice(i, i + n).join('')); if (b.length < 5) continue;
    for (const [genre, l] of Object.entries(MOTS)) for (const m of l) if (Math.abs(b.length - m.length) < 3 && ecart(b, m) <= (m.length > 8 ? 2 : 1)) return { genre, nom: mots.slice(i + n).join(' ') };
  }
  return null;
}
/** Kill annoncé par les lignes d'une image : [{ texte, x, y, sur }]. Le pseudo est à côté du mot, ou juste dessous. */
export function killDansLignes(lignes) {
  for (const l of lignes) { if (l.sur < 0.6) continue; const s = sensLigne(l.texte); if (!s) continue; const dessous = lignes.filter((x) => x !== l && x.y > l.y && x.y < l.y + l.h * 4.5 && Math.abs(x.x - l.x) < 0.2).sort((a, b) => a.y - b.y)[0]; if (dessous && PAR.test(dessous.texte)) continue; return { genre: s.genre, nom: s.nom || dessous?.texte || '', sur: l.sur }; }
  return null;
}
export const memeNom = (a, b) => { const x = brut(a), y = brut(b); return !x || !y || ecart(x, y) <= Math.max(1, Math.min(x.length, y.length) * 0.35); };
/** Regroupe ce qui est lu image par image en kills : [{ t, genre, nom }]. vus : [{ t, kill }], pas : temps entre deux images. */
export function regrouperKills(vus, pas = 0.5) {
  const l = []; let ici = null;
  for (const { t, kill } of vus) {
    if (ici && kill && t - ici.fin < Math.max(1.3, pas * 2.5) && ici.genre === kill.genre && memeNom(ici.nom, kill.nom)) { ici.fin = t; if (kill.sur > ici.sur) { ici.nom = kill.nom || ici.nom; ici.sur = kill.sur; } continue; }
    if (kill) l.push((ici = { t, fin: t, ...kill }));
  }
  // Mis à terre puis achevé : un seul kill, au moment où il tombe
  return l.filter((k, i) => !(k.genre === 'elim' && l.slice(0, i).some((a) => a.genre === 'terre' && k.t - a.t < 25 && brut(a.nom) && brut(k.nom) && memeNom(a.nom, k.nom)))).map(({ t, genre, nom }) => ({ t, genre, nom }));
}
