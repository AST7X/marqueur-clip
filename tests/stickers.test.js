import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STICKERS, FAMILLES, LIGNES, calqueSticker, etatSticker } from '../public/montage/js/stickers.js';

const racine = new URL('../public/montage/', import.meta.url), polices = fs.readFileSync(new URL('js/polices.js', racine), 'utf8');

test('chaque sticker a un nom, une famille, et une police ou une image qui existe', () => {
  assert.ok(STICKERS.size > 220); const noms = new Set();
  for (const s of STICKERS.values()) {
    assert.ok(s.nom, `${s.cle} sans nom`); assert.ok(FAMILLES.includes(s.famille)); assert.ok(!noms.has(`${s.famille} ${s.nom}`), `${s.nom} en double`); noms.add(`${s.famille} ${s.nom}`);
    if (s.code) for (const d of ['', 'mini/']) assert.ok(fs.existsSync(new URL(`vendor/stickers/${d}${s.code}.webp`, racine)), `${d}${s.code}.webp`);
    else { assert.match(polices, new RegExp(`['|]${s.police}['|=]`), `${s.cle} : police ${s.police}`); assert.ok(s.couleurs.every((c) => /^#[0-9a-f]{6}$/i.test(c)), s.cle); }
  }
  assert.ok(Object.keys(LIGNES).every((m) => [...STICKERS.values()].some((s) => s.modele === m)));
});
test('aucune planche ne traîne sans servir', () => {
  const codes = new Set([...STICKERS.values()].map((s) => s.code)); for (const f of fs.readdirSync(new URL('vendor/stickers/', racine))) if (f.endsWith('.webp')) assert.ok(codes.has(f.slice(0, -5)), f);
});
test('les stickers plein cadre couvrent l’image dans tous les formats', () => {
  for (const [l, h] of [[1080, 1920], [1920, 1080], [1080, 1080]]) {
    const petit = Math.min(l, h), lignes = calqueSticker('lignes', l, h), feu = calqueSticker('feu', l, h), mdr = calqueSticker('mdr', l, h);
    assert.ok(lignes.taille * petit >= Math.max(l, h)); assert.ok(feu.taille * petit >= l); const bas = (0.5 + feu.y) * h + (feu.taille * petit * 0.33) / 2; assert.ok(Math.abs(bas - h) < 2, `feu au ras du bas : ${bas}`); assert.ok(mdr.taille * petit < l * 0.6);
  }
});
test('un sticker boucle, se fige et change d’allure', () => {
  const c = { sticker: 'e1f602' }, b = STICKERS.get('e1f602').boucle; assert.equal(etatSticker(c, 0.5, 3).t, etatSticker(c, 0.5 + b, 3).t); assert.notEqual(etatSticker(c, 0.2, 3).t, etatSticker(c, 1, 3).t);
  assert.equal(etatSticker({ sticker: 'mdr', fige: true }, 0.2, 3).t, etatSticker({ sticker: 'mdr', fige: true }, 2, 3).t); assert.equal(etatSticker({ sticker: 'mdr', allure: 2 }, 1, 3).t, 2); assert.equal(etatSticker({ sticker: 'inconnu' }, 1, 3), null);
});
