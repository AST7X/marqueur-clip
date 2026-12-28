// Parcours complet dans un vrai navigateur (nécessite Playwright).
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium, devices } = require('playwright');
const racine = path.join(__dirname, '../public');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const serveur = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  const f = path.join(racine, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' });
  fs.createReadStream(f).pipe(r);
});
const captures = process.env.CAPTURES;

(async () => {
  await new Promise((ok) => serveur.listen(0, ok));
  const url = `http://localhost:${serveur.address().port}/`;
  const nav = await chromium.launch();
  const ctx = await nav.newContext({ ...devices['Pixel 7'], locale: 'fr-FR', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await page.clock.install({ time: new Date('2026-12-20T20:00:00') });
  await page.addInitScript(() => {
    window.vibrations = []; window.verrous = 0;
    navigator.vibrate = (m) => { vibrations.push(m); return true; };
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { verrous++; const e = new EventTarget(); e.release = async () => e.dispatchEvent(new Event('release')); window.verrou = e; return e; } } });
  });
  const photo = (n) => captures && page.screenshot({ path: path.join(captures, `${n}.png`) });
  const texte = (s) => page.locator(s).innerText();
  const etape = (n) => console.log('✔', n);

  await page.goto(url);
  await photo('1-accueil-vide');
  await page.tap('#demarrer');
  assert.equal(await texte('#chrono'), '0:00:00');
  assert.equal(await page.evaluate(() => verrous), 1);
  assert.match(await texte('#ecran'), /reste allumé/);
  etape('démarrage, écran maintenu allumé');

  await page.clock.fastForward('01:02:33');
  await page.tap('#marquer');
  assert.match(await texte('#derniere'), /1:02:03 Autre, 1 moment$/);
  assert.deepEqual(await page.evaluate(() => vibrations), [120]);
  await page.tap('#categories [data-c=drole]');
  assert.match(await texte('#derniere'), /1:02:03 Drôle, 1 moment$/);
  await photo('2-direct');
  etape('MARQUER : recul de 30 s, vibration, puis catégorie précisée');

  await page.tap('#marquer');
  assert.match(await texte('#derniere'), /1 moment$/, 'double appui involontaire ignoré après < 700 ms');
  await page.clock.fastForward(60_000);
  await page.tap('#categories [data-c=fail]');
  assert.match(await texte('#derniere'), /1:03:03 Fail, 2 moments$/);
  await page.clock.fastForward(60_000);
  await page.selectOption('#direct .recul', '60');
  // Doigt qui glisse : pointerdown suffit
  await page.dispatchEvent('#marquer', 'pointerdown', { button: 0 });
  assert.match(await texte('#derniere'), /1:03:33 Autre, 3 moments$/);
  await page.tap('#annuler');
  assert.match(await texte('#derniere'), /2 moments$/);
  await page.tap('#message button');
  assert.match(await texte('#derniere'), /3 moments$/);
  await page.tap('#annuler');
  etape('catégorie directe, recul réglable, annuler et rétablir');

  await page.evaluate(() => { verrou.release(); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForFunction(() => verrous === 2);
  await page.clock.fastForward('02:00:00');
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  serveur.closeAllConnections(); await new Promise((ok) => serveur.close(ok)); // vraie coupure
  await page.reload();
  assert.match(await texte('#chrono'), /^3:04:3\d$/);
  assert.match(await texte('#derniere'), /1:03:03 Fail, 2 moments$/);
  assert.ok(await page.evaluate(() => document.fonts.ready.then(() => document.fonts.check('16px Archivo'))));
  etape('rechargement hors ligne : chrono juste, marques gardées, écran reverrouillé');

  const vp = page.viewportSize();
  await photo('3-direct-recharge');
  for (const [w, h] of [[320, 568], [844, 390]]) {
    await page.setViewportSize({ width: w, height: h });
    const b = await page.locator('#marquer').boundingBox();
    assert.ok(b.height >= 180 && b.y + b.height <= h && b.x + b.width <= w, `bouton visible en ${w}x${h} : ${JSON.stringify(b)}`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await photo(`direct-${w}`);
  }
  await page.setViewportSize(vp);

  await page.tap('#terminer');
  await photo('4-confirmer');
  await page.tap('dialog [value=non]');
  assert.ok(await page.isVisible('#direct'));
  await page.tap('#terminer');
  await page.tap('dialog [value=oui]');
  await page.waitForSelector('#revue:visible');
  assert.equal(await page.locator('#moments li').count(), 2);
  etape('fin du live avec confirmation');

  await page.fill('#moments li:first-child textarea', 'Fou rire <b>général</b>');
  await page.locator('#moments li').nth(1).locator('select').selectOption('action');
  await page.fill('#vod', 'https://twitch.tv/pseudo');
  assert.match(await texte('#vod-aide'), /non reconnu/);
  assert.equal(await page.locator('#moments a[href]').count(), 0);
  await page.fill('#vod', 'https://m.twitch.tv/videos/2345678901?t=0h0m5s');
  const lien = () => page.getAttribute('#moments li:first-child a', 'href');
  assert.equal(await lien(), 'https://www.twitch.tv/videos/2345678901?t=1h02m03s');
  await page.tap('[data-pas="10"]');
  assert.equal(await lien(), 'https://www.twitch.tv/videos/2345678901?t=1h02m13s');
  await page.fill('#decalage', '-1:30'); await page.press('#decalage', 'Enter');
  assert.equal(await lien(), 'https://www.twitch.tv/videos/2345678901?t=1h00m33s');
  await photo('5-revue');
  await page.tap('#copier');
  await page.waitForSelector('#message:visible');
  const copie = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(copie, /1:00:33 Drôle : Fou rire <b>général<\/b>\nhttps:.*1h00m33s\n1:01:33 Action\n/);
  etape('notes, catégorie, lien VOD, décalage, copie');

  await page.reload();
  assert.equal(await page.inputValue('#moments li:first-child textarea'), 'Fou rire <b>général</b>');
  assert.equal(await page.inputValue('#decalage'), '−1:30');
  await page.locator('.oter').first().tap();
  assert.equal(await page.locator('#moments li').count(), 1);
  await page.tap('#message button');
  assert.equal(await page.locator('#moments li').count(), 2);
  await page.tap('.retour');
  await page.waitForSelector('#historique li');
  await photo('6-accueil');
  await page.tap('#historique a');
  await page.tap('#supprimer-live');
  assert.equal(await page.locator('#historique li').count(), 0);
  await page.tap('#message button');
  assert.equal(await page.locator('#historique li').count(), 1);
  etape('historique, suppression et rétablissement');

  assert.deepEqual(erreurs, []);
  await nav.close();
  console.log('Tout est bon.');
})().catch((e) => { console.error(e); process.exit(1); });
