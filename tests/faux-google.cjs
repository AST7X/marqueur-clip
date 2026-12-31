// Faux Google, en mémoire : page d'accord, jetons et Drive (envois par morceaux compris). Rien ne sort de l'ordinateur.
module.exports = () => {
  const g = { fichiers: new Map(), autorisations: new Map(), jetons: new Set(), codes: new Map(), envois: new Map(), demandes: [], sansCase: false, plein: false, coupures: 0, n: 0 };
  const nouveau = (p) => `${p}${++g.n}`, json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } }), b64 = (x) => Buffer.from(x).toString('base64url');
  const PROFIL = { name: 'Awa Essai', email: 'awa@exemple.test', picture: '' };
  const vue = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, appProperties: f.appProperties, ...(f.corps && { size: String(f.corps.length) }) });
  /** Page d'accord : renvoie l'adresse où Google renvoie la personne. */
  g.accord = (url, refus = false) => {
    const q = new URL(url).searchParams, retour = new URL(q.get('redirect_uri')); retour.searchParams.set('state', q.get('state')); if (refus) { retour.searchParams.set('error', 'access_denied'); return retour.href; }
    const code = nouveau('code'); g.codes.set(code, { defi: q.get('code_challenge'), retour: q.get('redirect_uri'), scope: g.sansCase ? 'openid email profile' : q.get('scope') }); retour.searchParams.set('code', code); return retour.href;
  };
  g.fetch = async (url, o = {}) => {
    const u = new URL(url), H = new Headers(o.headers), corps = o.body == null ? Buffer.alloc(0) : Buffer.from(await new Response(o.body).arrayBuffer()), methode = o.method ?? 'GET'; g.demandes.push(`${methode} ${u.pathname}`);
    if (u.host === 'oauth2.googleapis.com') {
      const q = new URLSearchParams(corps.toString()); if (q.get('client_secret') !== 'secret-essai') return json({ error: 'invalid_client' }, 401);
      const jeton = () => { const j = nouveau('jeton'); g.jetons.add(j); return j; };
      if (q.get('grant_type') === 'refresh_token') return g.autorisations.has(q.get('refresh_token')) ? json({ access_token: jeton(), expires_in: 3600 }) : json({ error: 'invalid_grant' }, 400);
      const c = g.codes.get(q.get('code')); g.codes.delete(q.get('code')); const defi = b64(require('crypto').createHash('sha256').update(q.get('code_verifier') ?? '').digest()); if (!c || c.defi !== defi || c.retour !== q.get('redirect_uri')) return json({ error: 'invalid_grant' }, 400);
      const r = nouveau('durable'); g.autorisations.set(r, true); return json({ access_token: jeton(), refresh_token: r, expires_in: 3600, scope: c.scope, id_token: `x.${b64(JSON.stringify(PROFIL))}.x` });
    }
    const envoi = u.searchParams.get('upload_id'), id = u.pathname.match(/files\/([^/]+)$/)?.[1]; if (envoi) {
      const e = g.envois.get(envoi); if (!e) return json({}, 404); const [, a, , t] = H.get('content-range').match(/bytes (?:(\d+)-(\d+)|\*)\/(\d+)/); if (g.coupures > 0 && a !== undefined && e.corps.length) { g.coupures--; return json({}, 503); }
      if (a !== undefined) { if (Number(a) !== e.corps.length) return json({}, 400); e.corps = Buffer.concat([e.corps, corps]); }
      if (e.corps.length < Number(t)) return new Response(null, { status: 308, headers: e.corps.length ? { range: `bytes=0-${e.corps.length - 1}` } : {} }); const f = { ...e.meta, id: nouveau('f'), corps: e.corps }; g.fichiers.set(f.id, f); g.envois.delete(envoi); return json({ id: f.id });
    }
    if (!g.jetons.has(H.get('authorization')?.slice(7))) return json({ error: { code: 401 } }, 401); if (g.plein && u.pathname.startsWith('/upload')) return json({ error: { errors: [{ reason: 'storageQuotaExceeded' }] } }, 403);
    if (u.searchParams.get('uploadType') === 'resumable') { const e = nouveau('envoi'); g.envois.set(e, { meta: JSON.parse(corps), corps: Buffer.alloc(0) }); return new Response(null, { headers: { location: `https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=${e}` } }); }
    if (id && !g.fichiers.has(id)) return json({}, 404);
    if (u.searchParams.get('uploadType') === 'multipart') { const b = H.get('content-type').match(/boundary=(.+)/)[1], [, m, c] = corps.toString('latin1').split(`--${b}`).map((x) => Buffer.from(x.slice(x.indexOf('\r\n\r\n') + 4, -2), 'latin1')), f = { ...g.fichiers.get(id), ...JSON.parse(m), corps: c }; f.id ??= nouveau('f'); g.fichiers.set(f.id, f); return json({ id: f.id }); }
    if (methode === 'POST') { const f = { ...JSON.parse(corps), id: nouveau('d') }; g.fichiers.set(f.id, f); return json({ id: f.id }); } if (methode === 'PATCH') { Object.assign(g.fichiers.get(id), JSON.parse(corps)); return json({ id }); }
    if (!id) return json({ files: [...g.fichiers.values()].filter((f) => !f.trashed).map(vue) });
    const f = g.fichiers.get(id), m = H.get('range')?.match(/bytes=(\d+)-(\d+)/); return m ? new Response(f.corps.subarray(Number(m[1]), Number(m[2]) + 1), { status: 206 }) : new Response(f.corps);
  };
  return g;
};
