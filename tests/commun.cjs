// Navigateur, vidéo d'essai et mesures partagés par les parcours de l'éditeur vidéo.
const assert = require('assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const ok = (n) => console.log('✔', n), proche = (a, b, e, n = '') => assert.ok(Math.abs(a - b) <= e, `${n} ${a} ≠ ${b}`);

/** Lance chaque partie demandée (ou toutes) dans une page neuve. */
module.exports = (parties) => (async () => {
  const voulue = process.argv[2], remplacements = {}, serveur = require('./serveur.cjs')(remplacements); // remplacements : fichiers servis à la place des vrais
  if (voulue && !parties[voulue]) throw new Error(`Parties possibles : ${Object.keys(parties).join(', ')}`);
  await new Promise((r) => serveur.listen(0, r));
  const url = `http://localhost:${serveur.address().port}/montage/`, nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await nav.newContext({ locale: 'fr-FR', viewport: { width: 1300, height: 820 } }), page = await ctx.newPage(), erreurs = [], dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'braise-'));
  page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('INFO:') && erreurs.push(m.text()));
  const ouvrir = async () => { await page.goto(url); await page.waitForSelector('html[data-pret]', { state: 'attached' }); };
  const importer = async (sel, l) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click(sel)]); await c.setFiles(l); if (sel === '#nouveau') { await page.waitForSelector('#atelier:not([hidden])'); await page.waitForSelector('.preparation', { state: 'detached' }); } };
  const outil = (t) => page.click(`.outil:has-text("${t}")`), app = (f, a) => page.evaluate(f, a);
  await ouvrir();
  assert.ok(await app(() => crossOriginIsolated));

  // Vidéo d'essai fabriquée par l'appli : 1 s, son à 440 Hz, moitié rouge puis moitié bleue
  const essai = path.join(dossier, 'essai.mp4');
  fs.writeFileSync(essai, Buffer.from(await app(async () => {
    const { P, lireFichier, exporter } = app.outilsTests, { wav } = await import('./js/son.js');
    const image = async (coul) => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); x.fillStyle = coul; x.fillRect(0, 0, 320, 180); x.fillStyle = '#fff'; x.fillRect(140, 70, 40, 40); return lireFichier(new File([await new Promise((r) => c.toBlob(r))], 'i.png', { type: 'image/png' }), { temporaire: true }); };
    const b = new AudioBuffer({ length: 48000, numberOfChannels: 1, sampleRate: 48000 }), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / 48000);
    const son = await lireFichier(new File([wav(b)], 's.wav', { type: 'audio/wav' }), { temporaire: true }), p = P.nouveauProjet();
    for (const c of ['#d02020', '#2020d0']) p.principale.push(P.nouveauClip('image', { media: (await image(c)).id, a: 0.5 }));
    p.sons.push(P.nouveauClip('son', { media: son.id, a: 1 })); P.enchainer(p);
    const x = await exporter(p, { l: 320, h: 180, ips: 30, fluide: false });
    return [...new Uint8Array(await x.fichier.arrayBuffer())];
  })));
  // Relit un fichier : durée, images, couleur moyenne à certains instants
  const analyser = (instants) => app(async (instants) => {
    const MB = await import('./vendor/mediabunny-1.66.8-2.js'), x = app.dernierExport, i = new MB.Input({ source: new MB.BlobSource(x.fichier), formats: MB.ALL_FORMATS }), v = await i.getPrimaryVideoTrack(), s = new MB.VideoSampleSink(v), c = document.createElement('canvas'); c.width = 16; c.height = 9; const g = c.getContext('2d', { willReadFrequently: true });
    const coul = []; for (const t of instants) { const f = await s.getSample(t); f.draw(g, 0, 0, 16, 9); f.close(); coul.push([...g.getImageData(2, 1, 1, 1).data.slice(0, 3)]); }
    const st = await v.computePacketStats(); return { l: await v.getDisplayWidth(), h: await v.getDisplayHeight(), images: st.packetCount, ips: st.averagePacketRate, duree: await v.computeDuration(), son: !!(await i.getPrimaryAudioTrack()), coul };
  }, instants);
  const rouge = (c) => assert.ok(c[0] > 120 && c[2] < 90, `rouge attendu : ${c}`), bleu = (c) => assert.ok(c[2] > 120 && c[0] < 90, `bleu attendu : ${c}`);
  // Luminosité moyenne de l'aperçu, en tout et sur les bords gauche et haut
  const clarte = () => app(() => { const c = app.capture(96), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, moy = (f) => { let s = 0, n = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (f(x, y)) { const i = (y * c.width + x) * 4; s += d[i] + d[i + 1] + d[i + 2]; n++; } return s / n / 3; }; return { tout: moy(() => true), haut: moy((x, y) => y < 6), gauche: moy((x) => x < 4), l: c.width, h: c.height }; });
  const fermer = async (x) => { await nav.close(); serveur.close(); fs.rmSync(dossier, { recursive: true }); if (x) throw x; };
  try {
    for (const [nom, fn] of Object.entries(parties)) if (!voulue || voulue === nom) { await ouvrir(); await fn({ page, ctx, remplacements, erreurs, url, app, outil, importer, ouvrir, essai, dossier, analyser, rouge, bleu, clarte }); }
    assert.deepEqual(erreurs, []); ok('aucune erreur JavaScript');
  } catch (e) { return fermer(e); }
  await fermer();
})().catch((e) => { console.error('✘', e); process.exit(1); });
Object.assign(module.exports, { assert, fs, path, ok, proche });
