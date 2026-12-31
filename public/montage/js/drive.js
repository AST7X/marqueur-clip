// Google Drive de la personne. Braise n'y voit que les fichiers qu'elle y a créés.
const API = 'https://www.googleapis.com/drive/v3/files', ENVOI = 'https://www.googleapis.com/upload/drive/v3/files', BLOC = 262144;
/** Google ne reconnaît plus la connexion : il faut se reconnecter. */
export class Deconnecte extends Error {}
/** Pas de réseau, ou Google ne répond pas : on réessaiera. */
export class SansReseau extends Error {}
/** Plus de place dans le Drive. */
export class Plein extends Error {}
/** Le fichier n'existe plus dans le Drive. */
export class Absent extends Error {}

const dodo = (ms, signal) => new Promise((ok, non) => { const f = () => { clearTimeout(m); non(signal.reason); }, m = setTimeout(() => { signal?.removeEventListener('abort', f); ok(); }, ms); if (signal?.aborted) f(); else signal?.addEventListener('abort', f, { once: true }); });
let acces = null, demande = null;
/** Autorisation d'une heure, renouvelée toute seule. */
export function jeton(neuf = false) {
  if (!neuf && acces?.fin > Date.now()) return Promise.resolve(acces);
  return demande ??= (async () => {
    let r; try { r = await fetch('google/jeton', { method: 'POST' }); } catch { throw new SansReseau('Pas de réseau'); }
    if (r.status === 401) { acces = null; throw new Deconnecte('Connexion perdue'); } if (!r.ok) throw new SansReseau(`Connexion : ${r.status}`);
    const x = await r.json(); return acces = { ...x, fin: Date.now() + (x.expire - 90) * 1000 };
  })().finally(() => { demande = null; });
}
export const oublierJeton = () => { acces = null; };
async function appel(url, { headers, ...o } = {}) {
  let vieux = false; for (let i = 0; ; i++) {
    const a = await jeton(vieux); let r = null; try { r = await fetch(url, { ...o, headers: { ...headers, authorization: `Bearer ${a.jeton}` } }); } catch (e) { if (o.signal?.aborted) throw e; }
    if (r?.ok) return r; const code = r?.status, raison = code === 403 ? (await r.json().catch(() => null))?.error?.errors?.[0]?.reason ?? '' : '';
    if (code === 404) throw new Absent('Fichier absent du Drive'); if (/storageQuota/i.test(raison)) throw new Plein('Drive plein'); if (code === 401 && vieux) throw new Deconnecte('Accès refusé');
    if (code >= 400 && code < 500 && ![401, 408, 429].includes(code) && !/rateLimit/i.test(raison)) throw new Error(`Google Drive : ${code} ${raison}`);
    vieux = code === 401; if (i >= 4) throw new SansReseau(`Google Drive : ${code ?? 'pas de réponse'}`); if (!vieux) await dodo(600 * 2 ** i, o.signal);
  }
}

/** Tout ce que Braise a rangé dans le Drive. */
export async function fichiers() {
  const l = []; let page = ''; do {
    const x = await (await appel(`${API}?${new URLSearchParams({ q: 'trashed=false', spaces: 'drive', pageSize: '1000', fields: 'nextPageToken,files(id,name,size,mimeType,appProperties)', ...(page && { pageToken: page }) })}`)).json(); l.push(...x.files); page = x.nextPageToken;
  } while (page); return l;
}
export const dossier = async (nom) => (await (await appel(`${API}?fields=id`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: nom, mimeType: 'application/vnd.google-apps.folder', appProperties: { braise: 'dossier' } }) })).json()).id;
/** Écrit un petit fichier d'un coup. id : fichier à remplacer, sinon il est créé. Renvoie son identifiant. */
export async function ecrire(meta, contenu, id = null) {
  const b = `braise${Math.random().toString(36).slice(2)}`, { parents, ...reste } = meta, corps = new Blob([`--${b}\r\ncontent-type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(id ? reste : meta)}\r\n--${b}\r\ncontent-type: ${meta.mimeType}\r\n\r\n`, contenu, `\r\n--${b}--`]);
  return (await (await appel(`${ENVOI}${id ? `/${id}` : ''}?uploadType=multipart&fields=id`, { method: id ? 'PATCH' : 'POST', headers: { 'content-type': `multipart/related; boundary=${b}` }, body: corps })).json()).id;
}
export const lire = (id) => appel(`${API}/${id}?alt=media`);
export const corbeille = (id) => appel(`${API}/${id}?fields=id`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"trashed":true}' });

