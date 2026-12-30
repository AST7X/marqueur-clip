const http = require('http'), fs = require('fs'), path = require('path');
const racine = path.join(__dirname, '../public');
const types = { html: 'text/html', js: 'text/javascript', wasm: 'application/wasm', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };

/** Sert public/ ; remplacements : { '/config.js': 'contenu' } */
module.exports = (remplacements = {}) => http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  const f = path.join(racine, p.endsWith('/') ? `${p}index.html` : p);
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  const isole = p.startsWith('/montage/') ? { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' } : {};
  r.writeHead(200, { 'content-type': types[f.split('.').pop()] || 'text/plain', ...isole });
  if (remplacements[p]) return r.end(remplacements[p]);
  fs.createReadStream(f).pipe(r);
});
