import test from 'node:test';
import assert from 'node:assert/strict';
import { personnageA, solA, echelle } from '../public/montage/js/personnage.js';
import { feuillage, suivreArbres } from '../public/montage/js/arbres.js';
import { ajusterCamera, camera, accroche } from '../public/montage/js/sol.js';
import { affichageA } from '../public/montage/js/affichage.js';
import { ciel, cielA, cielVu, COLS } from '../public/montage/js/ciel.js';
import { estimer, trouverCiel } from '../public/montage/js/relief-vite.js';

const alea = (g) => () => (g = (g * 16807) % 2147483647) / 2147483647, L = 160, H = 90, CIEL = [150, 190, 255], HERBE = [110, 170, 60], PEAU = [225, 215, 235], ARBRE = [70, 120, 40];
/** Un pré en pente, un personnage debout à gauche du centre, un arbre au fond à droite. */
function scene(n, { flash = -1 } = {}) {
  const D = [], I = [];
  for (let i = 0; i < n; i++) {
    const d = new Uint16Array(L * H), im = new Uint8Array(L * H * 4).fill(255);
    for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
      const o = y * L + x; let v = y < 45 ? 0 : ((y - 45) / 45) * 0.6, c = y < 45 ? CIEL : HERBE; if (x > 110 && x < 140 && y > 12 && y < 48) { v = 0.2; c = ARBRE; }
      const tete = Math.hypot(x - 72, (y - 32)) < 6, corps = Math.abs(x - 72) < 9 && y >= 36 && y < 80; if (tete || corps) { v = 0.8; c = PEAU; } if (i === flash) v = v * 0.7 + 0.3; d[o] = v * 65535; im.set(c, o * 4);
    }
    D.push(d); I.push(im);
  }
  const T = D.map((_, i) => i / 8); return { id: 's', de: 0, a: n / 8, T, D, I, E: T.map(() => 1), bas: T.map(() => 0), haut: T.map(() => 1), coupes: T.map(() => 0), l: L, h: H, rl: L, rh: H, hud: null, sol: { T: [], H: [] } };
}

test('personnage : trouvé en entier, sans le sol ni l’arbre', () => {
  const p = personnageA(scene(6), 2); assert.ok(p); const en = (x, y) => p.m[y * L + x]; assert.ok(en(72, 32) && en(72, 60) && en(66, 45)); assert.ok(!en(40, 80) && !en(125, 30) && !en(100, 85) && !en(72, 5));
  assert.ok(Math.abs(p.x - 0.45) < 0.03 && Math.abs(p.tete[0] - 0.45) < 0.03 && p.tete[1] < 0.45, JSON.stringify([p.x, p.tete]));
  const [a, b] = solA(scene(6), 2); assert.ok(b > 0.4 && Math.abs(a) < 0.2, `sol ${a} ${b}`);
});
test('personnage : absent d’une image vide', () => { const z = scene(4); for (const d of z.D) d.fill(0); for (const i of z.I) i.fill(120); assert.equal(personnageA(z, 1), null); });
test('échelle : une image éblouie est recalée sur ses voisines', () => {
  const z = scene(9, { flash: 4 }); assert.deepEqual(echelle(z, 2), [0, 1]); const [b, h] = echelle(z, 4); assert.ok(Math.abs(b - 0.3) < 0.02 && h === 1, `${b}`);
});
test('feuillage : reconnu à sa couleur', () => { assert.ok(feuillage(...ARBRE) && feuillage(110, 160, 50)); assert.ok(!feuillage(...CIEL) && !feuillage(...PEAU) && !feuillage(150, 80, 50) && !feuillage(120, 120, 120)); });

