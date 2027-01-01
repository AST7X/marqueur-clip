const http = require('http'), fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '../public');
const types = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };

/** Sert public/ ; remplacements : { '/config.js': 'contenu' }. remplacements.google(q, r) répond à la place du serveur de connexion. */
module.exports = (remplacements = {}) => http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  if (remplacements.google && p.startsWith('/montage/google/')) return remplacements.google(q, r);
  const f = path.join(racine, p.endsWith('/') ? `${p}index.html` : p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const isole = p.startsWith('/montage/') && !p.startsWith('/montage/demenager/') ? { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } : {};
  r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain', ...isole });
  if (remplacements[p]) return r.end(remplacements[p]);
  fs.createReadStream(f).pipe(r);
});
