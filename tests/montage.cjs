// Parcours de l'éditeur vidéo dans un vrai navigateur (nécessite Playwright). Usage : node tests/montage.cjs [montage|son|4k|iphone|pannes]
const assert = require('assert/strict'), fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const serveur = require('./serveur.cjs')(), partie = process.argv[2], ok = (n) => console.log('✔', n), proche = (a, b, e, n = '') => assert.ok(Math.abs(a - b) <= e, `${n} ${a} ≠ ${b}`);

(async () => {
  await new Promise((r) => serveur.listen(0, r));
  const url = `http://localhost:${serveur.address().port}/montage/`, nav = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await nav.newContext({ locale: 'fr-FR', viewport: { width: 1300, height: 820 } }), page = await ctx.newPage(), erreurs = [], dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'braise-'));
  page.on('pageerror', (e) => erreurs.push(e.message));
  const ouvrir = async () => { await page.goto(url); await page.waitForSelector('html[data-pret]', { state: 'attached' }); };
  const importer = async (sel, l) => { const [c] = await Promise.all([page.waitForEvent('filechooser'), page.click(sel)]); await c.setFiles(l); };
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
    const MB = await import('./vendor/mediabunny.js'), x = app.dernierExport, i = new MB.Input({ source: new MB.BlobSource(x.fichier), formats: MB.ALL_FORMATS }), v = await i.getPrimaryVideoTrack(), s = new MB.VideoSampleSink(v), c = document.createElement('canvas'); c.width = 16; c.height = 9; const g = c.getContext('2d', { willReadFrequently: true });
    const coul = []; for (const t of instants) { const f = await s.getSample(t); f.draw(g, 0, 0, 16, 9); f.close(); coul.push([...g.getImageData(2, 1, 1, 1).data.slice(0, 3)]); }
    const st = await v.computePacketStats(); return { l: await v.getDisplayWidth(), h: await v.getDisplayHeight(), images: st.packetCount, ips: st.averagePacketRate, duree: await v.computeDuration(), son: !!(await i.getPrimaryAudioTrack()), coul };
  }, instants);
  const rouge = (c) => assert.ok(c[0] > 120 && c[2] < 90, `rouge attendu : ${c}`), bleu = (c) => assert.ok(c[2] > 120 && c[0] < 90, `bleu attendu : ${c}`);

  if (!partie || partie === 'montage') {
    await importer('#nouveau', [essai, essai]); await page.waitForSelector('.r-principale .clip >> nth=1');
    proche(await app(() => app.outilsTests.P.dureeProjet(app.p)), 2, 0.06, 'durée');
    ok('nouveau montage, deux vidéos à la suite');

    await app(() => app.aller(0.4)); await page.click('.r-principale .clip >> nth=0'); await page.keyboard.press('s');
    assert.equal(await page.locator('.r-principale .clip').count(), 3);
    await page.keyboard.press('Control+z'); assert.equal(await page.locator('.r-principale .clip').count(), 2);
    await page.keyboard.press('Control+Shift+z'); assert.equal(await page.locator('.r-principale .clip').count(), 3);
    await page.keyboard.press('Control+z');
    ok('couper, annuler, refaire');

    const b = await page.locator('.r-principale .clip >> nth=0').boundingBox();
    await page.mouse.click(b.x + b.width * 0.6, b.y + 30); const q = await page.locator('.poignee.droite').boundingBox();
    await page.mouse.move(q.x + 8, q.y + 30); await page.mouse.down(); await page.mouse.move(q.x + 8 - b.width / 2, q.y + 30, { steps: 5 }); await page.mouse.up();
    proche(await app(() => app.outilsTests.P.dureeClip(app.p.principale[0])), 0.5, 0.08, 'rogné');
    await page.keyboard.press('Control+z');
    const [un, deux] = await app(() => app.p.principale.map((c) => c.id)), d2 = await page.locator('.r-principale .clip >> nth=1').boundingBox();
    await page.mouse.move(d2.x + 60, d2.y + 30); await page.mouse.down(); await page.mouse.move(d2.x - 300, d2.y + 30, { steps: 8 }); await page.mouse.up();
    assert.deepEqual(await app(() => app.p.principale.map((c) => c.id)), [deux, un]);
    ok('raccourcir et déplacer à la souris');

    await page.keyboard.press('Escape'); await page.click('.jonction'); await page.click('.grille button:has-text("Volet")'); assert.equal(await app(() => app.p.principale[0].transition.nom), 'volet');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await outil('Texte'); await page.click('.styles button:has-text("Contour")'); await page.fill('#panneau textarea', 'Salut'); await page.locator('#panneau textarea').blur();
    assert.equal(await app(() => app.p.calques[0].texte), 'Salut');
    const e = await page.locator('#cadre').boundingBox(), av = await app(() => app.clip.x);
    await page.mouse.move(e.x + e.width / 2, e.y + e.height / 2); await page.mouse.down(); await page.mouse.move(e.x + e.width / 2 + 80, e.y + e.height / 2, { steps: 4 }); await page.mouse.up();
    assert.ok(await app(() => app.clip.x) > av + 0.05); ok('transition, texte déplacé dans l’image');

    await app(() => app.aller(0)); await page.click('#jouer'); await page.waitForFunction(() => app.t > 0.5); await page.click('#jouer'); assert.equal(await page.getAttribute('#jouer', 'aria-label'), 'Lire'); ok('lecture et pause');

    const place = () => app(() => { const t = document.querySelector('#tete').getBoundingClientRect(), c = document.querySelector('.r-principale .clip').getBoundingClientRect(); return (t.left + t.width / 2 - c.left) / (c.width / app.outilsTests.P.dureeClip(app.p.principale[0])); });
    for (const v of [{ width: 844, height: 390 }, { width: 390, height: 844 }, { width: 1300, height: 820 }]) { await page.setViewportSize(v); await page.waitForTimeout(250); proche(await place(), await app(() => app.t), 0.05, 'frise calée après rotation'); }
    await app(() => app.selectionner(null)); await outil('Filtres'); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(250); assert.ok((await page.locator('#apercu').boundingBox()).height > 200, 'aperçu visible à côté du panneau');
    await page.keyboard.press('Escape'); await page.setViewportSize({ width: 1300, height: 820 }); ok('rotation du téléphone, aperçu visible avec un panneau ouvert');

    await page.waitForTimeout(900); await page.click('#quitter'); await page.waitForSelector('.projet');
    await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(500); await ctx.setOffline(true);
    await ouvrir(); await page.click('.projet'); await page.waitForSelector('.r-texte .clip'); assert.equal(await page.locator('.r-principale .clip').count(), 2);
    await ctx.setOffline(false); ok('montage retrouvé après fermeture, même hors ligne');

    await page.click('.r-principale .clip >> nth=0', { position: { x: 40, y: 30 } }); await outil('À l’envers'); await page.waitForSelector('dialog[open]', { state: 'detached' });
    await page.click('#exporter'); await page.click('.fenetre button:has(span:text-is("1080p"))'); await page.click('.fenetre button:has(span:text-is("30"))'); await page.click('.fenetre button:has-text("Haute")');
    await page.click('.fenetre .actions .principal'); await page.waitForSelector('button:has-text("Enregistrer la vidéo")', { timeout: 60000 });
    const r = await analyser([0, 0.2, 0.62, 1.5, 1.8]); assert.deepEqual([r.l, r.h], [1920, 1080]); proche(r.duree, 2, 0.08, 'durée export'); assert.ok(r.son);
    bleu(r.coul[0]); bleu(r.coul[1]); rouge(r.coul[2]); bleu(r.coul[4]); ok('clip à l’envers, export 1080p avec son');
  }

  if (!partie || partie === 'son') {
    // Fréquence dominante et niveau d'un mélange, selon les réglages du clip
    const mesure = (plus) => app(async ([octets, plus]) => {
      const { P, lireFichier } = app.outilsTests, { melanger } = await import('./js/son.js'), m = await lireFichier(new File([new Uint8Array(octets)], 'e.mp4'), { temporaire: true }), p = P.nouveauProjet(); p.principale = [P.nouveauClip('video', { media: m.id, a: m.duree, ...plus })]; P.enchainer(p);
      const D = P.dureeProjet(p), b = await melanger(p, 0, D), d = b.getChannelData(0), i0 = Math.round(d.length * 0.3), i1 = Math.round(d.length * 0.7); let z = 0, e = 0; for (let i = i0; i < i1; i++) { if (d[i - 1] < 0 && d[i] >= 0) z++; e += d[i] ** 2; }
      return { hz: z / ((i1 - i0) / 48000), niveau: Math.sqrt(e / (i1 - i0)), duree: D };
    }, [[...fs.readFileSync(essai)], plus]);
    const n = await mesure({}); proche(n.hz, 440, 8, 'normal'); proche(n.niveau, 0.283, 0.03, 'niveau');
    const x2 = await mesure({ vitesse: 2 }); proche(x2.hz, 440, 15, 'x2 voix gardée'); proche(x2.duree, 0.5, 0.05); proche(x2.niveau, 0.283, 0.06, 'niveau x2');
    const lent = await mesure({ vitesse: 0.5 }); proche(lent.hz, 440, 15, 'x0,5'); proche((await mesure({ vitesse: 2, garderTon: false })).hz, 880, 20, 'x2 aigu');
    proche((await mesure({ voix: 'aigu' })).hz, 550, 20, 'voix aiguë'); proche((await mesure({ volume: 0.5 })).niveau, 0.141, 0.02, 'volume'); ok('vitesse, hauteur de voix et volume');
    const deb = await app(async () => { const { debruiter } = await import('./js/son.js'), N = 48000, d = Float32Array.from({ length: N }, (_, i) => 0.3 * Math.sin(i * 0.0576)), s = debruiter(d, new Float32Array(513)); let e = 0; for (let i = 2000; i < N - 2000; i++) e = Math.max(e, Math.abs(s[i] - d[i])); return e; });
    assert.ok(deb < 1e-3, `reconstruction ${deb}`);
    const rythme = await app(async () => { const { wav, trouverRythme } = await import('./js/son.js'), { lireFichier } = app.outilsTests, b = new AudioBuffer({ length: 48000 * 4, numberOfChannels: 1, sampleRate: 48000 }), d = b.getChannelData(0); for (let k = 0; k < 8; k++) for (let i = 0; i < 6000; i++) d[k * 24000 + 4800 + i] = 0.8 * Math.sin(i * 0.009) * Math.exp(-i / 1500); const m = await lireFichier(new File([wav(b)], 'r.wav'), { temporaire: true }); return trouverRythme(m, 0, 4); });
    assert.equal(rythme.length, 8); rythme.forEach((t, i) => proche(t, 0.1 + i * 0.5, 0.04, 'temps')); ok('débruitage sans perte, rythme trouvé');
    await importer('#nouveau', [essai]); await page.waitForSelector('.r-principale .clip');
    await outil('Son'); for (const b of ['Woosh', 'Pop']) { await page.evaluate(() => app.selectionner(null)); if (await app(() => app.ouvert !== 'audio')) await outil('Son'); await page.click(`#panneau button:has(span:text-is("${b}"))`); await page.waitForFunction((b) => app.p.sons.some((c) => app.outilsTests.medias.get(c.media).nom === b), b); }
    ok('bruitages ajoutés');
  }

  if (!partie || partie === '4k') {
    // Le bouton de l'accueil : une vidéo 30 i/s devient 4K 120 (extrait très court, le rendu logiciel est lent)
    const court = path.join(dossier, 'court.mp4');
    fs.writeFileSync(court, Buffer.from(await app(async (o) => { const { P, lireFichier, exporter } = app.outilsTests, m = await lireFichier(new File([new Uint8Array(o)], 'e.mp4'), { temporaire: true }), p = P.nouveauProjet(); p.principale = [P.nouveauClip('video', { media: m.id, de: 0.4, a: 0.6 })]; P.enchainer(p); return [...new Uint8Array(await (await exporter(p, { l: 320, h: 180, ips: 30 })).fichier.arrayBuffer())]; }, [...fs.readFileSync(essai)])));
    await importer('#convertir', [court]); await page.click('.fenetre .actions .principal'); await page.waitForSelector('button:has-text("Enregistrer la vidéo")', { timeout: 110000 });
    assert.doesNotMatch(await page.innerText('dialog'), /undefined|false|null/);
    const [t] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Enregistrer la vidéo")')]); assert.match(t.suggestedFilename(), /4K 120ips\.mp4$/);
    const r = await analyser([0, 0.19]); assert.deepEqual([r.l, r.h], [3840, 2160]); proche(r.ips, 120, 1, 'i/s'); assert.equal(r.images, 24); rouge(r.coul[0]); bleu(r.coul[1]);
    ok('conversion directe en 4K 120, première image comprise');
  }
  // Luminosité moyenne de l'aperçu, en tout et sur les bords gauche et haut
  const clarte = () => app(() => { const c = app.capture(96), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, moy = (f) => { let s = 0, n = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (f(x, y)) { const i = (y * c.width + x) * 4; s += d[i] + d[i + 1] + d[i + 2]; n++; } return s / n / 3; }; return { tout: moy(() => true), haut: moy((x, y) => y < 6), gauche: moy((x) => x < 4), l: c.width, h: c.height }; });

  if (!partie || partie === 'iphone') {
    // Conditions d'un téléphone : petit écran, vidéos lentes à s'ouvrir, moteur audio qui peut rester bloqué
    await page.setViewportSize({ width: 390, height: 700 });
    await app(() => { const jouer = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = async function () { await new Promise((r) => setTimeout(r, 500)); return jouer.call(this); }; });
    await importer('#nouveau', [essai, essai]); await page.waitForSelector('.r-principale .clip >> nth=1'); await page.waitForFunction(() => app.outilsTests.medias.get(app.p.principale[0].media).vignettes?.liste.length);
    await app(() => app.aller(0.2)); await page.waitForTimeout(5200); await page.click('#jouer');
    let noir = 0; for (let i = 0; i < 12; i++) { if ((await clarte()).tout < 20) noir++; await page.waitForTimeout(80); } assert.equal(noir, 0, 'écran noir au départ'); assert.ok(await app(() => app.t) > 0.3, 'le temps avance');
    await page.waitForSelector('#jouer[aria-label=Lire]', { timeout: 6000 }); proche(await app(() => app.t), await app(() => app.outilsTests.P.dureeProjet(app.p)), 0.01, 'arrêt à la fin'); ok('lecture relancée après une longue pause, jamais d’écran noir');

    await app(() => { Object.defineProperty(AudioContext.prototype, 'currentTime', { get: () => 1, configurable: true }); Object.defineProperty(AudioContext.prototype, 'state', { get: () => 'interrupted', configurable: true }); AudioContext.prototype.resume = () => new Promise(() => {}); });
    await app(() => app.aller(0)); await page.click('#jouer'); await page.waitForFunction(() => app.t > 0.8, null, { timeout: 5000 }); await page.click('#jouer'); ok('la vidéo se lance même si le son de l’appareil est bloqué');

    await outil('Format'); await page.click('.formats button:has-text("9:16")'); await page.waitForTimeout(300);
    let c = await clarte(); proche(c.l / c.h, 9 / 16, 0.02, 'cadre'); assert.ok(c.haut > 20 && c.gauche > 20, 'la vidéo remplit le cadre'); assert.notEqual(await app(() => getComputedStyle(document.querySelector('#apercu')).backgroundColor), 'rgb(0, 0, 0)');
    await page.click('#panneau button:has-text("Bords unis")'); await page.waitForTimeout(200); c = await clarte(); assert.ok(c.haut < 3 && c.tout > 5, 'vidéo entière');
    await page.click('#panneau button:has-text("Bords flous")'); await page.waitForTimeout(200); assert.ok((await clarte()).haut > 10, 'bords flous');
    await page.click('.formats button:has-text("Origine")'); proche((c = await clarte()).l / c.h, 16 / 9, 0.05, 'origine'); await page.click('#panneau [aria-label=Fermer]'); ok('formats : cadre visible, remplir, bords flous ou unis');

    const duree = await app(() => { const d = app.outilsTests.P.dureeProjet(app.p); app.aller(d); return d; });
    await outil('Couleurs'); assert.equal(await app(() => app.outilsTests.P.dureeProjet(app.p)), duree); await page.click('#panneau [aria-label=Fermer]'); await page.waitForTimeout(50); assert.equal(await app(() => app.p.calques.length), 0, 'réglage vide retiré');
    await app(() => app.selectionner(null)); await outil('Filtres'); await page.waitForTimeout(1500);
    const vues = await app(() => [...document.querySelectorAll('.grille canvas')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, 240, 240).data; let s = 0; for (let i = 0; i < d.length; i += 40) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 40) / 3; }));
    assert.equal(vues.length, 18); assert.ok(vues.every((v) => v > 25), `illustrations : ${vues.map(Math.round)}`);
    await page.click('.grille button:has-text("Noir et blanc")'); assert.equal(await app(() => app.clip.filtre.nom), 'noirblanc'); assert.equal(await app(() => app.outilsTests.P.dureeProjet(app.p)), duree); ok('chaque filtre a son illustration, même à la fin de la vidéo');
  }

  if (!partie || partie === 'pannes') {
    const export2s = (avant) => app(async ([octets, avant]) => {
      const { P, lireFichier, exporter } = app.outilsTests, m = await lireFichier(new File([new Uint8Array(octets)], 'e.mp4'), { temporaire: true }), p = P.nouveauProjet(), etapes = new Set();
      p.principale = [0, 1, 2, 3, 4].map(() => P.nouveauClip('video', { media: m.id, a: m.duree })); P.enchainer(p); const defaire = await new Function(`return (async () => { ${avant} })()`)();
      try { const x = await exporter(p, { l: 320, h: 180, ips: 120, fluide: false }, (s) => etapes.add(s.etape)); app.dernierExport = x; return { images: x.images, etapes: [...etapes] }; } catch (e) { return { erreur: e.message }; } finally { defaire?.(); }
    }, [[...fs.readFileSync(essai)], avant]);
    const verifier = async (r, nom) => { assert.equal(r.erreur, undefined, nom); const a = await analyser([0.2, 0.7, 2.2, 2.7, 4.7]); assert.equal(a.images, r.images); proche(a.duree, 5, 0.1, 'durée'); proche(a.ips, 120, 1, 'i/s'); assert.ok(a.son); [rouge, bleu, rouge, bleu, bleu].forEach((f, i) => f(a.coul[i])); ok(nom); };
    // La puce s'arrête deux fois en cours de route : l'export reprend à la dernière tranche complète, sans image perdue ni doublée
    let r = await export2s('const v = VideoEncoder.prototype.encode; let n = 0; VideoEncoder.prototype.encode = function (...a) { if (this.encodeQueueSize !== undefined && ++n > 10 && (n === 190 || n === 420)) { this.close(); throw new DOMException("Encoder failure", "EncodingError"); } return v.apply(this, a); }; return () => { VideoEncoder.prototype.encode = v; };');
    assert.ok(r.etapes?.includes('Petite reprise'), JSON.stringify(r)); await verifier(r, 'export repris après une panne de la puce');
    r = await export2s('const v = VideoEncoder.isConfigSupported; VideoEncoder.isConfigSupported = async (c) => (c.framerate > 60 ? { supported: false, config: c } : v.call(VideoEncoder, c)); return () => { VideoEncoder.isConfigSupported = v; };');
    await verifier(r, '120 images par seconde sur une puce qui n’en annonce que 60');
    r = await export2s('const p = FileSystemFileHandle.prototype, v = p.createWritable; delete p.createWritable; return () => { p.createWritable = v; };'); await verifier(r, 'écriture sans createWritable (anciens iPhone)');
    r = await export2s('const p = StorageManager.prototype, v = p.getDirectory; p.getDirectory = () => Promise.reject(new DOMException("non", "SecurityError")); return () => { p.getDirectory = v; };'); await verifier(r, 'export en mémoire (navigation privée)');
  }
  assert.deepEqual(erreurs, []); ok('aucune erreur JavaScript');
  await nav.close(); serveur.close(); fs.rmSync(dossier, { recursive: true });
})().catch((e) => { console.error('✘', e); process.exit(1); });
