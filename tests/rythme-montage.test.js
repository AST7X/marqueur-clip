// Un montage déjà fait se cale sur la musique : coupes et kills sur les temps, le reste ne bouge pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/montage/js/projet.js';
import { tempsDe, tempsDuMontage, calerMontage, justesse, battre } from '../public/montage/js/rythme-montage.js';
import { ralentir, AMBIANCES, killsDuMontage } from '../public/montage/js/effets-kills.js';

// Batterie à 120 battements par minute, décalée de 0,13 s ; la grosse caisse du premier temps de chaque mesure frappe plus fort
const frappes = (n = 200, T = 0.5, zero = 0.13) => Array.from({ length: n }, (_, i) => ({ t: zero + i * T + (i % 3 - 1) * 0.006, f: i % 4 === 2 ? 0.9 : 0.4 }));
const M = { a: { id: 'a', duree: 20, kills: { l: [{ t: 4.2 }, { t: 7.07 }, { t: 15 }] } }, b: { id: 'b', duree: 9, kills: { l: [{ t: 3.33 }] } }, z: { id: 'z', duree: 100 }, c: { id: 'c', duree: 1 } }, donnees = (id) => M[id];
const clip = (media, de, a, plus) => P.nouveauClip('video', { media, de, a, ...plus });
const projet = (l, plus = {}) => { const p = P.nouveauProjet(); p.principale.push(...l); const r = tempsDe(frappes(), 10, 90); p.sons.push(P.nouveauClip('son', { media: 'z', de: 10, a: 90, rythme: r.temps, forts: r.forts, ...plus })); return P.enchainer(p); };

