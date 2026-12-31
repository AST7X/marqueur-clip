import test from 'node:test';
import assert from 'node:assert/strict';
import { enLettres, aDire, enPhrases, accorderVoix, motsPlaces } from '../public/montage/js/dire.js';

test('nombres en lettres', () => {
  for (const [n, s] of [[0, 'zéro'], [16, 'seize'], [21, 'vingt et un'], [71, 'soixante et onze'], [77, 'soixante-dix-sept'], [80, 'quatre-vingts'], [81, 'quatre-vingt-un'], [91, 'quatre-vingt-onze'], [99, 'quatre-vingt-dix-neuf'], [100, 'cent'], [200, 'deux cents'], [201, 'deux cent un'], [1000, 'mille'], [2026, 'deux mille vingt-six'], [80000, 'quatre-vingt mille'], [1500000, 'un million cinq cent mille']]) assert.equal(enLettres(n), s);
});
test('langage de joueur', () => {
  for (const [a, b] of [['-200 au SPAS !', 'moinsse deux cents au spasse!'], ['J’ai gagné un 1v4 🔥', 'J’ai gagné un un contre quatre'], ['Ptdr regarde ça!!!', 'pété de rire regarde ça!'], ['TOP 1 avec 23 kills', 'TOP un avec vingt-trois kills'], ['En 4K 120 fps', 'En quatre ka cent vingt images par seconde'], ['Le 1er et la 2e, 50%', 'Le premier et la deuxième, cinquante pour cent'], ['SPAS-12', 'spasse douze'], ['REGARDE la fin', 'regarde la fin'], ['1,5 seconde', 'un virgule cinq seconde'], ['abonne-toi à @Naoto_75', 'abonne-toi à Naoto soixante-quinze'], ['peut-être', 'peut-être']]) assert.equal(aDire(a), b);
});
test('phrases', () => {
  const l = enPhrases('Regarde bien la fin… Il était 3 contre moi !\nAbonne-toi'); assert.deepEqual(l.map((x) => x.texte), ['Regarde bien la fin…', 'Il était 3 contre moi !', 'Abonne-toi']); assert.equal(l[0].pause, 0.45);
  assert.deepEqual(enPhrases('Version 1.5 du jeu.').map((x) => x.texte), ['Version 1.5 du jeu.']); assert.deepEqual(enPhrases('🔥🔥 !'), []);
  const long = enPhrases('Alors là je vous raconte, '.repeat(20)); assert.ok(long.length > 2 && long.every((x) => x.texte.length <= 170));
});
test('jeu baissé pendant la voix, rendu quand elle part', () => {
  const p = { principale: [{ genre: 'video', de: 0, a: 10, vitesse: 1, debut: 0, volume: 1 }, { genre: 'video', de: 0, a: 5, vitesse: 1, debut: 10, volume: 1, volumes: [{ t: 0, v: 0.5 }] }], calques: [], sons: [{ genre: 'son', de: 0, a: 4, vitesse: 1, debut: 2, parole: true, dit: { baisse: true, morceaux: [{ de: 0, a: 1.5 }, { de: 1.8, a: 4 }] } }] };
  accorderVoix(p); const v = p.principale[0]; assert.deepEqual(v.volumes.map((q) => [+q.t.toFixed(2), q.v]), [[0, 1], [1.75, 1], [2, 0.3], [6.1, 0.3], [6.5, 1]]); assert.deepEqual(p.principale[1].volumes, [{ t: 0, v: 0.5 }]);
  p.sons[0].debut = 9; accorderVoix(p); assert.equal(v.volumes[1].t.toFixed(2), '8.75'); p.sons = []; accorderVoix(p); assert.deepEqual(v.volumes, []); assert.equal(v.volumesVoix, undefined);
});
test('mots placés dans les phrases', () => {
  const l = motsPlaces([{ texte: 'Salut les amis', de: 1, a: 2 }]); assert.equal(l.length, 3); assert.equal(l[0].t0, 1); assert.ok(Math.abs(l[2].t1 - 2) < 1e-9 && l[1].t0 === l[0].t1);
});
