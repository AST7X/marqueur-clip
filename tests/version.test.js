// L'appli gardée sur l'appareil : mêmes numéros de version partout, aucun fichier oublié, et tout est demandé d'un coup à la première ouverture.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import outil from './empreinte.cjs';
const R = path.join(import.meta.dirname, '../public/montage'), lire = (f) => fs.readFileSync(path.join(R, f), 'utf8'), sw = lire('sw.js');
const { FICHIERS, FIXES } = outil.fichiersDe(sw);
/** Fichiers dont app.js a besoin pour démarrer, de proche en proche. */
const demarrage = (depart = 'js/app.js') => {
  const vus = new Set(), suivre = (f) => { if (vus.has(f)) return; vus.add(f); for (const [, m] of lire(f).matchAll(/^(?:import|export)\s(?:[^'"\n]*?from\s*)?['"]([^'"]+)['"]/gm)) suivre(m === 'mediabunny' ? 'vendor/mediabunny-1.66.8-2.js' : path.posix.join(path.posix.dirname(f), m)); };
  suivre(depart); return [...vus];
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
test('la page demande d’avance ce qui sert au démarrage, puis les panneaux', () => {
  const [l, suite] = [...lire('index.html').matchAll(/demanderTout\('([^']+)'\)/g)].map(([, x]) => x.split(' ').map((f) => `${f}.js`)), debut = demarrage();
  assert.deepEqual([...l].sort(), debut.filter((f) => f !== 'js/app.js').sort());
  assert.deepEqual([...suite].sort(), demarrage('js/panneaux.js').filter((f) => !debut.includes(f)).sort());
  assert.ok(!debut.some((f) => /panneau|vignettes/.test(f)), 'l’accueil n’attend pas les panneaux');
});
test('les modèles d’IA voyagent compressés et rien ne demande un fichier absent', () => {
  for (const f of ['profondeur/profondeur-1.bin', 'profondeur/profondeur-2.bin', 'detourage/objet-0.bin', 'detourage/objet-1.bin', 'voix/voix-0.bin', 'voix/voix-1.bin', 'voix/voix-2.bin', 'lecture/lire.onnx', 'lecture/trouver.onnx']) {
    const g = fs.statSync(path.join(R, 'vendor', `${f}.gz`)).size; assert.ok(g > 1e6 && g < 25 * 2 ** 20, `${f} : ${g}`); assert.ok(!fs.existsSync(path.join(R, 'vendor', f)), `${f} en double`);
  }
  for (const f of sw.match(/PERIMES = \[([^\]]+)\]/)[1].match(/[^' ,]+/g)) assert.ok(!FIXES.includes(f) && !fs.existsSync(path.join(R, f)), `${f} est périmé`);
});
