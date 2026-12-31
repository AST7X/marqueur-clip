// Plan du montage automatique : les kills et les coupes tombent sur les temps de la musique, la durée est respectée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mesure, departMusique, planifier, courbeRalenti } from '../public/montage/js/plan-montage.js';
import { nouveauClip, dureeClip, tempsFrise, tempsSource } from '../public/montage/js/projet.js';

const surTemps = (t, T, tol = 0.012) => Math.abs(t / T - Math.round(t / T)) * T < tol;
const enClip = (m) => nouveauClip('video', { de: m.de, a: m.a, courbe: m.courbe });
test('le tempo d’une musique est retrouvé, même avec des attaques en trop ou en moins', () => {
  for (const [bpm, phase] of [[128, 0.1], [90, 0.3], [140, 0.02], [100, 0.55], [174 / 2, 0.2]]) {
    const T = 60 / bpm, l = []; for (let k = 0; phase + k * T < 40; k++) { if (k % 7 !== 3) l.push(phase + k * T + Math.sin(k * 12.9) * 0.008); if (k % 5 === 1) l.push(phase + (k + 0.5) * T); }
    const m = mesure(l.sort((a, b) => a - b)); assert.ok(m, `${bpm}`); const r = m.periode / T, multiple = [0.5, 1, 2].find((x) => Math.abs(r - x) < 0.004); assert.ok(multiple, `${bpm} bpm lu ${60 / m.periode}`);
    const fin = phase + 80 * T; assert.ok(surTemps(fin - m.phase, m.periode, 0.05), `décalage à la fin, ${bpm}`);
  }
  assert.equal(mesure([1, 2]), null); const flou = []; let t = 0; for (let i = 0; i < 60; i++) { t += 0.25 + ((i * 7919) % 97) / 97; flou.push(t); } const m = mesure(flou); assert.ok(m === null || m.periode > 0.3);
});
test('la musique part sur un temps, dans sa partie la plus forte', () => {
  const e = Array.from({ length: 120 }, (_, i) => (i >= 45 && i < 80 ? 1 : 0.2)), d = departMusique(e, 120, 20, { periode: 0.5, phase: 0.13 }); assert.ok(d > 44 && d < 47, String(d)); assert.ok(surTemps(d - 0.13, 0.5)); assert.equal(departMusique([1, 1, 1], 3, 20, null), 0);
});
const clip = (media, duree, kills, forts) => ({ media, duree, genre: 'video', kills, forts });
test('chaque kill et chaque coupe tombent sur un temps, avec ou sans ralenti', () => {
  for (const T of [0.46875, 0.5, 0.6667]) for (const ralenti of [null, { v: 0.35, avant: 0.05, apres: 0.35 }]) {
    const { morceaux, duree } = planifier({ clips: [clip('a', 30, [4.2, 19.7]), clip('b', 14.5, [12.2]), clip('c', 9, [0.7, 1.9, 6.6])], periode: T, modele: { avant: 4, apres: 3, ralenti } });
    let t = 0; for (const m of morceaux) { const c = enClip(m), d = dureeClip(c); assert.ok(m.de >= -1e-6 && m.a <= { a: 30, b: 14.5, c: 9 }[m.media] + 1e-6); assert.ok(surTemps(t, T), `coupe à ${t}`); assert.ok(surTemps(t + tempsFrise(c, m.kills[0]), T), `kill à ${t + tempsFrise(c, m.kills[0])} pour ${T}`); t += d; }
    assert.ok(Math.abs(t - duree) < 1e-6); assert.equal(morceaux.flatMap((m) => m.kills).length, 6);
  }
});
test('la durée voulue est respectée en gardant les meilleurs moments', () => {
  const clips = [clip('a', 60, [5, 15, 25, 35, 45, 55]), clip('b', 40, [], [{ t: 10, f: 0.4 }, { t: 30, f: 0.9 }])], modele = { avant: 4, apres: 3 }, r = planifier({ clips, periode: 0.5, vise: 15, modele });
  assert.ok(r.duree <= 15.3 && r.duree > 8, String(r.duree)); assert.ok(r.morceaux.every((m) => m.media === 'a'), 'les moments sans kill partent en premier');
  const tout = planifier({ clips, periode: 0.5, modele }); assert.equal(tout.morceaux.length, 8);
  const court = planifier({ clips: [clip('a', 20, [3, 6, 9, 12, 15])], periode: 0.5, vise: 6, modele }); assert.ok(court.duree <= 6.3, String(court.duree)); assert.ok(court.morceaux[0].kills.length >= 1);
});
test('ordre, photos, un seul moment et clips sans rien de reconnu', () => {
  const clips = [clip('a', 30, [5, 6, 7]), clip('b', 30, [10]), clip('c', 30, [12, 13])], m = { avant: 4, apres: 3 };
  assert.deepEqual(planifier({ clips, modele: { ...m, ordre: 'crescendo' } }).morceaux.map((x) => x.media), ['b', 'c', 'a']); assert.deepEqual(planifier({ clips, modele: m }).morceaux.map((x) => x.media), ['b', 'c', 'a']); assert.deepEqual(planifier({ clips, modele: { ...m, un: true } }).morceaux.map((x) => x.media), ['a']);
  const p = planifier({ clips: [{ media: 'i', genre: 'image', duree: 3 }, clip('v', 20, [], [])], modele: m }); assert.equal(p.morceaux[0].genre, 'image'); assert.ok(p.morceaux.length >= 3); assert.ok(p.morceaux.every((x) => x.a > x.de && x.a <= 20));
  assert.ok(planifier({ clips: [clip('x', 0.8, [0.4])], modele: m }).morceaux.length <= 1);
});
test('courbe de ralenti : 1 avant, lente sur le kill, 1 après ; aller-retour des temps exact', () => {
  const c = nouveauClip('video', { de: 2, a: 10 }); c.courbe = courbeRalenti(2, 10, [5, 7], { v: 0.35, avant: 0.05, apres: 0.4 }); assert.ok(c.courbe.every(([x], i, l) => !i || x > l[i - 1][0])); assert.equal(c.courbe[0][1], 1); assert.equal(c.courbe.at(-1)[1], 1);
  for (const s of [2, 3.3, 5, 5.2, 6, 7.1, 9.9, 10]) assert.ok(Math.abs(tempsSource(c, tempsFrise(c, s)) - s) < 1e-3, String(s)); assert.ok(dureeClip(c) > 9);
});
test('un seul clip avec un seul kill : on garde plus de temps autour au lieu d’une vidéo de trois secondes', () => {
  const r = planifier({ clips: [clip('a', 40, [20])], periode: 0.5, vise: 15, modele: { avant: 4, apres: 3 } }); assert.ok(r.duree >= 9 && r.duree <= 15.5, String(r.duree)); assert.ok(surTemps(tempsFrise(enClip(r.morceaux[0]), 20), 0.5));
  const c = planifier({ clips: [clip('a', 14.5, [12.2])], periode: 0.47, vise: 30, modele: { avant: 4, apres: 3 } }); assert.ok(c.duree > 9, String(c.duree)); assert.ok(c.morceaux[0].a <= 14.5);
});