const VRAI = [0.004, -0.002, 0.006, 0.002, 0.003, -0.004, 0.006, -0.008, 0.05, 0.01, 0.03], place = (m, x, y) => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
test('caméra : le mouvement de chaque distance est retrouvé, malgré des points faux', () => {
  const a = alea(7), P = [], d = []; for (let i = 0; i < 240; i++) { const x = a() - 0.5, y = a() - 0.5, z = a() * 0.6, q = i % 6 === 0 ? [a() - 0.5, a() - 0.5] : place(camera(VRAI, z), x, y); P.push(x, y, ...q); d.push(z); }
  const c = ajusterCamera(P, d, d.map(() => 1)); assert.ok(c); for (const z of [0, 0.2, 0.5]) for (const [x, y] of [[-0.3, -0.2], [0.3, 0.1]]) { const [u, v] = place(camera(c, z), x, y), [s, t] = place(camera(VRAI, z), x, y); assert.ok(Math.hypot(u - s, v - t) < 0.0015, `à ${z} : ${Math.hypot(u - s, v - t)}`); }
  assert.equal(ajusterCamera([0, 0, 0, 0], [0], [1]), null);
});
test('arbres : les feuilles suivent l’arbre et pas le sol', () => {
  const z = scene(6), n = 31, a = alea(3), T = Array.from({ length: n }, (_, i) => i / 60), pas = [1, 0, 0.02, 0, 1, 0, 0, 0, 1]; z.sol = { T, H: T.map(() => pas) };
  const P = T.map(() => { const p = []; for (let i = 0; i < 40; i++) { const x = (112 + a() * 26) / L - 0.5, y = (14 + a() * 30) / H - 0.5; p.push(x, y, x + 0.005, y); } for (let i = 0; i < 60; i++) { const x = a() - 0.5, y = 0.1 + a() * 0.4; p.push(x, y, x + 0.02, y); } return Float32Array.from(p); });
  z.sol.C = suivreArbres(z, P); assert.equal(z.sol.C.length, n); const q = accroche(z.sol, 0.5, 0.2).A, [x] = place(q, 0.28, -0.2), [s] = place(accroche(z.sol, 0.5).A, 0.28, -0.2); assert.ok(Math.abs(x - 0.28 - 0.15) < 0.02, `arbre ${x - 0.28}`); assert.ok(Math.abs(s - 0.28 - 0.6) < 0.03, `sol ${s - 0.28}`);
  const vide = suivreArbres(z, T.map(() => new Float32Array())); assert.ok(vide.every((c) => c === null)); assert.deepEqual(accroche({ T, H: z.sol.H, C: vide }, 0.5, 0.2), accroche(z.sol, 0.5));
});
test('affichage : un panneau fixe devant un décor qui défile est protégé', () => {
  const f = alea(11), motif = Array.from({ length: 64 }, () => 60 + f() * 140), z = scene(9); z.sol = { T: z.T, H: z.T.map(() => [1, 0, 0.06, 0, 1, 0, 0, 0, 1]) };
  z.I = z.T.map((_, i) => { const im = new Uint8Array(L * H * 4).fill(255); for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const panneau = x > 100 && x < 140 && y > 20 && y < 34, v = panneau ? ((x >> 1) + (y >> 1)) % 2 ? 240 : 20 : motif[(((x + i * 10) >> 2) + (y >> 2) * 5) % 64]; im.fill(v, (y * L + x) * 4, (y * L + x) * 4 + 3); } return im; });
  const m = affichageA(z, 4); assert.ok(m); assert.ok(m[27 * L + 120] > 128, 'panneau'); assert.ok(m[60 * L + 40] < 128 && m[10 * L + 30] < 128, 'décor');
});

