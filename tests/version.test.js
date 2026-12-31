// L'appli gardée sur l'appareil : mêmes numéros de version partout, aucun fichier oublié, et tout est demandé d'un coup à la première ouverture.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import outil from './empreinte.cjs';
const R = path.join(import.meta.dirname, '../public/montage'), lire = (f) => fs.readFileSync(path.join(R, f), 'utf8'), sw = lire('sw.js');
const { FICHIERS, FIXES } = outil.fichiersDe(sw);
/** Fichiers dont app.js a besoin pour démarrer, de proche en proche. */
const demarrage = () => {
  const vus = new Set(), suivre = (f) => { if (vus.has(f)) return; vus.add(f); for (const [, m] of lire(f).matchAll(/^(?:import|export)\s(?:[^'"\n]*?from\s*)?['"]([^'"]+)['"]/gm)) suivre(m === 'mediabunny' ? 'vendor/mediabunny.js' : path.posix.join(path.posix.dirname(f), m)); };
  suivre('js/app.js'); return [...vus];
};

test('la version est la même dans app.js, sw.js et version.txt', () => {
  const v = lire('version.txt'); assert.match(v, /^\d+$/); assert.equal(sw.match(/const VERSION = (\d+)/)[1], v); assert.equal(lire('js/app.js').match(/const VERSION = (\d+)/)[1], v);
});
test('l’empreinte de sw.js est celle des fichiers publiés', () => {
  assert.equal(sw.match(/EMPREINTE = '([^']*)'/)[1], outil.empreinte(sw), 'lance : node tests/empreinte.cjs --ecrire');
});
test('tous les fichiers de l’appli sont gardés pour l’ouvrir sans réseau', () => {
  for (const f of fs.readdirSync(path.join(R, 'js'))) assert.ok(FICHIERS.includes(`js/${f}`), `${f} manque dans sw.js`);
  for (const f of [...FICHIERS.slice(1), ...FIXES]) assert.ok(fs.existsSync(path.join(R, f)), `${f} n’existe pas`);
  for (const f of demarrage()) assert.ok([...FICHIERS, ...FIXES].includes(f), `${f} sert au démarrage`);
});
test('la page demande d’avance tout ce qui sert au démarrage', () => {
  const l = lire('index.html').match(/\('(vendor\/mediabunny [^']+)'\)\.split/)[1].split(' ').map((f) => `${f}.js`);
  assert.deepEqual([...l].sort(), demarrage().filter((f) => f !== 'js/app.js').sort());
});
