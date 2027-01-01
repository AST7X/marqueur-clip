// Facecam : repérage du visage qui reste en place, cadre de la caméra, et place de chaque morceau dans l'image.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import * as P from '../public/montage/js/projet.js';
// camera.js importe le lecteur de vidéos, qui n'existe que dans un navigateur : on ne prend que ses calculs
const code = fs.readFileSync(path.join(import.meta.dirname, '../public/montage/js/camera.js'), 'utf8').replace(/^import .*$/gm, '').replace('const { FaceDetector } = await import', 'const { FaceDetector } = await (() => {})'), { morceaux, visageFixe, cadreAutour } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
const proche = (a, b, e, n = '') => assert.ok(Math.abs(a - b) <= e, `${n} ${a} ≠ ${b}`);

test('les morceaux regardés couvrent toute l’image, couchée ou debout', () => {
  for (const [l, h] of [[1280, 720], [720, 1280], [1000, 1000]]) { const m = morceaux(l, h); assert.ok(m.length < 45, `${m.length} morceaux`); for (let y = 5; y < h; y += 40) for (let x = 5; x < l; x += 40) assert.ok(m.some(([X, Y, c]) => x >= X && x < X + c && y >= Y && y < Y + c), `${x},${y}`); }
});
test('le visage du joueur est celui qui reste en place, pas celui du personnage', () => {
  let g = 5; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647, fixe = () => ({ x: 0.1 + alea() * 0.01, y: 0.4 + alea() * 0.01, l: 0.06, note: 0.9 }), errant = () => ({ x: 0.3 + alea() * 0.5, y: alea() * 0.5, l: 0.05, note: 0.95 });
  const v = visageFixe(Array.from({ length: 12 }, (_, i) => (i % 5 ? [errant(), fixe()] : [errant()]))); proche(v.x, 0.105, 0.01); proche(v.y, 0.405, 0.01); assert.ok(v.part > 0.7);
  assert.equal(visageFixe(Array.from({ length: 12 }, () => [errant()])), null); assert.equal(visageFixe([[], [], []]), null);
});
test('le cadre de la caméra est retrouvé au point près devant un jeu qui bouge', () => {
  const l = 480, h = 270; let g = 9; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647;
  for (const [x0, y0, w, t] of [[0, 0, 96, 54], [20, 160, 100, 75], [370, 10, 90, 90], [380, 200, 100, 70]]) {
    const piece = Float32Array.from({ length: l * h }, (_, i) => 120 + 25 * Math.sin((i % l) / 9) + 20 * Math.cos(((i / l) | 0) / 7)), vues = Array.from({ length: 10 }, (_, n) => { const fx = alea() * 200, fy = alea() * 200; return Uint8Array.from({ length: l * h }, (_, i) => { const x = i % l, y = (i / l) | 0; if (x >= x0 && x < x0 + w && y >= y0 && y < y0 + t) { const d = Math.hypot(x - x0 - w / 2 - Math.sin(n), y - y0 - t / 2); return d < t * 0.25 ? 190 : piece[i]; } return 70 + 60 * Math.sin((x + fx) / 11) * Math.sin((y + fy) / 13) + alea() * 12; }); });
    const q = cadreAutour(vues, l, h, { x: x0 + w / 2, y: y0 + t / 2, l: t * 0.45 }); assert.ok(q, `cadre ${x0},${y0}`); for (const [a, b] of [[q.x, x0], [q.y, y0], [q.l, w], [q.h, t]]) proche(a, b, 2, `cadre ${x0},${y0} :`);
  }
});
test('la caméra et le jeu se partagent toute l’image verticale', () => {
  const k = P.reglageCamera({ x: 0, y: 0, l: 0.2, h: 0.2 }, 1920, 1080);
  for (const place of ['haut', 'bas']) { const { camera, jeu } = P.placesCamera({ ...k, place }, 1080, 1920); assert.equal(camera.h + jeu.h, 1920); assert.equal(camera.l, 1080); assert.equal(jeu.l, 1080); assert.equal(place === 'haut' ? camera.y : jeu.y, 0); }
  const { camera, jeu } = P.placesCamera({ ...k, place: 'dessus', part: 0.24 }, 1080, 1920); assert.deepEqual(jeu, { x: 0, y: 0, l: 1080, h: 1920 }); proche(camera.l / camera.h, 16 / 9, 0.02); proche(camera.x + camera.l / 2, 540, 1);
  assert.equal(P.placesCamera(k, 1920, 1080), null, 'une vidéo large reste comme elle est'); assert.equal(P.placesCamera(null, 1080, 1920), null);
});
test('la caméra est montrée en entier quand elle est large, sans jamais sortir de son cadre', () => {
  const large = P.reglageCamera({ x: 0.05, y: 0.6, l: 0.25, h: 0.25 }, 1920, 1080), { camera } = P.placesCamera(large, 1080, 1920), q = P.morceauCamera(large, camera.l / camera.h, 1920, 1080); assert.ok(q.l > 0.24 && q.h > 0.24, `presque tout le cadre : ${q.l} ${q.h}`);
  for (const forme of [[0.12, 0.3], [0.3, 0.2], [0.2, 0.36]]) for (const zoom of [1, 1.7, 2.5]) for (const part of [0.2, 0.42, 0.6]) { const k = { ...P.reglageCamera({ x: 0.7, y: 0.05, l: forme[0], h: forme[1] }, 1920, 1080), zoom, part }, z = P.placesCamera(k, 1080, 1920).camera, a = z.l / z.h, m = P.morceauCamera(k, a, 1920, 1080); assert.ok(m.x >= k.x && m.y >= k.y && m.x + m.l <= k.x + k.l + 1e-9 && m.y + m.h <= k.y + k.h + 1e-9, JSON.stringify([forme, zoom, part, m])); proche((m.l * 1920) / (m.h * 1080), a, 0.01, 'sans déformer'); }
});
test('le jeu est décalé juste assez pour ne pas revoir la caméra en dessous', () => {
  const vu = (k) => { const z = P.placesCamera(k, 1080, 1920).jeu, l = ((z.l / z.h) * 1080) / 1920; return [0.5 - l / 2 - k.decal * l, 0.5 + l / 2 - k.decal * l]; };
  assert.equal(P.reglageCamera({ x: 0, y: 0, l: 0.2, h: 0.2 }, 1920, 1080).decal, 0, 'une petite caméra dans un coin ne se voit déjà pas');
  const g = P.reglageCamera({ x: 0, y: 0, l: 0.3, h: 0.3 }, 1920, 1080), d = P.reglageCamera({ x: 0.7, y: 0, l: 0.3, h: 0.3 }, 1920, 1080); assert.ok(vu(g)[0] > 0.299, vu(g)); assert.ok(vu(d)[1] < 0.701, vu(d)); proche(g.decal, -d.decal, 1e-9);
});

test('réduire une image garde la moyenne et la place des bords', async () => {
  const { reduire } = await import('../public/montage/js/camera.js'), l = 16, h = 8, d = new Uint8ClampedArray(l * h * 4); for (let i = 0; i < l * h; i++) d.fill(i % l < 8 ? 0 : 200, i * 4, i * 4 + 3);
  const r = reduire(d, l, h, 6, 3); assert.equal(r.length, 18); assert.deepEqual([...r.slice(0, 6)], [0, 0, 0, 200, 200, 200]); const q = reduire(d, l, h, 5, 2); assert.deepEqual([...q.slice(0, 5)], [0, 0, 100, 200, 200]);
});