test('Ciel : trouvé quand il y en a un, jamais inventé vu d’en haut', () => {
  const l = 160, h = 90, faire = (f) => { const a = alea(3), d = new Float32Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) d[y * l + x] = Math.max(0, f(x / l, y / h) + (a() - 0.5) * 0.002); return d; }, moy = (v) => v.reduce((a, b) => a + b) / v.length;
  const vide = ciel(faire((x, y) => (y < 0.4 ? 0 : (y - 0.4) * 1.5)), l, h); assert.ok(vide.sur > 0.95 && Math.abs(moy(vide.bas) - 0.42) < 0.05, `ciel vide : ${vide.sur}, ${moy(vide.bas)}`);
  const dome = ciel(faire((x, y) => (y < 0.5 ? 0.06 + (0.5 - y) * 0.12 : 0.06 + (y - 0.5) * 1.6)), l, h); assert.ok(dome.sur > 0.95 && moy(dome.bas) > 0.45 && moy(dome.bas) < 0.6, `ciel en dôme : ${dome.sur}, ${moy(dome.bas)}`);
  for (const [nom, f] of Object.entries({ 'mer vue d’en haut': (x, y) => 0.02 + y ** 2 * 0.8, 'mer très loin': (x, y) => 0.008 + y ** 1.5 * 0.5, 'mur en face': () => 0.5, 'sol vu de dessus': (x, y) => 0.2 + y * 0.3 })) assert.ok(ciel(faire(f), l, h).sur < 0.05, `${nom} : pas de ciel`);
  // Un arbre cache une partie du ciel : l'horizon est repris de ses voisines. Un ciel déjà bleu est reconnu, un ciel mauve non
  const D = Uint16Array.from(faire((x, y) => (x > 0.3 && x < 0.4 ? 0.6 : y < 0.4 ? 0 : (y - 0.4) * 1.5)), (v) => Math.min(1, v) * 65535), z = (c) => ({ T: [0], D: [D], E: [1], haut: [1], coupes: [0], l, h, rl: l, rh: h, I: [Uint8Array.from({ length: l * h * 4 }, (_, i) => [...c, 255][i % 4])] }), b = cielA(z([70, 150, 230]), 0), v = cielA(z([190, 140, 235]), 0);
  assert.ok(b.sur > 0.95 && b.bleu > 0.9 && v.bleu < 0.1, `${b.sur} ${b.bleu} ${v.bleu}`); assert.ok(b.bas.length === COLS && Math.min(...b.bas) > 0.35, 'horizon continu derrière l’arbre');
});

test('Relief estimé : ciel, pré et personnage sont à leur place, en quelques millisecondes', () => {
  const { I } = scene(1), debut = performance.now(), z = estimer(new Uint8ClampedArray(I[0]), L, H), ms = performance.now() - debut, d = (x, y) => z.D[0][y * L + x] / 65535; assert.ok(ms < 400, `${ms} ms`);
  assert.equal(z.D[0].length, L * H); assert.equal(d(20, 10), 0, 'le ciel est à l’infini'); assert.ok(d(20, 85) > 0.4 && d(20, 85) > d(20, 65) && d(20, 65) > d(20, 50), 'le sol se rapproche vers le bas'); assert.ok(d(125, 30) > 0.03, 'l’arbre n’est pas du ciel');
  const p = personnageA(z, 0); assert.ok(p && p.m[60 * L + 72] && !p.m[60 * L + 30], 'personnage'); assert.ok(cielVu(z, 0)[10 * L + 20] && !cielVu(z, 0)[70 * L + 20]); assert.ok(cielA(z, 0).sur > 0.95);
});
test('Ciel vu dans l’image : pas dans un mur de briques ni un sol vu d’en haut, et le relief mesuré s’en sert', () => {
  const f = alea(5), im = (g) => { const p = new Uint8ClampedArray(L * H * 4).fill(255); for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) p.set(g(x, y), (y * L + x) * 4); return p; };
  assert.equal(trouverCiel(im((x, y) => ((y % 12 < 2 || (x + (y / 12 | 0) * 9) % 22 < 2) ? [90, 60, 60] : [190, 205, 240].map((v) => v - f() * 40))), L, H).vrai, false, 'briques claires'); assert.equal(trouverCiel(im(() => [96, 150, 60]), L, H).vrai, false, 'pré');
  // Le réseau prend un ciel uni pour un mur tout proche : l'image dit le contraire. Une bannière au milieu ne coupe pas le ciel en deux
  const { I } = scene(1), z = scene(1); for (let o = 0; o < L * H; o++) z.D[0][o] = (0.49 + (o / L | 0) / H * 0.36) * 65535; z.bas = [0.48]; z.haut = [1]; for (let y = 12; y < 20; y++) for (let x = 10; x < 60; x++) I[0].set([245, 245, 245], (y * L + x) * 4); z.I = I;
  const c = cielA(z, 0); assert.ok(c.sur > 0.95 && c.vu > 0.95, `${c.sur}`); assert.ok(Math.min(...c.bas.slice(2, 14)) > 0.4, `${c.bas.slice(0, 16)}`);
});
