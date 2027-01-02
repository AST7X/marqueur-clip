// Les meilleurs moments d'une longue partie : lesquels, où les couper, et jamais deux fois le même kill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { choisirMoments, sansDoublon, nomMoment } from '../public/montage/js/moments.js';

test('les séries de kills d’abord, avec ce qui précède, sans se chevaucher ni sortir du fichier', () => {
  const l = choisirMoments({ duree: 1200, kills: [3, 100, 104, 109, 300, 500, 505, 900, 1198] }, { nombre: 5, long: 30 });
  assert.equal(l.length, 5); assert.deepEqual(l.map((x) => x.nom).slice(0, 3), ['Triple kill', 'Double kill', 'Un kill']); assert.deepEqual(l[0].kills, [100, 104, 109]);
  for (const x of l) { assert.ok(x.de >= 0 && x.a <= 1200 && x.a - x.de <= 30.01 && x.a - x.de > 9, JSON.stringify(x)); for (const k of x.kills) assert.ok(k - x.de >= 1 && x.a - k >= 0.7 || k < 4 || k > 1196); }
  const tri = [...l].sort((a, b) => a.de - b.de); tri.forEach((x, i) => i && assert.ok(x.de >= tri[i - 1].a - 1e-6));
});
test('une durée courte coupe une longue série, « Tous » les garde tous', () => {
  const kills = [10, 14, 18, 22, 26, 30, 34], court = choisirMoments({ duree: 60, kills }, { nombre: 0, long: 15 }); assert.ok(court.length > 1 && court.every((x) => x.a - x.de <= 15.01)); assert.equal(court.flatMap((x) => x.kills).length, 7);
  assert.equal(choisirMoments({ duree: 2000, kills: Array.from({ length: 12 }, (_, i) => 50 + i * 100) }, { nombre: 0, long: 30 }).length, 12); assert.equal(nomMoment(6), '6 kills d’affilée');
});
test('sans assez de kills : les passages les plus forts complètent, ailleurs que les kills', () => {
  const l = choisirMoments({ duree: 300, kills: [100], forts: [{ t: 101, f: 1 }, { t: 200, f: 0.9 }, { t: 202, f: 0.8 }, { t: 40, f: 0.5 }] }, { nombre: 5, long: 30 }); assert.deepEqual(l.map((x) => [x.nom, x.fort]), [['Un kill', 100], ['Moment fort', 200], ['Moment fort', 40]]);
  assert.deepEqual(choisirMoments({ duree: 300 }, {}), []); const petit = choisirMoments({ duree: 6, kills: [3] }, { long: 30 }); assert.deepEqual([petit[0].de, petit[0].a], [0, 6]);
});
test('un kill à cheval sur deux tranches ne compte qu’une fois', () => {
  const avant = [{ t: 58, genre: 'elim', nom: 'Bob' }, { t: 50, genre: 'terre', nom: 'Kevin_75' }]; assert.deepEqual(sansDoublon(avant, [{ t: 60.02, genre: 'elim', nom: 'Bob' }, { t: 64, genre: 'elim', nom: 'Kevin_75' }, { t: 70, genre: 'elim', nom: 'Zoe' }], 60).map((k) => k.nom), ['Zoe']); assert.equal(sansDoublon([], [{ t: 0.05, genre: 'elim', nom: 'A' }], 0).length, 1);
});
