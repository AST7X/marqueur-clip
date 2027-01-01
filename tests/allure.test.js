import test from 'node:test';
import assert from 'node:assert/strict';
import { Allure, PALIERS, DIRECT } from '../public/montage/js/allure.js';

/** Joue `s` secondes sur un écran à 60 Hz avec une puce qui dessine `vitesse(finesse)` images par seconde. */
function jouer(a, s, vitesse, t = 0, lourd = true) { let dette = 0; a.debut(t); for (let i = 0; i < s * 60; i++) { t += 1000 / 60; dette = Math.min(1.99, dette + vitesse(a.finesse) / 60); const fait = dette >= 1; if (fait) dette -= 1; a.tic(t, fait, lourd, 60); } return t; }

test('allure : un téléphone lent descend jusqu’à être fluide, puis se stabilise', () => { const a = new Allure(0), v = (f) => 14 / f ** 2; jouer(a, 8, v); assert.ok(v(a.finesse) >= 27, `${a.finesse}`); const n = a.n; jouer(a, 10, v, 9000); assert.ok(Math.abs(a.n - n) <= 1); });
test('allure : un appareil rapide garde toute la qualité', () => { const a = new Allure(0); jouer(a, 5, () => 200); assert.equal(a.finesse, 1); });
test('allure : la qualité remonte quand la vidéo est fluide', () => { const a = new Allure(3); jouer(a, 30, () => 200); assert.equal(a.n, 0); });
test('allure : quand réduire l’image ne suffit pas, le style passe en une étape et y reste', () => { const a = new Allure(2), v = () => (a.direct ? 60 : 12); jouer(a, 6, v); assert.ok(a.direct); assert.equal(a.n, DIRECT); jouer(a, 60, v, 7000); assert.ok(a.direct); });
test('allure : palier fixe', () => { const a = new Allure(DIRECT, true); jouer(a, 60, () => 60); assert.equal(a.n, DIRECT); jouer(a, 5, () => 5, 70000); assert.equal(a.n, DIRECT); });
test('allure : sans style à calculer, elle ne bouge pas', () => { const a = new Allure(1); jouer(a, 3, () => 10, 0, false); assert.equal(a.n, 1); assert.equal(PALIERS[0], 1); });
test('allure : si le téléphone ne suit pas, les matières s’arrêtent et la cadence reste', () => {
  const lent = new Allure(DIRECT, true), vite = new Allure(DIRECT, true); for (const [a, part] of [[lent, 2], [vite, 1]]) { a.debut(0); for (let i = 0; i < 300; i++) a.tic(i * 16.7, i % part === 0, true, 60); }
  assert.equal(lent.simple, true); assert.ok(!vite.simple); assert.equal(lent.n, DIRECT);
});
