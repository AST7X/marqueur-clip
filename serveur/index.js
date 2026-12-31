// Petit serveur de Braise : seulement la connexion avec Google. Tous les fichiers du site sont servis par Cloudflare sans passer ici.
// Il ne garde rien : l'autorisation donnée par Google est chiffrée, puis rangée dans un cookie que la page ne peut pas lire.
import { GOOGLE_ID } from '../public/montage/js/identifiant.js';

const BASE = '/montage/google/', SESSION = '__Secure-braise-google', ESSAI = '__Secure-braise-essai', AN = 400 * 86400;
const DRIVE = 'https://www.googleapis.com/auth/drive.file', ACCES = `openid email profile ${DRIVE}`; // drive.file : seulement les fichiers créés par Braise
const JETONS = 'https://oauth2.googleapis.com/token';

const b64 = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hasard = () => b64(crypto.getRandomValues(new Uint8Array(32))), octets = (s) => new TextEncoder().encode(s), sha = (s) => crypto.subtle.digest('SHA-256', octets(s));
const cle = async (secret, usage) => crypto.subtle.importKey('raw', await sha(`braise ${usage} ${secret}`), 'AES-GCM', false, ['encrypt', 'decrypt']);
async function fermer(x, secret, usage) { const iv = crypto.getRandomValues(new Uint8Array(12)); return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cle(secret, usage), octets(JSON.stringify(x))))}`; }
async function rouvrir(s, secret, usage) { try { const [iv, x] = s.split('.').map(deB64); return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await cle(secret, usage), x))); } catch { return null; } }

const biscuit = (q, nom) => q.headers.get('cookie')?.split(/;\s*/).find((c) => c.startsWith(`${nom}=`))?.slice(nom.length + 1) ?? '';
const poser = (nom, v, duree, site) => `${nom}=${v}; Path=${BASE}; Max-Age=${duree}; HttpOnly; Secure; SameSite=${site}`;
const reponse = (corps, status, plus = {}, cookies = []) => { const h = new Headers({ 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff', ...plus }); for (const c of cookies) h.append('set-cookie', c); return new Response(corps, { status, headers: h }); };
const json = (x, status = 200, cookies) => reponse(JSON.stringify(x), status, { 'content-type': 'application/json' }, cookies);
/** Retour dans Braise, qui dit à la personne ce qui s'est passé. */
const versBraise = (u, etat, cookies) => reponse(null, 302, { location: `${u.origin}/montage/?google=${etat}` }, cookies);
const demander = (corps) => fetch(JETONS, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(corps) });

/** Envoie la personne chez Google. */
async function debut(u, id, secret) {
  const etat = hasard(), preuve = hasard(), q = new URLSearchParams({ client_id: id, redirect_uri: `${u.origin}${BASE}retour`, response_type: 'code', scope: ACCES, access_type: 'offline', prompt: 'select_account consent', state: etat, code_challenge: b64(await sha(preuve)), code_challenge_method: 'S256' });
  return reponse(null, 302, { location: `https://accounts.google.com/o/oauth2/v2/auth?${q}` }, [poser(ESSAI, await fermer({ etat, preuve }, secret, 'essai'), 600, 'Lax')]);
}
/** Google renvoie la personne ici avec un code, échangé contre une autorisation durable. */
async function retour(q, u, id, secret) {
  const essai = await rouvrir(biscuit(q, ESSAI), secret, 'essai'), fini = poser(ESSAI, '', 0, 'Lax'), code = u.searchParams.get('code');
  if (!essai || u.searchParams.get('state') !== essai.etat) return versBraise(u, 'erreur', [fini]); // demande qui ne vient pas de ce navigateur, ou trop vieille
  if (!code) return versBraise(u, u.searchParams.get('error') === 'access_denied' ? 'refus' : 'erreur', [fini]);
  const r = await demander({ client_id: id, client_secret: secret, code, code_verifier: essai.preuve, grant_type: 'authorization_code', redirect_uri: `${u.origin}${BASE}retour` }), x = await r.json().catch(() => null);
  if (!r.ok || !x?.refresh_token) { console.warn('Google refuse le code', r.status, x?.error); return versBraise(u, x?.error === 'invalid_client' ? 'bientot' : 'erreur', [fini]); } // invalid_client : le code secret rangé dans Cloudflare n'est pas le bon
  if (!(x.scope ?? '').split(' ').includes(DRIVE)) return versBraise(u, 'case', [fini]); // la case Google Drive n'a pas été cochée
  let p = {}; try { p = JSON.parse(new TextDecoder().decode(deB64(x.id_token.split('.')[1]))); } catch { /* sans profil, la connexion marche quand même */ }
  const session = { r: x.refresh_token, profil: { nom: String(p.name ?? '').slice(0, 80), email: String(p.email ?? '').slice(0, 120), photo: String(p.picture ?? '').slice(0, 300) } };
  return versBraise(u, 'ok', [fini, poser(SESSION, await fermer(session, secret, 'session'), AN, 'Strict')]);
}
/** Donne à la page une autorisation d'une heure. */
async function jeton(q, id, secret) {
  const garde = biscuit(q, SESSION), s = await rouvrir(garde, secret, 'session'), perdu = () => json({ erreur: 'reconnecter' }, 401, garde ? [poser(SESSION, '', 0, 'Strict')] : []); if (!s) return perdu();
  const r = await demander({ client_id: id, client_secret: secret, refresh_token: s.r, grant_type: 'refresh_token' }), x = await r.json().catch(() => ({}));
  if (!r.ok || !x.access_token) { if (x.error === 'invalid_grant') return perdu(); console.warn('Google ne répond pas comme prévu', r.status, x.error); return json({ erreur: 'google' }, 502); }
  return json({ jeton: x.access_token, expire: x.expires_in ?? 3600, profil: s.profil }, 200, [poser(SESSION, garde, AN, 'Strict')]);
}

export default {
  async fetch(q, env) {
    const u = new URL(q.url), quoi = u.pathname.startsWith(BASE) ? u.pathname.slice(BASE.length) : null; if (quoi === null) return env.ASSETS.fetch(q);
    const id = env.GOOGLE_ID ?? GOOGLE_ID, secret = env.GOOGLE_SECRET?.trim(), lien = q.method === 'GET' && (quoi === 'debut' || quoi === 'retour'), page = q.method === 'POST' && (quoi === 'jeton' || quoi === 'sortie');
    if (!lien && !page) return json({ erreur: 'inconnu' }, 404); if (page && q.headers.get('origin') !== u.origin) return json({ erreur: 'refus' }, 403); // seulement depuis Braise
    if (quoi === 'sortie') return json({}, 200, [poser(SESSION, '', 0, 'Strict')]);
    if (!id || !secret) return lien ? versBraise(u, 'bientot') : json({ erreur: 'pas prêt' }, 503);
    try { return quoi === 'debut' ? await debut(u, id, secret) : quoi === 'retour' ? await retour(q, u, id, secret) : await jeton(q, id, secret); } catch (e) { console.error(e); return lien ? versBraise(u, 'erreur') : json({ erreur: 'google' }, 502); }
  },
};