// Les vidéos voyagent par morceaux d'environ six secondes : une coupure ne fait perdre que le morceau en cours
const ajuster = (pas, ms) => Math.max(BLOC, Math.min(64, Math.round((pas * Math.min(3, 6000 / Math.max(1, ms))) / BLOC)) * BLOC);
/** Où en est un envoi commencé : octets déjà reçus, Infinity s'il est fini, null s'il est perdu. */
async function ou(uri, taille, signal) {
  const r = await fetch(uri, { method: 'PUT', headers: { 'content-range': `bytes */${taille}` }, signal }); if (r.ok) return Infinity; if (r.status !== 308) { if (r.status >= 500) throw new SansReseau(`Envoi : ${r.status}`); return null; }
  const x = r.headers.get('range'); return x ? Number(x.split('-')[1]) + 1 : 0;
}
/** Envoie un gros fichier. uri : envoi à reprendre ; noter(uri) : pour pouvoir le reprendre plus tard, même après fermeture. Renvoie l'identifiant du fichier s'il est connu. */
export async function envoyer(f, meta, { uri = null, noter = () => {}, suivi = () => {}, signal } = {}) {
  let o = 0, pas = 4 * BLOC, rates = 0, perdus = 0, incertain = !!uri;
  for (;;) {
    let r = null; try {
      if (incertain && uri) { o = await ou(uri, f.size, signal); if (o === Infinity) return null; if (o === null) { uri = null; o = 0; if (++perdus > 3) throw new Error('Envoi impossible'); } incertain = false; }
      if (!uri) {
        const d = await appel(`${ENVOI}?uploadType=resumable&fields=id`, { method: 'POST', headers: { 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': meta.mimeType, 'x-upload-content-length': String(f.size) }, body: JSON.stringify(meta), signal });
        uri = d.headers.get('location') ?? `${ENVOI}?uploadType=resumable&upload_id=${encodeURIComponent(d.headers.get('x-guploader-uploadid'))}`; o = 0; noter(uri);
      }
      const fin = Math.min(f.size, o + pas), t0 = performance.now(); suivi(o); r = await fetch(uri, { method: 'PUT', headers: { 'content-range': `bytes ${o}-${fin - 1}/${f.size}` }, body: f.slice(o, fin), signal });
      if (r.ok) { suivi(f.size); return (await r.json().catch(() => null))?.id ?? null; } if (r.status === 308) { const x = r.headers.get('range'); o = x ? Number(x.split('-')[1]) + 1 : fin; pas = ajuster(pas, performance.now() - t0); rates = 0; continue; }
    } catch (e) { if (signal?.aborted || !(e instanceof TypeError || e instanceof SansReseau)) throw e; }
    if (r?.status === 403 && /storageQuota/i.test(await r.text())) throw new Plein('Drive plein');
    incertain = true; if (++rates > 5) throw new SansReseau('Envoi interrompu'); await dodo(600 * 2 ** rates, signal);
  }
}
/** Télécharge un gros fichier par morceaux. */
export async function telecharger(id, taille, { suivi = () => {}, signal } = {}) {
  const l = []; let o = 0, pas = 4 * BLOC; while (o < taille) {
    const t0 = performance.now(), b = await (await appel(`${API}/${id}?alt=media`, { headers: { range: `bytes=${o}-${Math.min(taille, o + pas) - 1}` }, signal })).blob(); if (!b.size) throw new SansReseau('Morceau vide');
    l.push(b); o += b.size; pas = ajuster(pas, performance.now() - t0); suivi(o);
  }
  return new Blob(l);
}
