// Parcours de l'éditeur vidéo dans un vrai navigateur (nécessite Playwright). Usage : node tests/montage.cjs [montage|son|vitesse|4k|iphone|pannes]
const { assert, fs, path, ok, proche } = require('./commun.cjs');

require('./commun.cjs')({
  async montage({ page, ctx, app, outil, importer, ouvrir, essai, dossier, analyser, rouge, bleu, clarte }) {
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
    await page.waitForTimeout(300); // la frise a fini de glisser
    const [un, deux] = await app(() => app.p.principale.map((c) => c.id)), d2 = await page.locator('.r-principale .clip >> nth=1').boundingBox();
    await page.mouse.move(d2.x + 60, d2.y + 30); await page.mouse.down(); await page.mouse.move(d2.x - 300, d2.y + 30, { steps: 8 }); await page.mouse.up();
    assert.deepEqual(await app(() => app.p.principale.map((c) => c.id)), [deux, un]);
    ok('raccourcir et déplacer à la souris');

    await page.keyboard.press('Escape'); await page.click('.jonction'); await page.click('.grille button:has-text("Volet")'); assert.equal(await app(() => app.p.principale[0].transition.nom), 'volet');
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await outil('Texte'); await page.click('#panneau .grille button:has(span:text-is("Contour"))'); await page.fill('#panneau textarea', 'Salut'); await page.locator('#panneau textarea').blur();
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
  },

  async vitesse({ page, app, importer, ouvrir, essai }) {
    // Le son de l'iPhone peut tomber en panne de trois façons : figé pour de bon, figé jusqu'à ce qu'on le relance, ou trop lent. L'image garde sa vitesse, et un lecteur de secours prend le relais.
    await page.addInitScript(() => {
      const d = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime'), arret = AudioContext.prototype.suspend, jouer = HTMLMediaElement.prototype.play; Object.assign(window, { panne: null, relances: 0, secours: [] });
      Object.defineProperty(AudioContext.prototype, 'currentTime', { get() { const v = d.get.call(this); return panne === 'lent' ? v * 0.8 : panne === 'fige' || (panne === 'endormi' && !relances) ? 0.01 : v; } });
      AudioContext.prototype.suspend = function () { relances++; return arret.call(this); }; HTMLMediaElement.prototype.play = function () { if (this instanceof HTMLAudioElement) secours.push(this); return jouer.call(this); };
    });
    for (const [panne, nom] of [[null, 'son normal'], ['fige', 'son figé'], ['endormi', 'son à relancer'], ['lent', 'son trop lent']]) {
      await ouvrir(); await app((p) => { panne = p; }, panne); await importer('#nouveau', [essai, essai, essai, essai, essai]); await page.click('#jouer'); await page.waitForFunction(() => app.t > 0.2);
      const mesurer = () => app(async () => { const t0 = performance.now(), a = app.t; await new Promise((r) => setTimeout(r, 2800)); return { v: ((app.t - a) * 1000) / (performance.now() - t0), secours: secours.some((x) => !x.muted && x.currentTime > 0.2) }; });
      let r = await mesurer(); proche(r.v, 1, 0.035, `${nom}, vitesse`); assert.equal(r.secours, panne === 'fige' || panne === 'endormi', nom);
      await page.click('#jouer'); assert.ok(await app(() => secours.every((x) => x.paused)), 'secours arrêté à la pause');
      if (panne === 'endormi') { await app(() => app.aller(0)); await page.click('#jouer'); await page.waitForFunction(() => app.t > 0.2); r = await mesurer(); proche(r.v, 1, 0.035, 'vitesse après relance'); assert.equal(r.secours, false, 'le son principal est revenu'); }
      ok(`vitesse normale avec un ${nom}`);
    }
    // La vidéo garde sa vitesse (Safari cale quand on la change), et si elle est en retard, la pause s'arrête sur l'image vue, jamais sur une vignette
    await ouvrir(); await app(() => { panne = null; }); await page.evaluate(() => { const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'playbackRate'); Object.assign(window, { frein: 1, changes: 0 }); Object.defineProperty(HTMLMediaElement.prototype, 'playbackRate', { get() { return d.get.call(this) / frein; }, set(v) { changes++; d.set.call(this, v * frein); } }); });
    await importer('#nouveau', [essai, essai, essai]); await app(() => { const mo = app.moteur, v = mo.rendre; window.vue = null; mo.rendre = function (p, t, im, ...r) { const c = p.principale.findLast((x) => x.debut <= t + 1e-6), x = im(c, t - c.debut); window.vue = { l: x?.l, t, s: x?.image, voulu: c.de + t - c.debut }; return v.call(this, p, t, im, ...r); }; });
    await app(() => app.rendreBientot()); await page.waitForFunction(() => vue?.l); await page.waitForTimeout(300); const attendu = (await app(() => vue)).l; await page.click('#jouer'); await page.waitForFunction(() => app.t > 0.7); const n = await app(() => changes), suivie = await app(() => { const v = [...document.querySelectorAll('#lecteurs video')].find((x) => !x.paused); return { v: v?.currentTime, voulu: vue.voulu }; }); await page.click('#jouer'); proche(suivie.v, suivie.voulu, 0.12, 'la vidéo avance avec le compteur'); assert.ok(n <= 3, `${n} changements de vitesse`);
    await app(() => { app.aller(0); frein = 0.3; for (const v of document.querySelectorAll('video')) v.playbackRate = 1; }); await page.waitForTimeout(300); await app(() => { HTMLVideoElement.prototype.vraiPlay = HTMLVideoElement.prototype.play; HTMLVideoElement.prototype.play = function () { const p = this.vraiPlay(); this.playbackRate = 1; return p; }; }); await page.click('#jouer'); await page.waitForFunction(() => app.t > 0.6); await page.click('#jouer');
    for (let i = 0; i < 8; i++) { const v = await app(() => vue); assert.equal(v.l, attendu, 'pas de vignette en pause'); await page.waitForTimeout(60); } const v = await app(() => vue); proche(v.s, v.voulu, 0.06, 'image de la pause'); ok('pause : l’image vue reste, sans perte de qualité');
    await page.click('#quitter'); await page.click('#version'); assert.match(await page.locator('#message').textContent(), /compteur \d+ %|Lis une vidéo/); const recharge = page.waitForEvent('load', { timeout: 8000 }); await page.evaluate(() => { const v = performance.now.bind(performance); performance.now = () => v() + 100000; const f = fetch; window.fetch = (u, o) => (/version/.test(u) ? Promise.resolve(new Response('999')) : f(u, o)); document.dispatchEvent(new Event('visibilitychange')); }); await recharge; ok('nouvelle version : la page se met à jour toute seule');
  },

  async son({ page, ctx, app, outil, importer, ouvrir, essai, dossier, analyser, rouge, bleu, clarte }) {
    // Fréquence dominante et niveau d'un mélange, selon les réglages du clip
    const mesure = (plus) => app(async ([octets, plus]) => {
      const { P, lireFichier } = app.outilsTests, { melanger } = await import('./js/son.js'), m = await lireFichier(new File([new Uint8Array(octets)], 'e.mp4'), { temporaire: true }), p = P.nouveauProjet(); p.principale = [P.nouveauClip('video', { media: m.id, a: m.duree, ...plus })]; P.enchainer(p);
      const D = P.dureeProjet(p), b = await melanger(p, 0, D), d = b.getChannelData(0), i0 = Math.round(d.length * 0.3), i1 = Math.round(d.length * 0.7); let z = 0, e = 0; for (let i = i0; i < i1; i++) { if (d[i - 1] < 0 && d[i] >= 0) z++; e += d[i] ** 2; }
      return { hz: z / ((i1 - i0) / 48000), niveau: Math.sqrt(e / (i1 - i0)), duree: D };
    }, [[...fs.readFileSync(essai)], plus]);
    const n = await mesure({}); proche(n.hz, 440, 8, 'normal'); proche(n.niveau, 0.283, 0.03, 'niveau');
    // Ce qui sort vraiment du haut-parleur pendant la lecture, et l'appli déclarée comme lecteur (sinon l'iPhone en silencieux coupe tout)
    await ouvrir(); await page.evaluate(() => {
      const session = { type: 'auto' }; Object.defineProperty(navigator, 'audioSession', { value: session, configurable: true }); window.sortie = { niveau: 0, session: null };
      const vrai = AudioNode.prototype.connect; AudioNode.prototype.connect = function (vers, ...r) { if (vers instanceof AudioDestinationNode && this.context instanceof AudioContext) { sortie.session = session.type; const a = this.context.createAnalyser(), d = new Float32Array(a.fftSize); vrai.call(this, a); setInterval(() => { a.getFloatTimeDomainData(d); sortie.niveau = Math.max(sortie.niveau, ...d); }, 40); } return vrai.call(this, vers, ...r); };
    });
    await importer('#nouveau', [essai]); await page.click('#jouer'); await page.waitForFunction(() => sortie.niveau > 0.3, null, { timeout: 6000 }); assert.equal(await page.evaluate(() => sortie.session), 'playback'); ok('le son du clip s’entend pendant la lecture, même en mode silencieux');
    const x2 = await mesure({ vitesse: 2 }); proche(x2.hz, 440, 15, 'x2 voix gardée'); proche(x2.duree, 0.5, 0.05); proche(x2.niveau, 0.283, 0.06, 'niveau x2');
    const lent = await mesure({ vitesse: 0.5 }); proche(lent.hz, 440, 15, 'x0,5'); proche((await mesure({ vitesse: 2, garderTon: false })).hz, 880, 20, 'x2 aigu');
    proche((await mesure({ voix: 'aigu' })).hz, 550, 20, 'voix aiguë'); proche((await mesure({ volume: 0.5 })).niveau, 0.141, 0.02, 'volume'); ok('vitesse, hauteur de voix et volume');
    const deb = await app(async () => { const { debruiter } = await import('./js/son.js'), N = 48000, d = Float32Array.from({ length: N }, (_, i) => 0.3 * Math.sin(i * 0.0576)), s = debruiter(d, new Float32Array(513)); let e = 0; for (let i = 2000; i < N - 2000; i++) e = Math.max(e, Math.abs(s[i] - d[i])); return e; });
    assert.ok(deb < 1e-3, `reconstruction ${deb}`);
    const rythme = await app(async () => { const { wav, trouverRythme } = await import('./js/son.js'), { lireFichier } = app.outilsTests, b = new AudioBuffer({ length: 48000 * 4, numberOfChannels: 1, sampleRate: 48000 }), d = b.getChannelData(0); for (let k = 0; k < 8; k++) for (let i = 0; i < 6000; i++) d[k * 24000 + 4800 + i] = 0.8 * Math.sin(i * 0.009) * Math.exp(-i / 1500); const m = await lireFichier(new File([wav(b)], 'r.wav'), { temporaire: true }); return trouverRythme(m, 0, 4); });
    assert.equal(rythme.length, 8); rythme.forEach((t, i) => proche(t, 0.1 + i * 0.5, 0.04, 'temps')); ok('débruitage sans perte, rythme trouvé');
    await ouvrir(); await importer('#nouveau', [essai]); await page.waitForSelector('.r-principale .clip');
    await outil('Son'); for (const [f, b] of [['Passages', 'Woosh'], ['Tirs', '-200 au SPAS-12'], ['Interface', 'Pop']]) { await page.evaluate(() => app.selectionner(null)); if (await app(() => app.ouvert !== 'audio')) await outil('Son'); await page.click(`.familles button:text-is("${f}")`); await page.click(`#panneau button:has(span:text-is("${b}"))`); await page.waitForFunction((b) => app.p.sons.some((c) => app.outilsTests.medias.get(c.media).nom === b), b); }
    ok('bruitages ajoutés');
  },

  async '4k'({ page, ctx, app, outil, importer, ouvrir, essai, dossier, analyser, rouge, bleu, clarte }) {
    // Le bouton de l'accueil : une vidéo 30 i/s devient 4K 120 (extrait très court, le rendu logiciel est lent)
    const court = path.join(dossier, 'court.mp4');
    fs.writeFileSync(court, Buffer.from(await app(async (o) => { const { P, lireFichier, exporter } = app.outilsTests, m = await lireFichier(new File([new Uint8Array(o)], 'e.mp4'), { temporaire: true }), p = P.nouveauProjet(); p.principale = [P.nouveauClip('video', { media: m.id, de: 0.4, a: 0.6 })]; P.enchainer(p); return [...new Uint8Array(await (await exporter(p, { l: 320, h: 180, ips: 30 })).fichier.arrayBuffer())]; }, [...fs.readFileSync(essai)])));
    await importer('#convertir', [court]); await page.click('.fenetre .actions .principal'); await page.waitForSelector('button:has-text("Enregistrer la vidéo")', { timeout: 110000 });
    assert.doesNotMatch(await page.innerText('dialog'), /undefined|false|null/);
    const [t] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Enregistrer la vidéo")')]); assert.match(t.suggestedFilename(), /4K 120ips\.mp4$/);
    const r = await analyser([0, 0.19]); assert.deepEqual([r.l, r.h], [3840, 2160]); proche(r.ips, 120, 1, 'i/s'); assert.equal(r.images, 24); rouge(r.coul[0]); bleu(r.coul[1]);
    ok('conversion directe en 4K 120, première image comprise');
  },

  async iphone({ page, ctx, app, outil, importer, ouvrir, essai, dossier, analyser, rouge, bleu, clarte }) {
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
    await app(async () => { for (const c of document.querySelectorAll('.grille canvas')) { c.scrollIntoView(); await new Promise((r) => setTimeout(r, 25)); } await new Promise((r) => setTimeout(r, 1500)); });
    const vues = await app(() => [...document.querySelectorAll('.grille canvas')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 40) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 40) / 3; }));
    assert.ok(vues.length > 50); assert.ok(vues.every((v) => v > 20), `illustrations : ${vues.map(Math.round)}`);
    await page.click('.familles button:text-is("Noir et blanc")'); await page.click('.grille button:has(span:text-is("Noir et blanc"))'); assert.equal(await app(() => app.clip.filtre.nom), 'noirblanc'); assert.equal(await app(() => app.outilsTests.P.dureeProjet(app.p)), duree); ok('chaque filtre a son illustration, même à la fin de la vidéo');
  },

  async pannes({ page, ctx, app, outil, importer, ouvrir, essai, dossier, analyser, rouge, bleu, clarte }) {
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
    // Le fichier est perdu au dernier moment, ou l'appareil n'a plus de place en route : la copie en mémoire sauve l'export
    r = await export2s('const p = FileSystemFileHandle.prototype, v = p.getFile; p.getFile = function () { return this.name.startsWith("export-") ? Promise.reject(new DOMException("perdu", "NotFoundError")) : v.call(this); }; return () => { p.getFile = v; };'); await verifier(r, 'fichier perdu à la fin : la copie est donnée'); assert.equal(await app(() => app.dernierExport.stock), null);
    r = await export2s('const p = FileSystemWritableFileStream.prototype, v = p.close; p.close = function () { return this.abort().then(() => { throw new DOMException("plein", "QuotaExceededError"); }); }; return () => { p.close = v; };'); await verifier(r, 'plus de place sur l’appareil : la copie est donnée');
  },

  async fond({ page, app, outil, importer, ouvrir, essai, analyser, rouge, bleu }) {
    // On continue à monter pendant que la vidéo se crée ; elle est gardée tant qu'on ne l'a pas enregistrée
    await page.setViewportSize({ width: 390, height: 760 }); await importer('#nouveau', [essai, essai]); await page.waitForSelector('.r-principale .clip >> nth=1'); await app(() => { app.p.nom = 'Essai'; });
    const lancer = async (petit, ips) => { await app(([petit, ips]) => app.exporter({ petit, ips }), [petit, ips]); await page.click('dialog .actions .principal'); await page.waitForSelector('dialog h2:has-text("Création de ta vidéo")'); };
    await lancer(1080, 60); await page.click('dialog button:has-text("Continuer mon montage")'); await page.waitForSelector('.tache-export'); assert.equal(await page.locator('dialog[open]').count(), 0);
    const part = () => app(() => Number(document.querySelector('.tache-export').style.getPropertyValue('--part'))), lire = () => page.innerText('.tache-export');
    await page.waitForFunction(() => Number(document.querySelector('.tache-export')?.style.getPropertyValue('--part')) > 0.02);
    // Lecture : la création laisse la place, puis repart
    await app(() => app.aller(0)); await page.click('#jouer'); await page.waitForFunction(() => /attend la fin/.test(document.querySelector('.tache-export').innerText)); const a = await part(); await page.waitForTimeout(500); assert.equal(await part(), a, 'elle attend pendant la lecture'); await page.click('#jouer');
    await page.waitForFunction((a) => Number(document.querySelector('.tache-export').style.getPropertyValue('--part')) > a, a); ok('la vidéo se crée pendant le montage, et laisse la place à la lecture');
    // Le montage change : la vidéo demandée, elle, ne change pas
    await app(() => { app.p.principale.shift(); app.outilsTests.P.enchainer(app.p); app.change(); }); assert.equal(await page.locator('.r-principale .clip').count(), 1);
    await lancer(720, 30); await page.waitForSelector('dialog p:has-text("juste après")'); await page.click('dialog button:has-text("Continuer mon montage")'); assert.match(await lire(), /1 après/);
    await page.waitForFunction(() => app.dernierExport?.h === 1080, null, { timeout: 90000 }); let r = await analyser([0.2, 1.2, 1.8]); assert.equal(r.images, 120); rouge(r.coul[0]); rouge(r.coul[1]); bleu(r.coul[2]);
    await page.waitForFunction(() => app.dernierExport?.h === 720, null, { timeout: 60000 }); r = await analyser([0.2, 0.8]); assert.equal(r.images, 30); ok('le montage peut changer, et une deuxième vidéo attend son tour');
    // Page fermée avant d'avoir enregistré : la vidéo est toujours là
    await page.waitForSelector('.tache-export.prete'); await page.waitForTimeout(300); await ouvrir(); await page.waitForSelector('.tache-export.prete'); assert.match(await page.innerText('.tache-export'), /encore 1/); await page.click('.tache-export .voir');
    const [t] = await Promise.all([page.waitForEvent('download'), page.click('button:has-text("Enregistrer la vidéo")')]); assert.match(t.suggestedFilename(), /720p 30ips\.mp4$/); await page.click('dialog button:has-text("Fermer")'); await page.waitForSelector('.tache-export b:text-is("Ta vidéo est prête")'); assert.doesNotMatch(await page.innerText('.tache-export'), /encore/);
    await page.click('.tache-export .croix'); await page.waitForSelector('.tache-export', { state: 'detached' }); await ouvrir(); await page.waitForTimeout(500); assert.equal(await page.locator('.tache-export').count(), 0); ok('vidéo retrouvée après fermeture, oubliée une fois enregistrée');
    // Annuler
    await page.click('.projet'); await page.waitForSelector('#atelier:not([hidden])'); await page.waitForSelector('.preparation', { state: 'detached' }); await lancer(2160, 60); await page.click('dialog button:has-text("Annuler l’export")'); await page.waitForSelector('dialog[open]', { state: 'detached' }); assert.equal(await page.locator('.tache-export').count(), 0); ok('export annulé');
  },
});
