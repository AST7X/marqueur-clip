// La description à coller sous la vidéo : une phrase qui va avec le montage, et cinq hashtags. Que du texte : se teste seul.
/** TikTok refuse le sixième hashtag depuis août 2025. */
export const MAX_HASHTAGS = 5;
const CLE = 'braise-hashtags', NOMBRES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'];
/** Ce qui compte dans un montage pour le décrire. kills : instants des kills sur la frise. */
export const resumer = ({ kills = [], duree = 0, ips = 60, reel = false, facecam = false, jeu = false }) => {
  let suite = kills.length ? 1 : 0, ici = suite; for (let i = 1; i < kills.length; i++) { ici = kills[i] - kills[i - 1] < 6 ? ici + 1 : 1; suite = Math.max(suite, ici); }
  return { n: kills.length, suite, temps: kills.length > 1 ? Math.max(1, Math.round(kills.at(-1) - kills[0])) : Math.round(duree), ips, reel, facecam, jeu: jeu || kills.length > 0 };
};
/** Phrases qui vont avec ce montage, la plus précise d'abord. */
export function phrases({ n = 0, suite = 0, temps = 0, reel = false, facecam = false, jeu = false } = {}) {
  const l = [], nombre = NOMBRES[n] ?? String(n);
  if (n > 2) { if (temps > 4 && temps < 60) l.push(`${n} kills en ${temps} secondes, tu fais mieux ?`); l.push(`Ils étaient ${nombre}, il en reste zéro.`, 'Regarde bien le dernier kill.'); }
  if (suite === 2) l.push('Double kill, ils n’ont rien vu venir.'); if (suite > 2) l.push(`${suite} d’affilée, sans respirer.`);
  if (n === 1 || n === 2) l.push('Il ne m’a jamais vu.', 'Tu l’aurais mis, celui-là ?');
  if (reel) l.push(jeu ? 'Fortnite si c’était réel.' : 'On dirait que c’est réel, non ?', 'Jeu ou vraie vie ?');
  if (facecam) l.push('Ma tête à la fin…');
  return [...new Set([...l, 'Attends la fin.', jeu ? 'Note ce clip sur 10.' : 'Note cette vidéo sur 10.', 'Envoie ça à ton duo.'])].filter((x) => jeu || !/duo/.test(x));
}
/** Les hashtags d'un texte, sans doublon. */
export const lireHashtags = (t) => [...new Set((String(t).match(/#[\p{L}\p{N}_]+/gu) ?? []).map((x) => x.toLowerCase()))];
/** Cinq hashtags au plus : ceux que la personne a gardés, sinon ceux qui vont avec le montage. */
export function hashtags({ jeu = false, reel = false, ips = 60 } = {}, gardes = lireGardes()) {
  if (gardes.length) return gardes.slice(0, MAX_HASHTAGS);
  return (jeu ? ['#fortnite', '#fortniteclips', reel ? '#dlss5' : ips > 100 ? '#4k120fps' : '#fortnitefr', '#gaming', '#pourtoi'] : ['#pourtoi', '#montage', '#edit', reel ? '#realiste' : ips > 100 ? '#4k120fps' : '#video', '#viral']).slice(0, MAX_HASHTAGS);
}
export const lireGardes = () => { try { const l = JSON.parse(globalThis.localStorage?.getItem(CLE) ?? '[]'); return Array.isArray(l) ? lireHashtags(l.join(' ')) : []; } catch { return []; } };
/** Retient les hashtags écrits à la main pour la prochaine vidéo. proposes : ceux que Braise avait mis. */
export function garderHashtags(texte, proposes) { const l = lireHashtags(texte); if (!l.length || l.join() === proposes.join()) return false; try { localStorage.setItem(CLE, JSON.stringify(l.slice(0, 30))); return true; } catch { return false; } }
/** Description complète numéro i. */
export const composer = (r, i = 0, tags = hashtags(r)) => { const l = phrases(r); return `${l[i % l.length]}\n${tags.join(' ')}`; };
