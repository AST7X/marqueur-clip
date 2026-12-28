// Connexion au compte Twitch et appels à son API. Aucun serveur : le jeton reste sur le téléphone.
import { TWITCH_CLIENT_ID } from './config.js';

const CLE = 'marqueur-clip-twitch';
const CLE_ETAT = 'marqueur-clip-twitch-etat';

export const disponible = Boolean(TWITCH_CLIENT_ID);

export class ErreurTwitch extends Error {
  constructor(statut) { super(`Twitch ${statut}`); this.statut = statut; }
}

let compte = null; // { jeton, id, nom }
try { compte = JSON.parse(localStorage.getItem(CLE)); } catch { /* illisible : à reconnecter */ }

export const connecte = () => (disponible && compte?.id ? compte : null);

export function deconnecter() {
  compte = null;
  localStorage.removeItem(CLE);
}

export function allerSeConnecter() {
  const etat = crypto.randomUUID();
  localStorage.setItem(CLE_ETAT, etat);
  location.href = `https://id.twitch.tv/oauth2/authorize?${new URLSearchParams({
    response_type: 'token', client_id: TWITCH_CLIENT_ID, redirect_uri: `${location.origin}/`, scope: 'clips:edit', state: etat,
  })}`;
}

/** Au retour de Twitch. Renvoie null (rien à faire), 'ok', 'refus' ou 'erreur'. */
export async function terminerConnexion() {
  const succes = new URLSearchParams(location.hash.slice(1));
  const echec = new URLSearchParams(location.search);
  const jeton = succes.get('access_token');
  if (!jeton && !echec.has('error')) return null;
  history.replaceState(null, '', location.pathname); // le jeton ne reste pas dans l'adresse
  const attendu = localStorage.getItem(CLE_ETAT);
  localStorage.removeItem(CLE_ETAT);
  if (!jeton) return 'refus';
  if (!attendu || succes.get('state') !== attendu) return 'erreur';
  try {
    compte = { jeton };
    const [moi] = await appeler('users');
    compte = { jeton, id: moi.id, nom: moi.display_name };
    localStorage.setItem(CLE, JSON.stringify(compte));
    return 'ok';
  } catch {
    compte = null;
    return 'erreur';
  }
}

async function appeler(chemin, parametres = {}, options = {}) {
  const requete = new URLSearchParams();
  for (const [cle, v] of Object.entries(parametres)) for (const x of [v].flat()) requete.append(cle, x);
  const r = await fetch(`https://api.twitch.tv/helix/${chemin}?${requete}`, {
    ...options, headers: { Authorization: `Bearer ${compte.jeton}`, 'Client-Id': TWITCH_CLIENT_ID },
  });
  if (!r.ok) throw new ErreurTwitch(r.status);
  return (await r.json()).data;
}

/** Live en cours : { id, debut } ou null */
export async function liveActuel() {
  const [s] = await appeler('streams', { user_id: compte.id });
  return s ? { id: s.id, debut: Date.parse(s.started_at) } : null;
}

/** VOD d'un live : { id, debut, duree: "3h8m33s" } ou null */
export async function vodDuLive(stream) {
  const v = (await appeler('videos', { user_id: compte.id, type: 'archive', first: 100 })).find((x) => x.stream_id === stream);
  return v ? { id: v.id, debut: Date.parse(v.created_at), duree: v.duration } : null;
}

/** Durée maximale acceptée par Twitch : 60 s. */
export async function creerClip(titre) {
  const [c] = await appeler('clips', { broadcaster_id: compte.id, title: titre, duration: 60 }, { method: 'POST', keepalive: true });
  return { id: c.id, modifier: c.edit_url };
}

const versClip = (c) => ({ id: c.id, titre: c.title, url: c.url, image: c.thumbnail_url, duree: c.duration, cree: Date.parse(c.created_at) });

export async function lireClips(ids) {
  return (await appeler('clips', { id: ids })).map(versClip);
}

/** Clips de la chaîne des 30 derniers jours, du plus récent au plus ancien. */
export async function clipsRecents() {
  const jour = 86_400_000;
  const clips = await appeler('clips', {
    broadcaster_id: compte.id, first: 100,
    started_at: new Date(Date.now() - 30 * jour).toISOString(), ended_at: new Date(Date.now() + jour).toISOString(),
  });
  return clips.map(versClip).sort((a, b) => b.cree - a.cree);
}

export function lecteur(id) {
  return `https://clips.twitch.tv/embed?${new URLSearchParams({ clip: id, parent: location.hostname, autoplay: 'true' })}`;
}