test('le tempo, les temps et les temps forts d’une musique', () => {
  const r = tempsDe(frappes(), 10, 30); assert.ok(r.regulier && Math.abs(r.periode - 0.5) < 0.002); assert.equal(r.temps.length, 40); assert.ok(r.temps.every((t) => Math.abs((t - 0.13) / 0.5 - Math.round((t - 0.13) / 0.5)) < 0.03)); assert.ok(r.forts.every((t) => Math.round((t - 0.13) / 0.5) % 4 === 2) && r.forts.length === 10);
  const libre = tempsDe([0.4, 1.3, 1.9, 3.4, 4.1, 5.9, 6.6, 8.2, 8.8, 10.9].map((t, i) => ({ t, f: i })), 0, 12); assert.ok(libre.temps.length === 10 && libre.forts.length < 5); assert.deepEqual(tempsDe([], 0, 5).temps, []);
  const vrais = [], bouge = []; let t = 0.3; for (let i = 0; i < 220; i++) { vrais.push(t); bouge.push({ t, f: i % 4 ? 0.4 : 0.9 }); t += 0.5 / (1 + (0.025 * i) / 220); } const b = tempsDe(bouge, 0, 100), loin = b.temps.filter((x) => vrais.every((v) => Math.abs(v - x) > 0.05)); assert.ok(b.regulier && loin.length < b.temps.length * 0.03, `tempo qui bouge : ${loin.length} à côté sur ${b.temps.length}`);
});
test('coupes et kills tombent sur les temps, même entre deux kills du même morceau', () => {
  const p = projet([clip('a', 2.1, 9.4), clip('b', 1.2, 5.9), clip('a', 13.3, 17.1)]), texte = P.nouveauClip('texte', { texte: 'ici', debut: P.tempsFrise(p.principale[1], 3.33) + p.principale[1].debut, a: 1 }); p.calques.push(texte); const avant = justesse(p, donnees), musique = { ...p.sons[0] }; assert.ok(avant.kills < 2);
  const r = calerMontage(p, donnees); assert.deepEqual([r.coupes, r.surCoupes, r.kills, r.surKills], [2, 2, 4, 4]); assert.ok(p.principale.every((c) => c.de >= 0 && c.a <= M[c.media].duree + 1e-6)); assert.deepEqual([p.sons[0].debut, p.sons[0].de], [musique.debut, musique.de]);
  const k = killsDuMontage(p, donnees).find((x) => x.c.media === 'b'); assert.ok(Math.abs(texte.debut - k.t) < 0.02, 'le texte reste sur son image'); for (const c of p.principale) for (const [, v] of c.courbe ?? []) assert.ok(v > 0.8 && v < 1.22, `vitesse ${v}`);
  const copie = JSON.stringify(p.principale.map((c) => [c.de.toFixed(2), c.a.toFixed(2)])); assert.equal(calerMontage(p, donnees).kills, 4); assert.equal(JSON.stringify(p.principale.map((c) => [c.de.toFixed(2), c.a.toFixed(2)])), copie, 'recaler ne change plus rien');
  const q = projet([clip('a', 2.1, 9.4), clip('b', 1.2, 5.9), clip('a', 13.3, 17.1)]); calerMontage(q, donnees, 'forts'); const F = tempsDuMontage(q, donnees).forts; for (const c of q.principale.slice(0, -1)) assert.ok(F.some((t) => Math.abs(t - P.finClip(c)) < 0.03));
});
test('une vidéo coupée en deux reste continue, un ralenti et une vitesse choisie sont gardés', () => {
  const p = projet([clip('a', 1, 6.3), clip('a', 6.3, 12.2)]); const r = calerMontage(p, donnees); assert.equal(p.principale[0].a, p.principale[1].de); assert.equal(r.coupes, 1); assert.ok(r.kills >= 2, JSON.stringify(r));
  const q = projet([clip('a', 2.1, 6.2), clip('b', 1.2, 5.9)]); q.kills = { ambiance: 'cinema' }; ralentir(q, donnees, AMBIANCES.cinema.ralenti); P.enchainer(q); const s = calerMontage(q, donnees); assert.deepEqual([s.coupes, s.kills], [1, 2]); assert.ok(q.principale.every((c) => c.courbeKill && c.courbe));
  const v = projet([clip('a', 2, 9, { vitesse: 2 }), clip('b', 0, 6, { courbe: [[0, 1], [0.5, 0.4], [1, 1]] }), clip('b', 0, 2)]); calerMontage(v, donnees); assert.equal(v.principale[0].vitesse, 2); assert.deepEqual(v.principale[1].courbe, [[0, 1], [0.5, 0.4], [1, 1]]); assert.equal(justesse(v, donnees).coupes, 2);
});
test('musique trop courte, clip trop court, intro : rien ne casse', () => {
  const p = projet([clip('a', 0, 4), clip('c', 0, 1), clip('b', 0, 9), clip('a', 0, 19)], { a: 15 }); p.principale.unshift(clip('b', 0, 1.8, { marque: 'intro' })); P.enchainer(p); const r = calerMontage(p, donnees); assert.ok(r && p.principale.every((c) => Number.isFinite(P.dureeClip(c)) && P.dureeClip(c) > 0.25)); assert.equal(P.dureeClip(p.principale[0]), 1.8);
  const q = P.nouveauProjet(); q.principale.push(clip('a', 0, 3)); assert.equal(calerMontage(P.enchainer(q), donnees), null);
});
test('un effet à chaque temps fort, sauf sur un kill qui a déjà le sien', () => {
  const p = projet([clip('a', 0, 12)]); p.calques.push(P.nouveauClip('effet', { debut: 2, a: 0.5, kill: true })); const n = battre(p, donnees, 'zoom'), l = p.calques.filter((c) => c.battement); assert.equal(l.length, n); assert.ok(n > 3 && n < 7); assert.ok(l.every((c) => c.debut > 2.5 || P.finClip(c) < 2.35)); battre(p, donnees, 'flash'); assert.equal(p.calques.filter((c) => c.battement).length, n); battre(p, donnees, null); assert.equal(p.calques.length, 1); assert.equal(p.battement, undefined);
});
