// Connexion avec Google : le petit serveur (serveur/index.js) face à un faux Google, puis les choix de sauvegarde.
import test from 'node:test'; import assert from 'node:assert/strict'; import fauxGoogle from './faux-google.cjs'; import serveur from '../serveur/index.js';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} }; globalThis.matchMedia ??= () => ({ matches: false }); globalThis.document ??= { addEventListener() {}, querySelector: () => null };
const O = 'https://braise.exemple', G = `${O}/montage/google/`, env = { GOOGLE_ID: 'id-essai', GOOGLE_SECRET: 'secret-essai', ASSETS: { fetch: async () => new Response('fichier du site') } };
const google = fauxGoogle(); globalThis.fetch = google.fetch;
const aller = (quoi, { cookie = '', methode = 'GET', origine, e = env } = {}) => serveur.fetch(new Request(G + quoi, { method: methode, headers: { ...(cookie && { cookie }), ...(origine && { origin: origine }) } }), e);
const cookies = (r) => r.headers.getSetCookie(), valeur = (r, nom) => cookies(r).find((c) => c.startsWith(nom))?.split(';')[0], ou = (r) => r.headers.get('location');
const connecter = async () => { const d = await aller('debut'), u = google.accord(ou(d)).slice(G.length), r = await aller(u, { cookie: valeur(d, '__Secure-braise-essai') }); return { d, u, r, session: valeur(r, '__Secure-braise-google') }; };

test('le site reste servi tel quel', async () => { assert.equal(await (await serveur.fetch(new Request(`${O}/montage/`), env)).text(), 'fichier du site'); assert.equal((await aller('autre')).status, 404); });
test('connexion : durable, cookie illisible par la page, accès limité aux fichiers de Braise', async () => {
  const { d, r, session } = await connecter(), q = new URL(ou(d)).searchParams; assert.equal(new URL(ou(d)).host, 'accounts.google.com'); assert.equal(q.get('scope'), 'openid email profile https://www.googleapis.com/auth/drive.file'); assert.equal(q.get('access_type'), 'offline'); assert.equal(q.get('redirect_uri'), `${G}retour`);
  assert.equal(ou(r), `${O}/montage/?google=ok`); for (const c of cookies(r)) assert.match(c, /Path=\/montage\/google\/;.*HttpOnly; Secure; SameSite/); assert.doesNotMatch(decodeURIComponent(session), /durable|awa|secret/i);
  const j = await aller('jeton', { cookie: session, methode: 'POST', origine: O }), x = await j.json(); assert.equal(j.status, 200); assert.match(x.jeton, /^jeton/); assert.equal(x.profil.email, 'awa@exemple.test'); assert.equal(j.headers.get('cache-control'), 'no-store'); assert.ok(!JSON.stringify(x).includes('durable'));
});
test('une demande qui ne vient pas de ce navigateur est refusée', async () => {
  const a = await aller('debut'), b = await aller('debut'), u = google.accord(ou(a)).slice(G.length); assert.match(ou(await aller(u)), /google=erreur/); assert.match(ou(await aller(u, { cookie: valeur(b, '__Secure-braise-essai') })), /google=erreur/);
  const { session } = await connecter(); assert.equal((await aller('jeton', { cookie: session, methode: 'POST', origine: 'https://ailleurs.exemple' })).status, 403); assert.equal((await aller('jeton', { cookie: session, methode: 'POST' })).status, 403); assert.equal((await aller('jeton', { cookie: session })).status, 404);
  assert.equal((await aller('jeton', { cookie: `${session.slice(0, -4)}AAAA`, methode: 'POST', origine: O })).status, 401);
});
test('refus, case Drive non cochée, connexion pas encore prête', async () => {
  const d = await aller('debut'), c = { cookie: valeur(d, '__Secure-braise-essai') }; assert.match(ou(await aller(google.accord(ou(d), true).slice(G.length), c)), /google=refus/);
  google.sansCase = true; const x = await connecter(); google.sansCase = false; assert.match(ou(x.r), /google=case/); assert.equal(x.session, undefined); assert.match(ou(await aller('debut', { e: { ...env, GOOGLE_SECRET: undefined } })), /google=bientot/);
});
test('mauvais code secret dans Cloudflare : « pas encore prête », et non une erreur passagère ; un espace collé avec ne gêne pas', async () => {
  const essai = async (GOOGLE_SECRET) => { const e = { ...env, GOOGLE_SECRET }, d = await aller('debut', { e }); return ou(await aller(google.accord(ou(d)).slice(G.length), { cookie: valeur(d, '__Secure-braise-essai'), e })); };
  assert.match(await essai('secret-ess'), /google=bientot/); assert.match(await essai(' secret-essai\n'), /google=ok/);
  const d = await aller('debut'), etat = new URL(ou(d)).searchParams.get('state'); assert.match(ou(await aller(`retour?code=faux&state=${etat}`, { cookie: valeur(d, '__Secure-braise-essai') })), /google=erreur/);
});
test('accès retiré chez Google : la page demande de se reconnecter ; déconnexion : le cookie est effacé', async () => {
  const { session } = await connecter(); google.autorisations.clear(); const r = await aller('jeton', { cookie: session, methode: 'POST', origine: O }); assert.equal(r.status, 401); assert.match(cookies(r)[0], /Max-Age=0/);
  assert.match(cookies(await aller('sortie', { methode: 'POST', origine: O }))[0], /^__Secure-braise-google=; .*Max-Age=0/);
});
test('sauvegarde : jamais une version récente écrasée', async () => {
  const { decider, empreinte } = await import('../public/montage/js/compte.js'), { integre } = await import('../public/montage/js/ui.js'); assert.equal(decider('a', undefined, undefined), 'envoyer'); assert.equal(decider('a', 'a', undefined), 'rien'); assert.equal(decider('b', 'a', 'a'), 'envoyer'); assert.equal(decider('a', 'b', 'a'), 'prendre'); assert.equal(decider('b', 'c', 'a'), 'deux'); assert.equal(decider('b', 'c', undefined), 'deux');
  const p = { id: 'x', nom: 'Essai', principale: [], modifie: 1, apercu: 'data:1', duree: 2 }; assert.equal(await empreinte(p), await empreinte({ ...p, modifie: 9, apercu: null, fiches: [] })); assert.notEqual(await empreinte(p), await empreinte({ ...p, nom: 'Autre' }));
  assert.ok(integre('Mozilla/5.0 (iPhone) AppleWebKit BytedanceWebview/d8a21c6 musical_ly_35')); assert.ok(!integre('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'));
});
test('fichiers rechoisis : retrouvés même renommés', async () => {
  const { apparier } = await import('../public/montage/js/absents.js'), f = [{ id: 1, nom: 'a.mov', taille: 10 }, { id: 2, nom: 'b.mov', taille: 20 }, { id: 3, nom: 'c.mov', taille: 30 }], x = apparier(f, [{ name: 'c.mov', size: 99 }, { name: 'IMG_1.mov', size: 20 }, { name: 'a.mov', size: 10 }, { name: 'z.mov', size: 5 }]);
  assert.deepEqual(x.paires.map(([a, b]) => [a.id, b.name]), [[1, 'a.mov'], [2, 'IMG_1.mov'], [3, 'c.mov']]); assert.deepEqual(x.reste.map((r) => r.name), ['z.mov']);
});
