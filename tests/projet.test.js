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
