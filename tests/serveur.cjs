const http = require('http'), fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '../public');
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };

/** Sert public/ ; remplacements : { '/config.js': 'contenu' } */
module.exports = (remplacements = {}) => http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  const f = path.join(racine, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain' });
  if (remplacements[p]) return r.end(remplacements[p]);
  fs.createReadStream(f).pipe(r);
});
