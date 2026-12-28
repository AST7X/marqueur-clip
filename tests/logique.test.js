import test from 'node:test';
import assert from 'node:assert/strict';
import { ecoule, formatDecalage, formatTemps, formatTwitch, lienVod, lireDecalage, lireVod, tempsMarque, texteListe } from '../public/logique.js';

test('formats de temps', () => {
  assert.equal(formatTemps(3723), '1:02:03');
  assert.equal(formatTwitch(3723), '1h02m03s');
  assert.equal(formatTwitch(5), '0h00m05s');
  assert.equal(formatTemps(-4), '0:00:00');
  assert.equal(formatDecalage(-90), '−1:30');
  assert.equal(formatDecalage(0), '0:00');
});

test('lecture du décalage', () => {
  const cas = { '45': 45, '+45': 45, '-1:30': -90, '−1:30': -90, '1:02:03': 3723, '1m30s': 90, '-2m': -120, '0': 0, '': null, 'abc': null, '-': null };
  for (const [t, v] of Object.entries(cas)) assert.equal(lireDecalage(t), v, t);
  for (const s of [-3723, -5, 0, 61, 4000]) assert.equal(lireDecalage(formatDecalage(s)), s);
});

test('liens VOD', () => {
  for (const l of ['https://www.twitch.tv/videos/2345678901', 'https://m.twitch.tv/videos/2345678901?t=0h1m2s', 'twitch.tv/videos/2345678901/',
    'https://www.twitch.tv/pseudo/video/2345678901?filter=archives', 'https://www.twitch.tv/pseudo/v/2345678901', ' 2345678901 ']) assert.equal(lireVod(l), '2345678901', l);
  for (const l of ['https://www.twitch.tv/pseudo', 'https://clips.twitch.tv/Abc', 'https://exemple.com/videos/123456789', 'https://faux-twitch.tv.exemple.com/videos/123456789', 'javascript:alert(1)']) assert.equal(lireVod(l), null, l);
  assert.equal(lienVod('123', 3723), 'https://www.twitch.tv/videos/123?t=1h02m03s');
});

test('chrono et position des marques', () => {
  assert.equal(ecoule({ debut: 1000, fin: null }, 3_724_500), 3723);
  assert.equal(ecoule({ debut: 1000, fin: 11_000 }, 9e9), 10);
  assert.equal(tempsMarque({ appui: 10, recul: 30 }), 0);
  assert.equal(tempsMarque({ appui: 100, recul: 30 }, -20), 50);
  // Marque près du début : le recul ne doit pas fausser le décalage.
  assert.equal(tempsMarque({ appui: 10, recul: 30 }, 60), 40);
});

test('texte copié', () => {
  const t = texteListe({ debut: Date.now(), decalage: 0, vod: '99', marques: [
    { appui: 90, recul: 30, categorie: 'fail', note: ' chute ' }, { appui: 40, recul: 30, categorie: 'autre', note: '' }] });
  assert.match(t, /0:00:10 Autre\nhttps.*\?t=0h00m10s\n0:01:00 Fail : chute\nhttps.*\?t=0h01m00s$/);
});
