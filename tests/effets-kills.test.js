// Effets posés sur les kills : au bon instant, sans dépasser la fin, et entièrement réversibles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AMBIANCES, elements, killsDuMontage, ralentir, retirer } from '../public/montage/js/effets-kills.js';
import * as P from '../public/montage/js/projet.js';
import { EFFETS } from '../public/montage/js/shaders.js';
import { BRUITAGES } from '../public/montage/js/son.js';
import { STICKERS } from '../public/montage/js/stickers.js';

const media = { id: 'm', kills: { l: [{ t: 3 }, { t: 5, main: true }, { t: 30 }] } }, donnees = () => media;
const projet = () => { const p = P.nouveauProjet(); p.principale.push(P.nouveauClip('video', { media: 'm', de: 1, a: 9 }), P.nouveauClip('video', { media: 'm', de: 28, a: 34 })); p.calques.push(P.nouveauClip('texte', { texte: 'à moi', debut: 7, a: 2 })); return P.enchainer(p); };
test('tout ce que les ambiances posent existe vraiment', () => {
  const fx = new Set(EFFETS.map((e) => e[0])); for (const [n, A] of Object.entries(AMBIANCES)) for (let i = 0; i < 9; i++) for (const x of A.poser(i)) { for (const f of Object.keys(x.fx ?? {})) assert.ok(fx.has(f), `${n} : ${f}`); if (x.son) assert.ok(BRUITAGES[x.son], x.son); if (x.sticker) assert.ok(STICKERS.has(x.sticker), x.sticker); }
});
test('les kills sont placés sur la frise, même coupés, ralentis ou accélérés', () => {
  const p = projet(); assert.deepEqual(killsDuMontage(p, donnees).map((k) => +k.t.toFixed(3)), [2, 4, 10]); p.principale[0].vitesse = 2; P.enchainer(p); assert.deepEqual(killsDuMontage(p, donnees).map((k) => +k.t.toFixed(3)), [1, 2, 6]);
});
test('rien ne dépasse la fin de la vidéo, le compteur compte et annonce les doublés', () => {
  for (const n of Object.keys(AMBIANCES)) { const l = elements([0.2, 2, 5.9], n, { compteur: true, fin: 6 }); assert.ok(l.length > 6); for (const x of l) { assert.ok(x.debut >= 0 && x.debut < 6); if (x.duree) assert.ok(x.debut + x.duree <= 6.0001, n); if (x.son) assert.equal(x.fin, 6); } }
  const t = elements([1, 3, 30], 'discret', { compteur: true, fin: 40 }).filter((x) => x.texte).map((x) => [x.texte, x.debut]); assert.deepEqual(t, [['1 kill', 1], ['2 kills', 3], ['DOUBLE KILL', 3], ['3 kills', 30]]);
});
test('le ralenti allonge la vidéo, garde les textes sur la même image, et tout s’enlève', () => {
  const p = projet(), avant = JSON.stringify(p), image = P.tempsSource(p.principale[0], 7), n = ralentir(p, donnees, AMBIANCES.cinema.ralenti); assert.equal(n, 2); assert.ok(P.dureeProjet(p) > 15); const c = p.principale[0]; assert.ok(Math.abs(P.tempsSource(c, p.calques[0].debut - c.debut) - image) < 0.01);
  p.calques.push(P.nouveauClip('effet', { kill: true })); p.sons.push(P.nouveauClip('son', { kill: true })); retirer(p); p.calques[0].debut = Math.round(p.calques[0].debut * 1e4) / 1e4; assert.equal(JSON.stringify(p), avant);
  const q = projet(); q.principale[0].courbe = [[0, 1], [1, 2]]; assert.equal(ralentir(q, donnees, AMBIANCES.cinema.ralenti), 1); retirer(q); assert.ok(q.principale[0].courbe, 'la courbe faite à la main reste');
});
