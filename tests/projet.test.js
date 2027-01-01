import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/montage/js/projet.js';

const proche = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const projet = (...clips) => P.enchainer({ ...P.nouveauProjet(), principale: clips });
const video = (de, a, plus) => P.nouveauClip('video', { de, a, ...plus });

test('la vitesse change la durée et le temps source', () => {
  const c = video(2, 6, { vitesse: 2 });
  assert.equal(P.dureeClip(c), 2);
  assert.equal(P.tempsSource(c, 1), 4);
});
test('une courbe de vitesse parcourt tout le clip, sans retour en arrière', () => {
  for (const { points } of Object.values(P.COURBES)) {
    const c = video(1, 9, { courbe: points }), d = P.dureeClip(c);
    proche(P.tempsSource(c, 0), 1); proche(P.tempsSource(c, d), 9);
    for (let i = 1, avant = 1; i <= 50; i++) { const s = P.tempsSource(c, (d * i) / 50); assert.ok(s > avant); avant = s; }
  }
});
test('les clips principaux s’enchaînent', () => {
  const p = projet(video(0, 3), video(5, 6), video(0, 4, { vitesse: 2 }));
  assert.deepEqual(p.principale.map((c) => c.debut), [0, 3, 4]);
  assert.equal(P.dureeProjet(p), 6);
});
test('diviser garde la durée totale et la continuité, même avec une courbe', () => {
  for (const courbe of [null, P.COURBES.heros.points]) {
    const p = projet(video(0, 8, { courbe })), total = P.dureeProjet(p), droite = P.diviser(p, p.principale[0].id, total * 0.4);
    assert.equal(p.principale.length, 2);
    proche(P.dureeProjet(p), total, 0.15);
    assert.equal(p.principale[0].a, droite.de);
  }
  const p = projet(video(0, 8));
  assert.equal(P.diviser(p, p.principale[0].id, 0.01), null);
});
test('diviser un clip animé ne fait pas sauter l’image', () => {
  const c = video(0, 4); P.basculerCle(c, 0); P.regler(c, { x: 1 }, 4);
  const p = projet(c), avant = P.etatA(c, 2).x, d = P.diviser(p, c.id, 2);
  proche(P.etatA(c, 2).x, avant); proche(P.etatA(d, 0).x, avant); proche(P.etatA(d, 2).x, 1);
});
test('images clés : interpolation et suppression', () => {
  const c = video(0, 4); P.basculerCle(c, 1); P.regler(c, { echelle: 3 }, 3);
  assert.equal(P.etatA(c, 0).echelle, 1); assert.equal(P.etatA(c, 2).echelle, 2); assert.equal(P.etatA(c, 4).echelle, 3);
  P.basculerCle(c, 1); assert.equal(P.etatA(c, 0).echelle, 3);
  P.basculerCle(c, 3); assert.equal(c.cles.length, 0); assert.equal(c.echelle, 3);
});
test('transition : deux clips visibles autour de la coupe', () => {
  const p = projet(video(0, 2, { transition: { nom: 'fondu', duree: 1 } }), video(0, 2));
  assert.equal(P.principaleA(p, 1).b, undefined);
  const x = P.principaleA(p, 2); assert.equal(x.avance, 0.5); assert.equal(x.b, p.principale[1]);
  assert.equal(P.principaleA(p, 5), null);
});
test('dimensions 4K', () => {
  assert.deepEqual(P.dimensions(16 / 9, 2160), [3840, 2160]);
  assert.deepEqual(P.dimensions(9 / 16, 2160), [2160, 3840]);
  assert.deepEqual(P.dimensions(1, 2160), [2160, 2160]);
  assert.equal(P.dimensions(21 / 9, 2160)[0], 3840);
});
test('lignes : pas de chevauchement', () => {
  const a = video(0, 2), b = video(0, 2, { debut: 1 }), c = video(0, 2, { debut: 2 });
  const { place, nombre } = P.lignes([a, b, c]);
  assert.equal(nombre, 2); assert.equal(place.get(a.id), place.get(c.id));
});
test('sous-titres groupés et SRT', () => {
  const mots = 'Salut à tous. On y va maintenant tout de suite'.split(' ').map((m, i) => ({ m, t0: i * 0.4, t1: i * 0.4 + 0.35 }));
  const g = P.grouperMots(mots);
  assert.equal(g[0].mots.length, 3); assert.ok(g.every((x, i) => !g[i + 1] || x.t1 <= g[i + 1].t0 + 1e-9));
  assert.match(P.versSrt([P.nouveauClip('texte', { debut: 61.5, a: 1, texte: 'Yo' })]), /00:01:01,500 --> 00:01:02,500\nYo/);
});
test('volume : points, fondus entre eux et coupe du clip', () => {
  const p = projet(video(0, 4, { volume: 0.5, volumes: [{ t: 1, v: 1 }, { t: 3, v: 0 }] })), c = p.principale[0];
  assert.equal(P.volumeA(c, 0), 0.5); assert.equal(P.volumeA(c, 2), 0.25); assert.equal(P.volumeA(c, 4), 0);
  const d = P.diviser(p, c.id, 2); proche(P.volumeA(d, 0), 0.25, 0.01); proche(P.volumeA(d, 1), 0, 0.01); proche(P.volumeA(c, 1.99), 0.25, 0.01);
});
test('masque suivi : décalage relatif, gardé après une coupe', () => {
  const masque = { forme: 'cercle', x: 0.1, y: 0, l: 0.2, h: 0.2, cles: [{ t: 0, x: 0, y: 0, echelle: 1 }, { t: 2, x: 0.4, y: 0.2, echelle: 2 }] }, p = projet(video(0, 2, { masque })), c = p.principale[0], m = P.masqueA(c.masque, 1);
  proche(m.x, 0.3); proche(m.y, 0.1); proche(m.l, 0.3); assert.equal(P.masqueA({ ...masque, cles: undefined }, 1).x, 0.1);
  const d = P.diviser(p, c.id, 1); proche(P.masqueA(d.masque, 0).x, 0.3, 0.03); proche(P.masqueA(d.masque, 1).x, 0.5, 0.03);
});
test('déplacer un clip suivi décale tout son trajet', () => {
  const c = video(0, 2, { suivi: true, cles: [0, 1, 2].map((t) => ({ t, x: t / 10, y: 0, echelle: 1, rot: 0, opacite: 1, e: 'lineaire' })) });
  P.regler(c, { x: 0.3 }, 1); proche(P.etatA(c, 0).x, 0.2); proche(P.etatA(c, 2).x, 0.4); assert.equal(c.cles.length, 3);
});
test('allures entre deux images clés', () => {
  const a = (e) => P.etatA(video(0, 2, { cles: [{ t: 0, x: 0, y: 0, echelle: 1, rot: 0, opacite: 1, e }, { t: 1, x: 1, y: 0, echelle: 1, rot: 0, opacite: 1 }] }), 0.5).x;
  proche(a('lineaire'), 0.5, 1e-6); proche(a('doux'), 0.5, 1e-6); assert.ok(a('entree') < 0.4); assert.ok(a('sortie') > 0.6);
  for (const e of Object.keys(P.ALLURES)) assert.ok(Number.isFinite(a(e)), e);
});
test('sous-titres : lecture des fichiers SRT et VTT', () => {
  const l = P.lireSrt('\uFEFF1\r\n00:00:01,500 --> 00:00:02,750\r\n<i>Bonjour</i>\r\nà tous\r\n\r\n2\r\n00:01:00,000 --> 00:01:01,000\r\nFin\r\n');
  assert.equal(l.length, 2); assert.deepEqual([l[0].t0, l[0].t1, l[0].texte.replace(/\s+/g, ' ')], [1.5, 2.75, 'Bonjour à tous']); assert.equal(l[1].t0, 60);
  assert.equal(P.lireSrt('WEBVTT\n\n00:01.000 --> 00:02.000 align:start\nYo\n')[0].t0, 1); assert.deepEqual(P.lireSrt('rien du tout'), []);
});

test('le numéro de version est le même dans app.js et version.txt', async () => {
  const { readFile } = await import('node:fs/promises'), lire = (f) => readFile(new URL(`../public/montage/${f}`, import.meta.url), 'utf8');
  assert.equal(/const VERSION = (\d+);/.exec(await lire('js/app.js'))[1], (await lire('version.txt')).trim());
});

test('débit d’export : plus large quand le style ajoute herbe, feuilles et tissu', () => {
  const M = (...a) => P.debit(...a) / 1e6;
  assert.ok(M(1920, 1080, 60) > 9 && M(1920, 1080, 60) < 12);
  assert.ok(M(1920, 1080, 60, 1, 'avc', true) > 19, 'le 1080p avec matières double');
  assert.ok(M(2160, 3840, 120, 1.7, 'hevc', true) < 120, 'la 4K 120 reste lisible par les téléphones');
});
