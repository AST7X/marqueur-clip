// Empreinte de tous les fichiers que sw.js garde sur l'appareil. À refaire après chaque changement : node tests/empreinte.cjs --ecrire
const fs = require('fs'), path = require('path'), { createHash } = require('crypto');
const R = path.join(__dirname, '../public/montage'), sha = (x) => createHash('sha256').update(x).digest();
const fichiersDe = (sw) => new Function('self', `${sw}; return { FICHIERS, FIXES };`)({ addEventListener() {} });
/** remplacements : contenus servis à la place des vrais, comme dans serveur.cjs. */
const empreinte = (sw = fs.readFileSync(path.join(R, 'sw.js'), 'utf8'), remplacements = {}) => sha(Buffer.concat(fichiersDe(sw).FICHIERS.map((f) => sha(remplacements[`/montage/${f}`] ?? fs.readFileSync(path.join(R, f === './' ? 'index.html' : f)))))).toString('hex').slice(0, 16);
const poser = (sw, e) => sw.replace(/EMPREINTE = '[^']*'/, `EMPREINTE = '${e}'`);
module.exports = { empreinte, poser, fichiersDe };
if (require.main === module) { const f = path.join(R, 'sw.js'), sw = fs.readFileSync(f, 'utf8'), e = empreinte(sw); if (process.argv[2] === '--ecrire') fs.writeFileSync(f, poser(sw, e)); console.log(e); }
