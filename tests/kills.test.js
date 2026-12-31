// Lecture des annonces de kill : mots reconnus malgré les fautes de lecture, regroupement image par image.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sensLigne, killDansLignes, regrouperKills, ecart, brut } from '../public/montage/js/mots-kills.js';

const ligne = (texte, y, sur = 0.9, x = 0.5) => ({ texte, sur, x, y, h: 0.05 });
test('les annonces sont comprises dans plusieurs langues, même mal lues', () => {
  for (const [t, genre, nom] of [['KNOCKED!', 'terre', ''], ['KN0CKED', 'terre', ''], ['ELIMINATED Frozen_by_doudou', 'elim', 'Frozen_by_doudou'], ['ÉLIMINÉ Kevin', 'elim', 'Kevin'], ['ELIMlNATED', 'elim', ''], ['MIS À TERRE', 'terre', ''], ['DERRIBADO Juan', 'terre', 'Juan'], ['ELIMINIERT', 'elim', '']]) { const s = sensLigne(t); assert.equal(s?.genre, genre, t); assert.equal(s.nom, nom, t); }
  for (const t of ['TO DEPLOY CRASH PAD', 'Cannot Do That Now', 'ELIMINATED BY Kevin', 'Éliminé par Kevin', 'KNOCKED BY Bob', '150', 'RARE OVERI', 'REBOOTS ENDING IN', 'Frozen_by_doudou', '', 'LIMITED']) assert.equal(sensLigne(t), null, t);
});
test('le pseudo est pris sous le mot, et une ligne peu sûre ne compte pas', () => {
  assert.deepEqual(killDansLignes([ligne('TO DEPLOY', 0.1), ligne('KNOCKED!', 0.5), ligne('Frozen_by_doudou', 0.58)]), { genre: 'terre', nom: 'Frozen_by_doudou', sur: 0.9 });
  assert.equal(killDansLignes([ligne('KNOCKED!', 0.5, 0.4)]), null); assert.equal(killDansLignes([ligne('ELIMINATED', 0.5), ligne('by Kevin', 0.56)]), null);
});
test('une annonce qui reste à l’écran ne fait qu’un kill, deux joueurs en font deux', () => {
  const k = (nom, genre = 'terre') => ({ genre, nom, sur: 0.9 }), vus = [[0, null], [0.5, k('Bob')], [1, k('B0b')], [1.5, null], [2, k('Bob')], [2.5, null], [6, k('Alice')], [6.5, k('Alice')], [12, k('Bob', 'elim')], [12.5, null], [40, k('Zed', 'elim')]].map(([t, kill]) => ({ t, kill }));
  assert.deepEqual(regrouperKills(vus).map((x) => [x.t, x.nom]), [[0.5, 'Bob'], [6, 'Alice'], [40, 'Zed']]);
});
test('écart entre deux mots', () => { assert.equal(ecart('KNOCKED', 'KNOCKED'), 0); assert.equal(ecart('KNOKED', 'KNOCKED'), 1); assert.equal(brut('É1iminé!'), 'EIIMINEI'); });
