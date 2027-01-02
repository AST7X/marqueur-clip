// La description proposée après l'export : elle colle au montage, et TikTok l'accepte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_HASHTAGS, resumer, phrases, lireHashtags, hashtags, garderHashtags, composer } from '../public/montage/js/description.js';

test('la phrase parle de ce qui se passe dans le montage', () => {
  const r = resumer({ kills: [2, 5, 9, 30], duree: 40, ips: 120 }); assert.deepEqual([r.n, r.suite, r.temps, r.jeu], [4, 3, 28, true]); assert.equal(phrases(r)[0], '4 kills en 28 secondes, tu fais mieux ?'); assert.ok(phrases(r).includes('3 d’affilée, sans respirer.'));
  assert.equal(phrases(resumer({ kills: [1, 1.5, 2], duree: 3 }))[0], 'Ils étaient trois, il en reste zéro.'); assert.equal(phrases(resumer({ kills: [3], duree: 9 }))[0], 'Il ne m’a jamais vu.'); assert.ok(phrases(resumer({ kills: [1, 3], duree: 9 })).includes('Double kill, ils n’ont rien vu venir.'));
  const libre = resumer({ duree: 12 }); assert.ok(!phrases(libre).some((x) => /kill|Fortnite|duo|clip/.test(x))); assert.ok(!hashtags(libre, []).includes('#fortnite'));
});
test('jamais plus de cinq hashtags, et toujours les bons', () => {
  for (const kills of [[], [1], [1, 2, 3]]) for (const reel of [false, true]) for (const ips of [30, 120]) { const r = resumer({ kills, duree: 10, ips, reel }); for (let i = 0; i < 9; i++) { const t = composer(r, i, hashtags(r, [])); assert.ok(lireHashtags(t).length === MAX_HASHTAGS && t.length < 150, t); assert.doesNotMatch(t, /undefined|NaN/); } }
  assert.equal(hashtags({}, ['#a', '#b', '#c', '#d', '#e', '#f']).length, 5); assert.deepEqual(lireHashtags('Salut #Été2026 et #pour_toi, #pour_toi !'), ['#été2026', '#pour_toi']);
});
test('les hashtags écrits à la main reviennent la fois d’après', () => {
  const m = new Map(); globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const r = resumer({ kills: [1], duree: 5 }), p = hashtags(r); assert.equal(garderHashtags(composer(r), p), false); assert.equal(m.size, 0); assert.equal(garderHashtags('Mon clip #monpseudo #fortnite', p), true); assert.deepEqual(hashtags(r), ['#monpseudo', '#fortnite']);
  m.set('braise-hashtags', '{cassé'); assert.equal(hashtags(r).length, 5); m.set('braise-hashtags', '{"a":1}'); assert.equal(hashtags(r).length, 5); delete globalThis.localStorage;
});
