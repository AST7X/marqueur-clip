import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/montage/js/etalonnage.js';
import * as S from '../public/montage/js/stabilisation.js';

const proche = (a, b, e = 0.02) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('courbe : passe par ses points et ne dépasse jamais', () => {
  const f = E.courbe([[0, 0], [0.25, 0.1], [0.75, 0.95], [1, 1]]); proche(f(0.25), 0.1, 1e-3); proche(f(0.75), 0.95, 1e-3);
  let avant = -1; for (let i = 0; i <= 100; i++) { const v = f(i / 100); assert.ok(v >= avant - 1e-6 && v >= -1e-6 && v <= 1 + 1e-6); avant = v; }
});
test('LUT .cube : lecture et erreurs claires', () => {
  const l = E.lireCube('# essai\nTITLE "x"\nLUT_3D_SIZE 2\n' + '0.5 0.25 1\n'.repeat(8)); assert.equal(l.n, 2); assert.ok(l.donnees.length >= 24);
  assert.throws(() => E.lireCube('bonjour')); assert.throws(() => E.lireCube('LUT_3D_SIZE 4\n0 0 0\n'));
});
test('couleurs automatiques : éclaircit une image sombre, neutralise une teinte', () => {
  const image = (fn) => Uint8ClampedArray.from({ length: 64 * 64 * 4 }, (_, i) => (i % 4 === 3 ? 255 : fn((i >> 2) / 4096, i % 4)));
  const sombre = E.couleurAuto(image((u) => 8 + u * 60)); assert.ok(sombre.exposition > 0.05, JSON.stringify(sombre));
  const bleue = E.couleurAuto(image((u, k) => 40 + u * 120 + (k === 2 ? 40 : 0))); assert.ok(bleue.temperature > 0, JSON.stringify(bleue));
  for (const v of Object.values({ ...sombre, ...bleue })) assert.ok(Number.isFinite(v) && Math.abs(v) <= 1);
});

// Décor aléatoire mais lisse, avec un objet posé dessus
const bruit = (graine) => { let g = graine; const a = () => (g = (g * 16807) % 2147483647) / 2147483647, n = 24, t = Array.from({ length: n * n }, a); return (x, y) => { const X = ((x / 9) % n + n) % n, Y = ((y / 9) % n + n) % n, i = Math.floor(X), j = Math.floor(Y), f = X - i, h = Y - j, v = (p, q) => t[(q % n) * n + (p % n)]; return (v(i, j) * (1 - f) + v(i + 1, j) * f) * (1 - h) + (v(i, j + 1) * (1 - f) + v(i + 1, j + 1) * f) * h; }; };
const fond = bruit(5), objet = bruit(99);
const scene = (dx, dy, ox, oy) => { const l = 200, h = 120, d = new Float32Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) d[y * l + x] = Math.abs(x - ox) < 16 && Math.abs(y - oy) < 16 ? 0.3 + 0.7 * objet((x - ox) * 1.6 + 200, (y - oy) * 1.6 + 200) : fond(x - dx + 300, y - dy + 300) * 0.7; return S.pyramide({ d, l, h }, 4); };
test('mouvement de caméra mesuré au dixième de pixel', () => {
  const q = S.aligner(scene(0, 0, -99, 0), scene(3.4, -2.2, -99, 0)); proche(q.x, 3.4, 0.1); proche(q.y, -2.2, 0.1); proche(q.a, 0, 0.003); proche(q.b, 0, 0.003);
});
test('suivi : retrouve un objet rapide malgré le décor autour', () => {
  const A = scene(0, 0, 60, 60), B = scene(0, 0, 73, 54), zone = [36, 40, 84, 80], c = S.chercher(A, B, zone), q = S.aligner(A, B, { zone, centre: true, haut: c.n, depart: { a: 0, b: 0, x: c.x, y: c.y } }); proche(q.x, 13, 0.6); proche(q.y, -6, 0.6);
});
test('lissage : garde une trajectoire droite, réduit les secousses', () => {
  const droite = Float32Array.from({ length: 50 }, (_, i) => i * 0.1), l = S.lisser(droite, 4); for (let i = 0; i < 50; i++) proche(l[i], droite[i], 1e-3);
  const tremble = S.lisser(Float32Array.from({ length: 60 }, (_, i) => (i % 2 ? 1 : -1)), 4); assert.ok(Math.max(...tremble.map(Math.abs)) < 0.3); assert.ok(Math.max(...tremble.slice(8, -8).map(Math.abs)) < 0.03);
});

test('réseau de reconstruction : fichier de poids complet, erreur claire sinon', async () => {
  const { lirePoids } = await import('../public/montage/js/rendu.js'), { readFileSync } = await import('node:fs'), b = readFileSync(new URL('../public/montage/vendor/reconstruction/x2.bin', import.meta.url)), w = lirePoids(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.equal(Object.keys(w).length, 17); assert.equal(w.conv2d_tf.poids.length, 144); assert.equal(w.conv2d_6_tf1.poids.length, 576); assert.equal(w.conv2d_last_tf2.poids.length, 448);
  for (const x of Object.values(w)) assert.ok(x.biais.length === 4 && x.poids.every(Number.isFinite)); assert.throws(() => lirePoids(new ArrayBuffer(40)), /illisible/);
});
