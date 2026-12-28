// Connexion Twitch, démarrage automatique et clips, face à une fausse API Twitch.
const path = require('path'), assert = require('assert/strict');
const { chromium, devices } = require('playwright');
const serveur = require('./serveur.cjs')({ '/config.js': "export const TWITCH_CLIENT_ID = 'client-test';" });
const captures = process.env.CAPTURES;
const vignette = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 9"><rect width="16" height="9" fill="#456"/></svg>');

(async () => {
  await new Promise((ok) => serveur.listen(0, ok));
  const url = `http://localhost:${serveur.address().port}/`;
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ ...devices['iPhone 14'], defaultBrowserType: 'chromium', locale: 'fr-FR' });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  const T0 = new Date('2026-12-20T20:00:00Z').getTime();
  await page.clock.install({ time: T0 });
  await page.addInitScript(() => Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { const e = new EventTarget(); e.release = async () => e.dispatchEvent(new Event('release')); return e; } } }));

  // Fausse API
  const tw = { stream: null, clips: [], pret: false, statut: 200, coupure: false, crees: [] };
  await ctx.route('https://id.twitch.tv/**', (r) => {
    const q = new URL(r.request().url()).searchParams;
    assert.equal(q.get('client_id'), 'client-test'); assert.equal(q.get('scope'), 'clips:edit'); assert.equal(q.get('redirect_uri'), url);
    r.fulfill({ status: 302, headers: { location: `${url}#access_token=jeton&scope=clips%3Aedit&state=${tw.mauvaisEtat ? 'x' : q.get('state')}&token_type=bearer` } });
  });
  await ctx.route('https://clips.twitch.tv/**', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#222">' }));
  await ctx.route('https://images.test/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: vignette }));
  await ctx.route('https://api.twitch.tv/**', (r) => {
    const q = r.request(), u = new URL(q.url()), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (tw.coupure) return r.abort();
    const ok = (data, status = 200) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify({ data }) });
    if (tw.statut !== 200) return ok([], tw.statut);
    assert.equal(q.headers().authorization, 'Bearer jeton');
    if (u.pathname === '/helix/users') return ok([{ id: '42', display_name: 'ast7x' }]);
    if (u.pathname === '/helix/streams') return ok(tw.stream ? [tw.stream] : []);
    if (u.pathname === '/helix/videos') return ok(tw.vod ? [tw.vod] : []);
    if (u.pathname === '/helix/clips' && q.method() === 'POST') {
      const id = `Clip${tw.crees.length + 1}`;
      tw.crees.push(Object.fromEntries(u.searchParams));
      tw.clips.push({ id, title: u.searchParams.get('title'), url: `https://clips.twitch.tv/${id}`, thumbnail_url: 'https://images.test/a.svg', duration: 60, created_at: new Date(T0 + tw.crees.length * 1000).toISOString() });
      return ok([{ id, edit_url: `https://clips.twitch.tv/${id}/edit` }], 202);
    }
    if (u.pathname === '/helix/clips') { const ids = u.searchParams.getAll('id'); return ok(tw.pret ? tw.clips.filter((c) => !ids.length || ids.includes(c.id)) : []); }
    return ok([], 404);
  });

  const texte = (s) => page.locator(s).innerText();
  const attendre = (s, t) => page.locator(s, { hasText: t }).waitFor({ timeout: 5000 }).catch(async () => { throw new Error(`« ${t} » attendu dans ${s}, trouvé « ${await texte(s).catch(() => '(absent)')} »`); });
  const photo = (n) => captures && page.screenshot({ path: path.join(captures, `${n}.png`), fullPage: true });
  const etape = (n) => console.log('✔', n);
  const avancer = (t) => page.clock.runFor(t);

  await page.goto(url);
  await attendre('#twitch-etat', 'chaque marque crée un clip');
  tw.mauvaisEtat = true;
  await page.tap('#twitch-bouton');
  await attendre('#message', 'impossible');
  assert.match(await texte('#twitch-bouton'), /Connecter/);
  tw.mauvaisEtat = false;
  await page.tap('#twitch-bouton');
  await attendre('#twitch-etat', 'ast7x');
  assert.equal(page.url(), url, 'le jeton ne reste pas dans l’adresse');
  await photo('t1-connecte');
  etape('connexion, réponse falsifiée refusée');

  // Le live a commencé il y a 10 min, téléphone éteint
  tw.stream = { id: 's1', started_at: new Date(T0 - 600_000).toISOString() };
  await page.reload();
  await page.waitForSelector('#direct:visible');
  assert.match(await texte('#chrono'), /^0:10:\d\d$/);
  etape('live détecté à l’ouverture, chrono calé sur Twitch');

  await page.tap('#categories [data-c=drole]');
  await attendre('#derniere', 'clip dans un instant');
  await avancer(11_000);
  await attendre('#derniere', 'clip en création');
  assert.equal(tw.crees[0].duration, '60'); assert.equal(tw.crees[0].broadcaster_id, '42');
  assert.match(tw.crees[0].title, /^Drôle à 0:09:\d\d$/);
  tw.pret = true;
  await avancer(5500);
  await attendre('#derniere', 'clip créé');
  await photo('t2-direct');
  await page.tap('#marquer');
  await page.tap('#annuler');
  await avancer(12_000);
  assert.equal(tw.crees.length, 1, 'marque annulée : pas de clip');
  tw.coupure = true;
  await page.tap('#marquer');
  await avancer(15_000);
  await attendre('#derniere', 'clip dans un instant');
  tw.coupure = false;
  await avancer(9000);
  await attendre('#derniere', /clip (en création|créé)/);
  assert.equal(tw.crees.length, 2);
  etape('clips de 60 s, annulation, reprise après coupure réseau');

  tw.statut = 404;
  await page.tap('#categories [data-c=fail]');
  await avancer(11_000);
  await attendre('#derniere', 'clip raté');
  tw.statut = 401;
  await avancer(31_000);
  await page.waitForSelector('#reconnecter:visible');
  tw.statut = 200;
  await page.tap('#reconnecter');
  await attendre('#message', 'connecté');
  assert.ok(await page.isVisible('#direct'));
  etape('clip refusé signalé, reconnexion pendant le live');

  // Fin sur la console : l'appli termine seule, avec la vraie durée et la VOD
  tw.stream = null;
  tw.vod = { id: '2345678901', stream_id: 's1', created_at: new Date(T0 - 600_000).toISOString(), duration: '14m20s' };
  await avancer(31_000);
  assert.ok(await page.isVisible('#direct'), 'une courte coupure ne termine pas le live');
  await avancer(130_000);
  await page.waitForSelector('#revue:visible');
  assert.match(await texte('#revue-resume'), /durée 0:14:20, 3 moments/);
  assert.equal(await page.inputValue('#vod'), 'https://www.twitch.tv/videos/2345678901');
  assert.equal(await page.locator('#moments .clip-image').count(), 2);
  assert.match(await texte('#moments li:nth-child(3)'), /Clip non créé/);
  await photo('t3-revue');
  await page.locator('#moments .clip-image').first().tap();
  assert.match(await page.getAttribute('#moments iframe', 'src'), /embed\?clip=Clip1&parent=localhost/);
  etape('fin automatique, VOD trouvée, clips lus dans l’appli');

  await page.tap('.retour');
  await page.waitForSelector('#clips .clip-image');
  assert.equal(await page.locator('#clips li').count(), 2);
  await photo('t4-accueil');

  // Terminé à la main alors que Twitch annonce encore le live : il ne redémarre pas
  tw.stream = { id: 's2', started_at: new Date(await page.evaluate(() => Date.now() - 5000)).toISOString() };
  await avancer(31_000);
  await page.waitForSelector('#direct:visible');
  await page.tap('#terminer'); await page.tap('dialog [value=oui]');
  await avancer(61_000);
  assert.ok(await page.isVisible('#revue'));
  await page.tap('.retour');
  // Démarré à la main avant l'annonce de Twitch : recalé
  tw.stream = null;
  await page.tap('#demarrer');
  await page.tap('#marquer');
  tw.stream = { id: 's3', started_at: new Date(await page.evaluate(() => Date.now() - 60_000)).toISOString() };
  await avancer(31_000);
  assert.match(await texte('#chrono'), /^0:01:3\d$/);
  assert.match(await texte('#derniere'), /^0:00:3\d/);
  etape('liste des clips, arrêt manuel respecté, départ manuel recalé');

  assert.deepEqual(erreurs, []);
  await nav.close(); serveur.closeAllConnections(); serveur.close();
  console.log('Twitch : tout est bon.');
})().catch((e) => { console.error(e); process.exit(1); });
