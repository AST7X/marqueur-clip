// Ressort et pastille décalée : les calculs, sans navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ressort, etirer } from '../public/montage/js/elan.js';

test('le ressort part de 0, dépasse un peu, puis se pose sur 1', () => {
  const r = { w: 17, z: 0.62 }, l = Array.from({ length: 200 }, (_, i) => ressort(i / 100, r));
  assert.equal(l[0], 0); assert.ok(Math.max(...l) > 1.02 && Math.max(...l) < 1.15); assert.ok(Math.abs(l.at(-1) - 1) < 0.001); assert.equal(ressort(0.03, { ...r, d: 0.05 }), 0);
});
test('la pastille : l’avant part en premier, l’arrière rattrape, dans les deux sens', () => {
  const A = [0, 0, 50, 30], B = [200, 0, 250, 30];
  for (const [de, vers, avant, arriere] of [[A, B, 2, 0], [B, A, 0, 2]]) {
    const x = etirer(de, vers, 0.09), part = (i) => (x[i] - de[i]) / (vers[i] - de[i]); assert.ok(part(avant) > part(arriere) + 0.3, `${part(avant)} contre ${part(arriere)}`); assert.ok(x[2] - x[0] > 100, 'elle s’étire');
    assert.ok(etirer(de, vers, 0.62).every((v, i) => Math.abs(v - vers[i]) < 2), 'elle arrive'); assert.deepEqual(etirer(de, vers, 0), de); assert.equal(x[1], 0); assert.equal(x[3], 30);
  }
});
