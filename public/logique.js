// Calculs purs (aucun accès à la page) : temps, décalage, lien Twitch, texte à copier.

export const CATEGORIES = {
  action: 'Action',
  drole: 'Drôle',
  fail: 'Fail',
  autre: 'Autre',
};

const deux = (n) => String(n).padStart(2, '0');

function decoupe(secondes) {
  const s = Math.max(0, Math.floor(secondes));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
}

/** 3723 → "1:02:03" */
export function formatTemps(secondes) {
  const [h, m, s] = decoupe(secondes);
  return `${h}:${deux(m)}:${deux(s)}`;
}

/** 3723 → "1h02m03s", le format attendu par Twitch */
export function formatTwitch(secondes) {
  const [h, m, s] = decoupe(secondes);
  return `${h}h${deux(m)}m${deux(s)}s`;
}

/** -90 → "−1:30" ; 45 → "+0:45" ; 3723 → "+1:02:03" */
export function formatDecalage(secondes) {
  const [h, m, s] = decoupe(Math.abs(secondes));
  const signe = secondes < 0 ? '−' : secondes > 0 ? '+' : '';
  return signe + (h ? `${h}:${deux(m)}:${deux(s)}` : `${m}:${deux(s)}`);
}

/** "-1:30", "+90", "1:02:03", "1m30s" → secondes ; null si illisible */
export function lireDecalage(texte) {
  const brut = texte.trim().toLowerCase().replace(/\s+/g, '').replace(/[−–—]/g, '-');
  const signe = brut.startsWith('-') ? -1 : 1;
  const t = brut.replace(/^[+-]/, '');
  let total = null;
  if (/^\d+(:\d{1,2}){0,2}$/.test(t)) {
    total = t.split(':').reduce((acc, n) => acc * 60 + Number(n), 0);
  } else {
    const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    if (m && t) total = (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
  }
  return total === null ? null : signe * total || 0;
}

/** Secondes écoulées, d'après l'heure réelle : juste même après veille ou rechargement. */
export function ecoule(live, maintenant = Date.now()) {
  return Math.max(0, Math.floor(((live.fin ?? maintenant) - live.debut) / 1000));
}

/** Position du moment dans la VOD : appui − recul + décalage. */
export function tempsMarque(marque, decalage = 0) {
  return Math.max(0, marque.appui - marque.recul + decalage);
}

/** Numéro de la VOD à partir d'un lien Twitch (ou du numéro seul) ; null si non reconnu. */
export function lireVod(texte) {
  const t = texte.trim();
  if (/^v?\d{6,}$/.test(t)) return t.replace('v', '');
  const m = t.match(/^(?:https?:\/\/)?(?:[\w-]+\.)?twitch\.tv\/(?:videos|video|v|[^/?#]+\/(?:video|v))\/v?(\d+)(?:[/?#].*)?$/i);
  return m ? m[1] : null;
}

export function lienVod(vod, secondes) {
  return `https://www.twitch.tv/videos/${vod}?t=${formatTwitch(secondes)}`;
}

export function trier(marques) {
  return [...marques].sort((a, b) => tempsMarque(a) - tempsMarque(b));
}

export function formatDate(ms) {
  const d = new Date(ms).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  return d.charAt(0).toUpperCase() + d.slice(1);
}

export function formatHeure(ms) {
  return new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function texteListe(live) {
  const lignes = trier(live.marques).map((m) => {
    const t = tempsMarque(m, live.decalage);
    const note = m.note.trim() ? ` : ${m.note.trim()}` : '';
    const lien = live.vod ? `\n${lienVod(live.vod, t)}` : '';
    return `${formatTemps(t)} ${CATEGORIES[m.categorie]}${note}${lien}`;
  });
  return [`Live du ${formatDate(live.debut).toLowerCase()}, ${formatHeure(live.debut)}`, '', ...lignes].join('\n');
}
