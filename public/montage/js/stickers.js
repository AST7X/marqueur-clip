// Stickers animés. Les dessinés le sont en direct, à la taille voulue, avec un texte et des couleurs modifiables ; les emojis 3D (Fluent, Microsoft, licence MIT) viennent de planches d'images.
import { borner } from './projet.js';

const TAU = Math.PI * 2, hasard = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const entre = (a, b, u) => a + (b - a) * u, douce = (u) => { u = borner(u, 0, 1); return u * u * (3 - 2 * u); }, ressort = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 1 - Math.cos(u * 11) * Math.exp(-u * 5.5));
/** Mouvement image par image, comme du papier découpé : n poses par seconde. */
const pose = (t, n = 7) => Math.floor(t * n + 1e-6);

// ---------- Outils de dessin. Unité : 100 = la hauteur d'une ligne de texte ----------
let E = 1; // points réels par unité : les ombres du navigateur ne suivent pas l'échelle
const SECOURS = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
const police = (x, nom, taille, gras = '') => { x.font = `${gras} ${taille}px "${nom}", ${SECOURS}`; };
const large = (x, s) => x.measureText(s).width;
const ombre = (x, flou = 0, dy = 0, couleur = '#0008', dx = 0) => { x.shadowColor = flou || dy || dx ? couleur : 'transparent'; x.shadowBlur = flou * E; x.shadowOffsetX = dx * E; x.shadowOffsetY = dy * E; };
const boite = (x, l, t, w, h, r) => { x.beginPath(); x.roundRect(l, t, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
const rond = (x, a, b, r, r2 = r, rot = 0) => { x.beginPath(); x.ellipse(a, b, r, r2, rot, 0, TAU); };
const chemin = (x, ...p) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); };
const degrade = (x, y0, y1, ...c) => { const g = x.createLinearGradient(0, y0, 0, y1); c.forEach((v, i) => (Array.isArray(v) ? g.addColorStop(v[0], v[1]) : g.addColorStop(c.length > 1 ? i / (c.length - 1) : 0, v))); return g; };
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), melange = (a, b, u) => { const p = rgb(a), q = rgb(b); return `#${p.map((v, i) => Math.round(entre(v, q[i], u)).toString(16).padStart(2, '0')).join('')}`; };
const clair = (c, u = 0.35) => melange(c, '#ffffff', u), fonce = (c, u = 0.35) => melange(c, '#000000', u), sombre = (c) => { const [r, v, b] = rgb(c); return r * 0.3 + v * 0.59 + b * 0.11 < 140; };
const tourner = (x, deg, f, ex = 1, ey = ex) => { x.save(); x.rotate((deg * Math.PI) / 180); x.scale(ex, ey); f(); x.restore(); };
const poser = (x, a, b, f, deg = 0, ex = 1, ey = ex) => { x.save(); x.translate(a, b); x.rotate((deg * Math.PI) / 180); x.scale(ex, ey); f(); x.restore(); };
/** Reflet qui passe sur ce qui est déjà dessiné. u : 0 à 1 */
const reflet = (x, u, l, h, force = 0.75) => { if (u <= 0 || u >= 1) return; ombre(x); const p = entre(-l * 0.8, l * 0.8, u), g = x.createLinearGradient(p - 45, -20, p + 45, 20); g.addColorStop(0, '#fff0'); g.addColorStop(0.5, `rgba(255,255,255,${force})`); g.addColorStop(1, '#fff0'); x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = g; x.fillRect(-l, -h, l * 2, h * 2); x.restore(); };
const etoile = (x, n, r1, r2, rot = 0, bruit = 0, ex = 1, ey = 1) => { x.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * TAU, r = (i % 2 ? r2 : r1) * (1 + (bruit ? (hasard(i * 3 + 1) - 0.5) * bruit : 0)); x.lineTo(Math.cos(a) * r * ex, Math.sin(a) * r * ey); } x.closePath(); };
const eclat = (x, a, b, r, couleur = '#fff') => { x.save(); x.translate(a, b); x.fillStyle = couleur; x.beginPath(); for (let i = 0; i < 4; i++) { const g = (i / 4) * TAU, k = g + TAU / 8; if (!i) x.moveTo(Math.cos(g) * r, Math.sin(g) * r); x.quadraticCurveTo(0, 0, Math.cos(g + TAU / 4) * r, Math.sin(g + TAU / 4) * r); void k; } x.fill(); x.restore(); };
const coeur = (x, r) => { x.beginPath(); x.moveTo(0, r * 0.9); x.bezierCurveTo(-r * 1.5, -r * 0.1, -r * 0.95, -r * 1.05, -r * 0.42, -r * 0.92); x.bezierCurveTo(-r * 0.15, -r * 0.86, 0, -r * 0.6, 0, -r * 0.45); x.bezierCurveTo(0, -r * 0.6, r * 0.15, -r * 0.86, r * 0.42, -r * 0.92); x.bezierCurveTo(r * 0.95, -r * 1.05, r * 1.5, -r * 0.1, 0, r * 0.9); x.closePath(); };
const curseurSouris = (x, a, b, k = 1) => poser(x, a, b, () => { chemin(x, [0, 0], [0, 40], [9.5, 31.5], [16, 46], [23, 43], [16.5, 29], [29, 28]); x.closePath(); ombre(x, 5, 3, '#0007'); x.fillStyle = '#fff'; x.fill(); ombre(x); x.strokeStyle = '#111'; x.lineWidth = 3; x.lineJoin = 'round'; x.stroke(); }, 0, k);
const texte = (x, s, a, b, couleur, aligne = 'center') => { x.textAlign = aligne; x.fillStyle = couleur; x.fillText(s, a, b); };
/** Texte qui rentre toujours dans la largeur donnée. */
const tenir = (x, s, a, b, l, couleur, aligne = 'left') => { const w = large(x, s), k = Math.min(1, l / w); x.save(); x.translate(a, b); x.scale(k, k); texte(x, s, 0, 0, couleur, aligne); x.restore(); };
const nombre = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.', ',')} M` : v >= 1e4 ? `${(v / 1e3).toFixed(1).replace('.', ',')} k` : Math.round(v).toLocaleString('fr-FR'));
/** Fait grimper le nombre contenu dans un texte (« 12 400 », « +1000 »). */
const grimper = (s, u) => s.replace(/\d[\d\s\u202f\u00a0]*/, (m) => { const fin = m.match(/\s*$/)[0], v = +m.replace(/\D/g, ''); return (v >= 1000 || /\D/.test(m.trim()) ? Math.round(v * u).toLocaleString('fr-FR') : String(Math.round(v * u))) + fin; });

// ---------- Modèles ----------
/** Chaque modèle : mesure(x, s) → [largeur, hauteur] ; trace(x, t, s) dessine centré sur 0,0.
    s : { L : lignes de texte, c : couleurs, p : police, u : avancée dans le clip (0 à 1), d : durée du clip, o : réglages du sticker } */
const encre = (x, m) => { const v = x.measureText(m); return Math.max(v.width, 2 * Math.max(v.width / 2 + Math.max(0, (v.actualBoundingBoxRight ?? 0) - v.width), v.width / 2 + Math.max(0, v.actualBoundingBoxLeft ?? 0))); };
const lignesDe = (x, s, corps, inter = 0.92) => ({ w: Math.max(...s.L.map((l) => encre(x, l)), 20), h: corps * (s.L.length - 1) * inter, y: (i) => corps * (i - (s.L.length - 1) / 2) * inter + corps * (s.o.base ?? 0.35) });
const secouer = (s, t) => { const n = pose(t, s.o.vite ?? 6); switch (s.o.anim ?? 'papier') { case 'papier': return [[-2.5, 1.5, -1, 2.5][n % 4], 1, 0]; case 'pouls': { const u = (t * 1.6) % 1; return [0, 1 + 0.07 * Math.exp(-u * 5) * Math.sin(u * 14 + 1), 0]; } case 'tremble': return [(hasard(pose(t, 24)) - 0.5) * 5, 1, (hasard(pose(t, 24) + 9) - 0.5) * 5]; case 'saute': { const u = (t * 1.3) % 1; return [0, 1, -Math.abs(Math.sin(u * Math.PI)) * 14]; } case 'balance': return [Math.sin(t * TAU * 0.6) * 5, 1, 0]; default: return [0, 1, 0]; } };

const M = {
  /** Autocollant découpé : lettres épaisses, contour foncé, bord blanc. */
  decoupe: {
    mesure(x, s) { police(x, s.p, 100); const l = lignesDe(x, s, 100); return [l.w + 84, l.h + 154 + l.w * 0.11]; },
    trace(x, t, s) {
      police(x, s.p, 100); const l = lignesDe(x, s, 100), [a, k, dy] = secouer(s, t), [c1, c2, bord = '#ffffff'] = s.c, H = l.h + 100; x.textAlign = 'center'; x.lineJoin = 'round'; x.miterLimit = 2;
      poser(x, 0, dy, () => {
        const tout = (f) => s.L.forEach((m, i) => f(m, l.y(i)));
        x.strokeStyle = x.fillStyle = bord; x.lineWidth = 40; ombre(x, 9, 6, '#0009'); tout((m, y) => x.strokeText(m, 0, y)); ombre(x); tout((m, y) => x.strokeText(m, 0, y));
        x.strokeStyle = s.o.trait ?? fonce(c2, 0.72); x.lineWidth = 17; tout((m, y) => { x.strokeText(m, 0, y + 4); x.strokeText(m, 0, y); });
        tout((m, y) => { x.fillStyle = degrade(x, y - 76, y + 6, clair(c1, 0.25), c1, c2); x.fillText(m, 0, y); });
        x.save(); x.globalCompositeOperation = 'source-atop'; tout((m, y) => { x.save(); x.beginPath(); x.rect(-l.w, y - 90, l.w * 2, 47); x.clip(); x.fillStyle = '#ffffff40'; x.fillText(m, 0, y - 3); x.restore(); }); x.restore();
        reflet(x, ((t * 0.55) % 1) * 2.2 - 0.4, l.w + 60, H, 0.6);
      }, a + (s.o.rot ?? -4), k);
    },
  },
  /** Explosion de bande dessinée. */
  eclat: {
    mesure(x, s) { police(x, s.p, 100); const l = lignesDe(x, s, 100); return [l.w * 1.55 + 120, (l.h + 100) * 1.75 + 60]; },
    trace(x, t, s, [L, H]) {
      const n = pose(t, 8), k = 1 + 0.05 * Math.sin(t * TAU * 1.6), [c1, c2, c3 = '#ffffff'] = s.c, r = 100, ex = (L / 2 - 14) / r, ey = (H / 2 - 14) / r; x.lineJoin = 'round';
      tourner(x, (n % 2) * 1.6 - 0.8, () => {
        etoile(x, 13, r, 74, n % 2 ? 0.06 : 0, 0.24, ex, ey); ombre(x, 2, 8, '#000a', 5); x.fillStyle = '#16110d'; x.fill(); ombre(x); x.strokeStyle = '#16110d'; x.lineWidth = 13; x.stroke(); x.fillStyle = c2; x.fill();
        etoile(x, 13, r * 0.83, 61, n % 2 ? 0.06 : 0, 0.24, ex, ey); x.fillStyle = c1; x.fill();
        x.save(); x.clip(); x.fillStyle = `${c2}66`; for (let j = -7; j <= 7; j++) for (let i = -12; i <= 12; i++) { const a = (i + (j % 2) / 2) * 22, b = j * 19, d = Math.hypot(a / (L * 0.42), b / (H * 0.42)); if (d > 0.35) { rond(x, a, b, Math.min(9, d * 8)); x.fill(); } } x.restore();
      }, k);
      police(x, s.p, 100); x.textAlign = 'center'; const l = lignesDe(x, s, 100); tourner(x, -7, () => s.L.forEach((m, i) => { const y = l.y(i); x.strokeStyle = '#16110d'; x.lineWidth = 19; x.strokeText(m, 5, y + 6); x.strokeText(m, 0, y); x.fillStyle = degrade(x, y - 75, y, '#ffffff', c3); x.fillText(m, 0, y); }), 1 + 0.04 * Math.sin(t * TAU * 1.6 + 1));
    },
  },
  /** Jeu vidéo rétro, en gros pixels. */
  pixel: {
    mesure(x, s) { police(x, s.p, 60); const l = lignesDe(x, s, 78, 1); return [l.w + 70, l.h + 120]; },
    trace(x, t, s, [L, H]) {
      police(x, s.p, 60); const l = lignesDe(x, { ...s, o: { ...s.o, base: 0.4 } }, 78, 1), [c1, c2] = s.c, w = L - 16, h = H - 16, p = 8, bloc = (d, c) => { x.fillStyle = c; x.fillRect(-w / 2 + d + p, -h / 2 + d, w - 2 * d - 2 * p, h - 2 * d); x.fillRect(-w / 2 + d, -h / 2 + d + p, w - 2 * d, h - 2 * d - 2 * p); };
      x.save(); x.translate(0, 8); bloc(0, '#0007'); x.restore(); bloc(0, '#0d0b14'); bloc(p, c2); x.fillStyle = clair(c2, 0.4); x.fillRect(-w / 2 + 2 * p, -h / 2 + p, w - 4 * p, p); x.fillStyle = fonce(c2, 0.35); x.fillRect(-w / 2 + 2 * p, h / 2 - 2 * p, w - 4 * p, p);
      const v = s.o.clignote && (t * 1.5) % 1 > 0.7; if (!v) s.L.forEach((m, i) => { texte(x, m, 4, l.y(i) + 6, '#0d0b14'); texte(x, m, 0, l.y(i), c1); });
    },
  },
  /** Coup de tampon encreur. */
  tampon: {
    mesure(x, s) { police(x, s.p, 100); const l = lignesDe(x, s, 100); return [l.w + 140, l.h + 170 + l.w * 0.15]; },
    trace(x, t, s, [L0, H0]) {
      const w = (L0 - 140), L = w + 110, H = H0 - w * 0.15;
      const u = borner(t / 0.22, 0, 1), k = entre(2.2, 1, 1 - (1 - u) ** 3), [c1] = s.c; x.globalAlpha = Math.min(1, u * 1.5);
      tourner(x, -8, () => { police(x, s.p, 100); const l = lignesDe(x, s, 100); x.strokeStyle = c1; x.lineWidth = 11; boite(x, -L / 2 + 22, -H / 2 + 26, L - 44, H - 52, 16); x.stroke(); x.lineWidth = 4; boite(x, -L / 2 + 36, -H / 2 + 40, L - 72, H - 80, 9); x.stroke(); s.L.forEach((m, i) => texte(x, m, 0, l.y(i), c1));
        x.save(); x.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 170; i++) { x.globalAlpha = 0.35 + hasard(i) * 0.65; rond(x, (hasard(i + 50) - 0.5) * L, (hasard(i + 90) - 0.5) * H, 0.8 + hasard(i + 7) ** 3 * 7, 0.8 + hasard(i + 17) ** 3 * 4, hasard(i) * 3); x.fill(); } x.restore(); }, k * 0.95);
    },
  },
  /** Enseigne au néon, avec ses faux contacts. */
  neon: {
    mesure(x, s) { police(x, s.p, 100); const l = lignesDe(x, s, 100, 1); return [l.w + 130, l.h + 190]; },
    trace(x, t, s, [L, H]) {
      const q = pose(t, 18) % 54, mort = q === 3 || q === 5 || q === 31, f = mort ? 0.25 : 1, [c1, c2] = s.c; police(x, s.p, 100); const l = lignesDe(x, s, 100, 1); x.lineJoin = x.lineCap = 'round';
      const tube = (c, e, dessin) => { x.globalAlpha = f; x.strokeStyle = c; ombre(x, 34, 0, c); x.lineWidth = e * 1.9; dessin(); ombre(x, 14, 0, c); dessin(); ombre(x); x.strokeStyle = clair(c, 0.8); x.lineWidth = e * 0.75; dessin(); x.globalAlpha = 1; };
      tube(c2, 5, () => { boite(x, -L / 2 + 38, -H / 2 + 38, L - 76, H - 76, 34); x.stroke(); }); x.textAlign = 'center'; s.L.forEach((m, i) => tube(c1, 4.2, () => x.strokeText(m, 0, l.y(i))));
    },
  },
  /** Bout de ruban adhésif écrit au feutre. */
  ruban: {
    mesure(x, s) { police(x, s.p, 80); const l = lignesDe(x, s, 80); return [l.w + 124, l.h + 140 + l.w * 0.08]; },
    trace(x, t, s, [L, H0]) { const H = H0 - (L - 124) * 0.08, [c1, c2] = s.c, w = L / 2 - 14, h = H / 2 - 24; tourner(x, -3 + [-1, 0.8, 0, 1.2][pose(t, 5) % 4], () => { x.beginPath(); x.moveTo(-w, -h); x.lineTo(w, -h); for (let i = 0; i <= 8; i++) x.lineTo(w - (i % 2 ? 9 : 0), -h + (i / 8) * 2 * h); for (let i = 8; i >= 0; i--) x.lineTo(-w + (i % 2 ? 9 : 0), -h + (i / 8) * 2 * h); x.closePath(); ombre(x, 10, 5, '#0007'); x.fillStyle = c2; x.fill(); ombre(x); x.save(); x.clip(); x.fillStyle = '#ffffff26'; x.fillRect(-w, -h, w * 2, h * 0.7); x.restore(); police(x, s.p, 80); const l = lignesDe(x, s, 80); s.L.forEach((m, i) => texte(x, m, 0, l.y(i), c1)); }); },
  },
  /** Points d'aura qui montent (ou qui descendent). */
  aura: {
    mesure(x, s) { police(x, s.p, 110); const a = large(x, s.L[0] ?? ''); police(x, s.p, 54); return [Math.max(a, large(x, s.L[1] ?? '')) + 130, 230]; },
    trace(x, t, s, [L]) {
      const u = 1 - (1 - borner(t / 1.1, 0, 1)) ** 3, [c1, c2] = s.c, bas = /^\s*[-−]/.test(s.L[0]); x.textAlign = 'center'; x.lineJoin = 'round';
      for (let i = 0; i < 22; i++) { const v = (hasard(i) + t * (0.35 + hasard(i + 40) * 0.5)) % 1, a = (hasard(i + 9) - 0.5) * (L - 60), b = (bas ? -1 : 1) * entre(95, -100, v); x.globalAlpha = Math.sin(v * Math.PI) * 0.9; eclat(x, a, b, 7 + hasard(i + 3) * 10, i % 3 ? c1 : '#fff'); } x.globalAlpha = 1;
      police(x, s.p, 110); const m = grimper(s.L[0], u); ombre(x, 30, 0, c1); x.strokeStyle = '#120d1c'; x.lineWidth = 20; x.strokeText(m, 0, 18); ombre(x); x.fillStyle = degrade(x, -70, 18, '#ffffff', c1, c2); x.fillText(m, 0, 18);
      if (s.L[1]) { police(x, s.p, 54); x.lineWidth = 14; x.strokeText(s.L[1], 0, 78); texte(x, s.L[1], 0, 78, '#fff'); }
    },
  },
  /** Jauge qui se remplit : titre, puis pourcentage. */
  jauge: {
    mesure: () => [460, 170],
    trace(x, t, s) {
      const [c1, c2] = s.c, but = borner((parseFloat((s.L[1] ?? '100').replace(',', '.').match(/[\d.]+/)?.[0] ?? '100') || 0) / 100, 0, 1), u = (1 - (1 - borner(t / 1.4, 0, 1)) ** 3) * but, tr = but > 0.85 && u > but * 0.9 ? (hasard(pose(t, 20)) - 0.5) * 5 : 0; x.translate(tr, 0);
      boite(x, -218, -72, 436, 144, 26); ombre(x, 16, 7, '#0007'); x.fillStyle = '#14121bf2'; x.fill(); ombre(x); police(x, s.p, 40, '700'); tenir(x, s.L[0], -192, -20, 270, '#fff'); texte(x, `${Math.round(u * 100)} %`, 192, -20, c1, 'right');
      boite(x, -192, 8, 384, 36, 18); x.fillStyle = '#ffffff1f'; x.fill(); if (u > 0.01) { const w = Math.max(36, 384 * u), g = x.createLinearGradient(-192, 0, 192, 0); g.addColorStop(0, c2); g.addColorStop(1, c1); boite(x, -192, 8, w, 36, 18); ombre(x, 16, 0, c1); x.fillStyle = g; x.fill(); ombre(x); x.save(); x.clip(); x.fillStyle = '#ffffff38'; x.fillRect(-192, 8, w, 14); for (let i = -1; i < 14; i++) { const a = -192 + i * 34 + ((t * 40) % 34); chemin(x, [a, 44], [a + 14, 44], [a + 30, 8], [a + 16, 8]); x.fillStyle = '#ffffff1c'; x.fill(); } x.restore(); }
    },
  },
  /** Notification de téléphone : pictogramme, titre, message. */
  notif: {
    mesure: () => [640, 170],
    trace(x, t, s) {
      const u = ressort(borner(t / 0.7, 0, 1)), [c1, c2] = s.c, vib = t > 0.7 && t < 1.05 ? Math.sin(t * 90) * 3 : 0; x.globalAlpha = borner(t / 0.12, 0, 1); x.translate(vib, entre(-60, 0, u));
      boite(x, -302, -66, 604, 132, 38); ombre(x, 22, 8, '#0006'); x.fillStyle = '#f4f2f6f5'; x.fill(); ombre(x); boite(x, -278, -42, 84, 84, 22); x.fillStyle = degrade(x, -42, 42, c1, c2); x.fill(); x.font = `52px ${SECOURS}`; texte(x, s.o.ic ?? '🧠', -236, 19, '#fff');
      police(x, 'Inter', 31, '700'); tenir(x, s.L[0], -174, -8, 340, '#111'); police(x, 'Inter', 29); tenir(x, s.L.slice(1).join(' '), -174, 32, 450, '#3a3740'); police(x, 'Inter', 23); texte(x, 'maintenant', 278, -10, '#8b8792', 'right');
    },
  },
  /** Barre de recherche qui s'écrit toute seule. */
  recherche: {
    mesure: () => [700, 130],
    trace(x, t, s) {
      const n = Math.floor(borner(t / Math.max(0.6, Math.min(1.8, s.L[0].length * 0.07)), 0, 1) * [...s.L[0]].length), m = [...s.L[0]].slice(0, n).join(''), [c1] = s.c; boite(x, -334, -46, 668, 92, 46); ombre(x, 18, 7, '#0006'); x.fillStyle = '#fff'; x.fill(); ombre(x);
      x.strokeStyle = '#5b5762'; x.lineWidth = 7; x.lineCap = 'round'; rond(x, -286, -4, 15); x.stroke(); chemin(x, [-275, 7], [-264, 18]); x.stroke(); police(x, 'Inter', 37, '500'); const w = large(x, m), k = Math.min(1, 480 / Math.max(1, large(x, s.L[0]))); poser(x, -240, 13, () => { texte(x, m, 0, 0, '#17151c', 'left'); if (n < [...s.L[0]].length || (t * 1.6) % 1 < 0.55) { x.fillStyle = c1; x.fillRect(w + 4, -32, 4, 42); } }, 0, k);
      rond(x, 288, 0, 31); x.fillStyle = c1; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 6; x.lineJoin = 'round'; chemin(x, [276, 0], [299, 0]); x.stroke(); chemin(x, [290, -11], [301, 0], [290, 11]); x.stroke();
    },
  },
  /** Bouton d'abonnement : la souris arrive, clique, la cloche sonne. Lignes : avant, après. */
  abonne: {
    mesure: () => [560, 180],
    trace(x, t, s) {
      const [c1] = s.c, v = t % 4, clic = v > 1.1, u = borner((v - 1.1) / 0.25, 0, 1), k = v > 1 && v < 1.25 ? 0.93 : 1, a = entre(1, 0, douce((v - 3.7) / 0.3)); x.globalAlpha = Math.min(1, Math.max(a, 0));
      x.save(); x.scale(k, k); boite(x, -262, -56, 390, 112, 56); ombre(x, 16, 8, '#0007'); x.fillStyle = clic ? melange(c1, '#3b3842', u) : degrade(x, -56, 56, clair(c1, 0.15), c1); x.fill(); ombre(x); police(x, s.p, 50, '700'); tenir(x, clic ? s.L[1] ?? 'Abonné' : s.L[0], -67, 17, 330, '#fff', 'center'); x.restore();
      const cl = clic ? Math.sin((v - 1.1) * 26) * 24 * Math.exp(-(v - 1.1) * 1.6) : 0; rond(x, 206, 0, 56); ombre(x, 16, 8, '#0007'); x.fillStyle = clic ? melange('#ffffff', '#ffc93c', u) : '#fff'; x.fill(); ombre(x);
      poser(x, 206, -24, () => { x.fillStyle = '#1a171f'; x.beginPath(); x.moveTo(-27, 40); x.bezierCurveTo(-17, 30, -20, 12, -18, 4); x.bezierCurveTo(-15, -16, 15, -16, 18, 4); x.bezierCurveTo(20, 12, 17, 30, 27, 40); x.closePath(); x.fill(); rond(x, 0, 46, 8, 7); x.fill(); rond(x, 0, -11, 4); x.fill(); }, cl);
      if (v > 0.35) { const m = douce((v - 0.35) / 0.65), q = v > 2.6 ? douce((v - 2.6) / 0.4) : 0; x.globalAlpha *= 1 - q; curseurSouris(x, entre(200, 20, m), entre(110, 6, m), 1.3); }
    },
  },
  /** Bouton suivre : pseudo, puis invitation. */
  suivre: {
    mesure: () => [600, 170],
    trace(x, t, s) {
      const [c1, c2] = s.c, v = t % 3.4, ok = v > 1.2, p = ok ? ressort((v - 1.2) / 0.6) : 1; boite(x, -286, -66, 572, 132, 66); ombre(x, 18, 8, '#0007'); x.fillStyle = '#fff'; x.fill(); ombre(x);
      rond(x, -220, 0, 52); x.fillStyle = degrade(x, -52, 52, c1, c2); x.fill(); police(x, s.p, 58, '700'); texte(x, (s.L[0].replace(/^@/, '')[0] ?? 'A').toUpperCase(), -220, 21, '#fff'); police(x, s.p, 37, '700'); tenir(x, s.L[0], -150, -2, 225, '#16141b'); police(x, s.p, 27, '500'); tenir(x, s.L[1] ?? '', -150, 36, 225, '#77737f');
      poser(x, 184, 0, () => { boite(x, -78, -36, 156, 72, 36); x.fillStyle = ok ? '#eceaf0' : c1; x.fill(); x.strokeStyle = ok ? '#17151c' : '#fff'; x.lineWidth = 9; x.lineCap = x.lineJoin = 'round'; if (ok) chemin(x, [-17, 1], [-5, 13], [18, -12]); else { x.beginPath(); x.moveTo(-17, 0); x.lineTo(17, 0); x.moveTo(0, -17); x.lineTo(0, 17); } x.stroke(); }, 0, ok ? 0.85 + 0.15 * p : 1 + 0.05 * Math.sin(t * 7));
    },
  },
  /** Cœur et compteur de j'aime qui s'envole. */
  jaime: {
    mesure: () => [430, 260],
    trace(x, t, s) {
      const [c1] = s.c, k = ressort(t / 0.7) * (1 + 0.06 * Math.max(0, Math.sin(t * 9)) * Math.exp(-((t * 1.4) % 1) * 3)); for (let i = 0; i < 12; i++) { const v = (hasard(i) + t * 0.55) % 1; x.globalAlpha = (1 - v) * borner(t / 0.6, 0, 1); poser(x, -110 + (hasard(i + 5) - 0.5) * 110 * (0.4 + v), entre(10, -120, v), () => { coeur(x, 9 + hasard(i + 8) * 9); x.fillStyle = i % 3 ? c1 : clair(c1, 0.5); x.fill(); }, (hasard(i + 2) - 0.5) * 50); } x.globalAlpha = 1;
      poser(x, -110, 22, () => { coeur(x, 58); ombre(x, 14, 7, '#0008'); x.fillStyle = degrade(x, -55, 55, clair(c1, 0.25), c1); x.fill(); ombre(x); x.strokeStyle = '#fff'; x.lineWidth = 10; x.lineJoin = 'round'; x.stroke(); }, 0, k);
      police(x, s.p, 74, '700'); const v = +(s.L[0].replace(/\D/g, '') || 0), m = v ? nombre(v * (1 - (1 - borner(t / 1.8, 0, 1)) ** 3)) : s.L[0]; x.strokeStyle = '#16141b'; x.lineWidth = 15; x.lineJoin = 'round'; x.textAlign = 'left'; x.strokeText(m, -32, 48); texte(x, m, -32, 48, '#fff', 'left');
    },
  },
  /** Réponse à un commentaire : pseudo, puis message. */
  commentaire: {
    mesure(x, s) { return [620, 190 + (s.L.length > 2 ? 44 : 0)]; },
    trace(x, t, s, [, H]) {
      const [c1, c2] = s.c, k = ressort(t / 0.6), h = H - 40; x.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k); x.globalAlpha = borner(t / 0.12, 0, 1); boite(x, -290, -h / 2, 580, h, 30); ombre(x, 18, 8, '#0006'); x.fillStyle = '#fff'; x.fill(); ombre(x); chemin(x, [-230, h / 2 - 2], [-186, h / 2 - 2], [-236, h / 2 + 26]); x.fill();
      rond(x, -232, -h / 2 + 58, 36); x.fillStyle = degrade(x, -h / 2 + 20, -h / 2 + 94, c1, c2); x.fill(); police(x, 'Inter', 38, '700'); texte(x, (s.L[0].replace(/^@/, '')[0] ?? 'A').toUpperCase(), -232, -h / 2 + 72, '#fff'); police(x, 'Inter', 27, '500'); tenir(x, `Réponse au commentaire de ${s.L[0]}`, -180, -h / 2 + 50, 440, '#8a8691'); police(x, 'Inter', 38, '700'); s.L.slice(1).forEach((m, i) => tenir(x, m, -180, -h / 2 + 98 + i * 44, 440, '#17151c'));
    },
  },
  /** Sondage : question, réponse 1, réponse 2 (avec leurs pourcentages). */
  sondage: {
    mesure: () => [560, 320],
    trace(x, t, s) {
      const [c1, c2] = s.c, u = 1 - (1 - borner((t - 0.4) / 1.1, 0, 1)) ** 3, lire = (m = '') => [m.replace(/\d+\s*%/, '').trim(), +(m.match(/(\d+)\s*%/)?.[1] ?? 50)]; boite(x, -262, -142, 524, 284, 34); ombre(x, 18, 8, '#0006'); x.fillStyle = '#fff'; x.fill(); ombre(x); police(x, s.p, 42, '700'); tenir(x, s.L[0], 0, -82, 460, '#17151c', 'center');
      [s.L[1], s.L[2]].forEach((m, i) => { const [r, v] = lire(m), y = -46 + i * 88, c = i ? c2 : c1; boite(x, -232, y, 464, 72, 20); x.fillStyle = '#eeecf1'; x.fill(); x.save(); x.clip(); x.fillStyle = c; x.fillRect(-232, y, 464 * (v / 100) * u, 72); x.restore(); police(x, s.p, 35, '700'); tenir(x, r, -208, y + 48, 290, '#17151c'); texte(x, `${Math.round(v * u)} %`, 208, y + 48, '#17151c', 'right'); });
    },
  },
  /** Compte à rebours sur toute la durée du sticker. */
  rebours: {
    mesure: () => [260, 260],
    trace(x, t, s) {
      const n = Math.max(0, s.d - t), v = Math.ceil(n - 1e-3), f = 1 - (n % 1 || 1), [c1, c2] = s.c; rond(x, 0, 0, 104); ombre(x, 18, 7, '#0007'); x.fillStyle = '#14121bf0'; x.fill(); ombre(x); x.lineWidth = 15; x.strokeStyle = '#ffffff24'; rond(x, 0, 0, 92); x.stroke(); x.lineCap = 'round'; x.strokeStyle = v <= 3 ? c2 : c1; x.beginPath(); x.arc(0, 0, 92, -TAU / 4, -TAU / 4 + TAU * Math.max(0.001, 1 - f)); x.stroke();
      police(x, s.p, 128); poser(x, 0, 0, () => texte(x, v ? String(v) : s.L[0] ?? 'GO', 0, s.o.dy ?? 45, '#fff'), 0, (v ? 1 : 0.6) * entre(1.35, 1, douce(f * 4)));
    },
  },
  /** Viseur de caméra : ● REC et temps qui tourne. */
  rec: {
    mesure: (x, s) => (s.r >= 1 ? [560 * s.r, 560] : [560, 560 / s.r]),
    trace(x, t, s, [L, H]) {
      const [c1, c2] = s.c, w = L / 2 - 20, h = H / 2 - 20; x.strokeStyle = c2; x.lineWidth = 9; x.lineCap = 'butt'; ombre(x, 5, 2, '#0009'); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { chemin(x, [a * w, b * h - b * 70], [a * w, b * h], [a * w - a * 70, b * h]); x.stroke(); }
      police(x, s.p, 40); if (t % 1 < 0.6) { rond(x, -w + 44, -h + 48, 14); x.fillStyle = c1; x.fill(); } texte(x, s.L[0], -w + 68, -h + 62, c2, 'left'); const i = Math.floor(t * 30), z = (v) => String(v).padStart(2, '0'); texte(x, `00:${z(Math.floor(i / 30))}:${z(i % 30)}`, w - 30, -h + 62, c2, 'right'); x.lineWidth = 5; chemin(x, [-22, 0], [22, 0]); x.stroke(); chemin(x, [0, -22], [0, 22]); x.stroke();
      x.translate(w - 112, h - 66); boite(x, 0, 0, 74, 34, 6); x.stroke(); x.fillStyle = c2; x.fillRect(76, 9, 7, 16); for (let j = 0; j < 3; j++) x.fillRect(7 + j * 21, 7, 16, 20);
    },
  },
  /** Direct : badge et nombre de spectateurs. */
  direct: {
    mesure: () => [430, 130],
    trace(x, t, s) { const [c1] = s.c, k = 0.5 + 0.5 * Math.sin(t * 5); boite(x, -198, -44, 200, 88, 18); ombre(x, 12, 5, '#0007'); x.fillStyle = c1; x.fill(); boite(x, 14, -44, 184, 88, 18); x.fillStyle = '#17151ce0'; x.fill(); ombre(x); rond(x, -166, 0, 11 + k * 3); x.fillStyle = '#fff'; x.fill(); police(x, s.p, 44, '700'); tenir(x, s.L[0], -142, 16, 128, '#fff'); x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.ellipse(50, 0, 22, 14, 0, 0, TAU); x.stroke(); rond(x, 50, 0, 7); x.fillStyle = '#fff'; x.fill(); const v = +(s.L[1] ?? '').replace(/\D/g, ''), m = v ? nombre(v + Math.round((hasard(pose(t, 2)) - 0.5) * v * 0.012)) : s.L[1] ?? ''; police(x, s.p, 36, '700'); tenir(x, m, 84, 13, 102, '#fff'); },
  },
  /** Élimination : viseur, tête de mort, texte. */
  elim: {
    mesure(x, s) { police(x, s.p, 70); return [Math.max(300, large(x, s.L[0]) + 80), 270]; },
    trace(x, t, s, [L]) {
      const [c1, c2] = s.c, u = ressort(t / 0.45), tr = t < 0.35 ? (hasard(pose(t, 40)) - 0.5) * 12 : 0; x.translate(tr, 0);
      poser(x, 0, -44, () => { ombre(x, 16, 0, c1); x.strokeStyle = c1; x.lineWidth = 8; rond(x, 0, 0, 66); x.stroke(); for (let i = 0; i < 4; i++) { chemin(x, [Math.cos(i * TAU / 4) * 50, Math.sin(i * TAU / 4) * 50], [Math.cos(i * TAU / 4) * 84, Math.sin(i * TAU / 4) * 84]); x.stroke(); } ombre(x); }, (1 - u) * 120 + t * 14, entre(2, 1, u));
      poser(x, 0, -48, () => { x.fillStyle = '#fff'; x.beginPath(); x.arc(0, -4, 34, Math.PI * 0.88, Math.PI * 2.12); x.lineTo(20, 18); x.lineTo(20, 34); x.quadraticCurveTo(0, 42, -20, 34); x.lineTo(-20, 18); x.closePath(); ombre(x, 8, 4, '#000a'); x.fill(); ombre(x); x.fillStyle = '#17121c'; rond(x, -14, -1, 10, 11, -0.2); x.fill(); rond(x, 14, -1, 10, 11, 0.2); x.fill(); chemin(x, [0, 9], [-5, 18], [5, 18]); x.fill(); x.strokeStyle = '#17121c'; x.lineWidth = 3.5; for (const a of [-8, 0, 8]) { chemin(x, [a, 25], [a, 37]); x.stroke(); } }, 0, u);
      police(x, s.p, 70); x.textAlign = 'center'; x.lineJoin = 'round'; x.globalAlpha = borner((t - 0.12) / 0.12, 0, 1); x.strokeStyle = '#17121c'; x.lineWidth = 17; x.strokeText(s.L[0], 0, 104); x.fillStyle = degrade(x, 46, 104, '#fff', c2); x.fillText(s.L[0], 0, 104); void L;
    },
  },
  /** Bannière de victoire. */
  banniere: {
    mesure(x, s) { police(x, s.p, 120); return [large(x, s.L[0]) + 240, 330]; },
    trace(x, t, s, [L]) {
      const [c1, c2] = s.c, u = ressort(t / 0.7), w = L / 2 - 20; x.save(); x.rotate(t * 0.35); for (let i = 0; i < 14; i++) { x.rotate(TAU / 14); chemin(x, [0, 0], [-16, -150], [16, -150]); x.fillStyle = degrade(x, 0, -150, `${c1}66`, `${c1}00`); x.fill(); } x.restore();
      poser(x, 0, 34, () => { for (const a of [-1, 1]) { chemin(x, [a * (w - 70), -34], [a * w, -34], [a * (w - 26), 14], [a * w, 62], [a * (w - 70), 62]); x.closePath(); x.fillStyle = fonce(c2, 0.35); ombre(x, 10, 5, '#0007'); x.fill(); } boite(x, -w + 46, -62, 2 * w - 92, 112, 12); x.fillStyle = degrade(x, -62, 50, clair(c2, 0.15), c2); x.fill(); ombre(x); x.strokeStyle = c1; x.lineWidth = 6; boite(x, -w + 56, -52, 2 * w - 112, 92, 8); x.stroke(); }, 0, u, 1);
      poser(x, 0, -84, () => couronne(x, 1, c1), Math.sin(t * 3) * 4, entre(0, 0.62, ressort((t - 0.15) / 0.7))); police(x, s.p, 120); x.textAlign = 'center'; x.lineJoin = 'round'; poser(x, 0, 28, () => { x.strokeStyle = fonce(c2, 0.7); x.lineWidth = 18; x.strokeText(s.L[0], 0, 48); x.fillStyle = degrade(x, -40, 50, '#fffbe0', c1, fonce(c1, 0.2)); x.fillText(s.L[0], 0, 48); }, 0, u); reflet(x, ((t * 0.5) % 1) * 2 - 0.4, L, 330, 0.6);
    },
  },
  /** Dégâts qui jaillissent. */
  degats: {
    mesure: () => [380, 300],
    trace(x, t, s) { const [c1, c2] = s.c, v = t % 1.5, D = [[-70, 40, 0, 0.8], [75, 10, 0.22, 0.9], [0, 55, 0.46, 1.25]]; x.textAlign = 'center'; x.lineJoin = 'round'; police(x, s.p, 82); D.forEach(([a, b, r, k], i) => { const u = (v - r) / 0.85; if (u <= 0 || u >= 1) return; x.globalAlpha = Math.min(1, (1 - u) * 3); poser(x, a + a * 0.25 * u, b - 95 * (1 - (1 - u) ** 2), () => { const m = s.L[i % s.L.length], c = i === 2 ? c2 : c1; x.strokeStyle = '#15101b'; x.lineWidth = 17; x.strokeText(m, 0, 28); x.fillStyle = degrade(x, -30, 28, '#fff', c); x.fillText(m, 0, 28); }, (hasard(i) - 0.5) * 18, k * (u < 0.15 ? entre(1.9, 1, u / 0.15) : 1)); }); },
  },
  /** Marque d'impact au centre du viseur. */
  touche: {
    mesure: () => [220, 220],
    trace(x, t, s) { const u = (t % 0.7) / 0.7, r = entre(20, 34, 1 - (1 - Math.min(1, u * 3)) ** 3); x.globalAlpha = 1 - douce((u - 0.45) / 0.5); x.strokeStyle = s.c[0]; x.lineWidth = 11; x.lineCap = 'round'; ombre(x, 8, 0, '#000b'); for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { chemin(x, [a * r, b * r], [a * (r + 44), b * (r + 44)]); x.stroke(); } },
  },
  /** Barres de bouclier et de vie qui fondent. */
  vie: {
    mesure: () => [560, 170],
    trace(x, t, s) {
      const [c1, c2] = s.c, v = t % 3, b = 1 - douce((v - 0.5) / 0.25) * 0.55 - douce((v - 1) / 0.2) * 0.45, h = 1 - douce((v - 1.5) / 0.25) * 0.5 - douce((v - 2) / 0.2) * 0.42, tr = [0.5, 1, 1.5, 2].some((q) => v > q && v < q + 0.2) ? (hasard(pose(t, 40)) - 0.5) * 14 : 0; x.translate(tr, tr / 2); [[c1, b, '⛨'], [c2, h, '✚']].forEach(([c, u, m], i) => { const y = -62 + i * 68; poser(x, -238, y + 27, () => { x.strokeStyle = '#17121c'; x.lineWidth = 6; x.fillStyle = c; if (i) { x.beginPath(); x.rect(-8, -22, 16, 44); x.rect(-22, -8, 44, 16); } else { x.beginPath(); x.moveTo(0, -24); x.lineTo(21, -15); x.quadraticCurveTo(21, 14, 0, 26); x.quadraticCurveTo(-21, 14, -21, -15); x.closePath(); } x.stroke(); x.fill(); }); void m;
        boite(x, -204, y, 330, 54, 9); ombre(x, 8, 4, '#0008'); x.fillStyle = '#17121cd9'; x.fill(); ombre(x); if (u > 0.005) { x.save(); boite(x, -198, y + 6, 318, 42, 5); x.clip(); x.fillStyle = degrade(x, y, y + 54, clair(c, 0.35), c); x.fillRect(-198, y + 6, 318 * u, 42); x.fillStyle = '#ffffff40'; x.fillRect(-198, y + 6, 318 * u, 14); x.restore(); } police(x, s.p, 52); x.strokeStyle = '#17121c'; x.lineWidth = 11; x.textAlign = 'left'; x.lineJoin = 'round'; const n = String(Math.round(u * 100)); x.strokeText(n, 144, y + 45); texte(x, n, 144, y + 45, '#fff', 'left'); });
    },
  },
  /** Objet rare : nom, puis rareté. */
  butin: {
    mesure: () => [420, 460],
    trace(x, t, s) {
      const [c1, c2] = s.c, u = ressort(t / 0.7), r = 200; x.save(); x.rotate(t * 0.4); for (let i = 0; i < 12; i++) { x.rotate(TAU / 12); chemin(x, [0, 0], [-22, -r], [22, -r]); x.fillStyle = degrade(x, 0, -r, `${c1}88`, `${c1}00`); x.fill(); } x.restore();
      tourner(x, Math.sin(t * 1.6) * 3, () => { boite(x, -128, -178, 256, 336, 24); ombre(x, 22, 9, '#0009'); x.fillStyle = degrade(x, -178, 158, clair(c1, 0.25), c1, c2); x.fill(); ombre(x); x.strokeStyle = '#fff'; x.lineWidth = 8; x.stroke(); x.save(); boite(x, -128, -178, 256, 336, 24); x.clip(); x.fillStyle = '#ffffff22'; chemin(x, [-128, -40], [128, -150], [128, -210], [-128, -210]); x.fill(); x.fillStyle = '#17121ccc'; x.fillRect(-128, 58, 256, 100); x.restore(); x.font = `118px ${SECOURS}`; texte(x, s.o.ic ?? '🎁', 0, 10 + Math.sin(t * 3) * 6, '#fff'); police(x, s.p, 47); tenir(x, s.L[0], 0, 108, 228, '#fff', 'center'); police(x, s.p, 30); tenir(x, s.L[1] ?? '', 0, 143, 228, clair(c1, 0.35), 'center'); }, 0.92 * u); reflet(x, ((t * 0.6) % 1) * 2 - 0.4, 300, 420, 0.55);
    },
  },
  /** Chargement qui bloque à 99 %. */
  chargement: {
    mesure: () => [520, 150],
    trace(x, t, s) { const [c1] = s.c, v = t % 5, u = v < 1.4 ? douce(v / 1.4) * 0.72 : v < 2.2 ? 0.72 + ((v - 1.4) / 0.8) * 0.27 : 0.99; boite(x, -240, -58, 480, 116, 20); ombre(x, 14, 6, '#0007'); x.fillStyle = '#17151cf2'; x.fill(); ombre(x); police(x, s.p, 36); tenir(x, `${s.L[0]}${'.'.repeat(pose(t, 3) % 4)}`, -214, -12, 330, '#fff'); texte(x, `${Math.round(u * 100)} %`, 214, -12, c1, 'right'); const n = 20; for (let i = 0; i < n; i++) { x.fillStyle = i / n < u ? c1 : '#ffffff1f'; x.fillRect(-214 + i * 21.5, 10, 17, 26); } },
  },
  /** Fenêtre d'erreur rétro : titre, message, bouton. */
  fenetre: {
    mesure: () => [600, 330],
    trace(x, t, s) {
      const [c1, c2] = s.c, n = Math.min(3, 1 + pose(Math.max(0, t - 0.5), 5)); for (let i = 0; i < n; i++) { poser(x, -34 + i * 24, -28 + i * 20, () => {
        const relief = (a, b, w, h, bas) => { x.fillStyle = '#c9c6cf'; x.fillRect(a, b, w, h); x.fillStyle = bas ? '#5c5964' : '#fff'; x.fillRect(a, b, w, 4); x.fillRect(a, b, 4, h); x.fillStyle = bas ? '#fff' : '#5c5964'; x.fillRect(a, b + h - 4, w, 4); x.fillRect(a + w - 4, b, 4, h); };
        ombre(x, 10, 6, '#0006'); x.fillStyle = '#c9c6cf'; x.fillRect(-250, -120, 500, 240); ombre(x); relief(-250, -120, 500, 240); const g = x.createLinearGradient(-242, 0, 242, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fillRect(-242, -112, 484, 44); police(x, s.p, 30); tenir(x, s.L[0], -230, -80, 400, '#fff'); relief(198, -106, 36, 32); x.strokeStyle = '#17151c'; x.lineWidth = 4; chemin(x, [207, -98], [225, -82]); x.stroke(); chemin(x, [225, -98], [207, -82]); x.stroke();
        rond(x, -190, -8, 34); x.fillStyle = '#e5383b'; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 9; x.lineCap = 'round'; chemin(x, [-203, -21], [-177, 5]); x.stroke(); chemin(x, [-177, -21], [-203, 5]); x.stroke(); x.lineCap = 'butt'; police(x, s.p, 35); tenir(x, s.L[1] ?? '', -138, 5, 370, '#17151c'); const p = i === n - 1 && t % 2 > 1.6; relief(-64, 52, 128, 50, p); police(x, s.p, 30); tenir(x, s.L[2] ?? 'OK', p ? 2 : 0, p ? 89 : 87, 110, '#17151c', 'center'); }); }
    },
  },
  /** Panneau de danger. */
  danger: {
    mesure: () => [380, 370],
    trace(x, t, s) { const [c1, c2] = s.c, [a] = secouer({ o: { anim: 'papier' } }, t); tourner(x, a, () => { x.lineJoin = 'round'; chemin(x, [0, -128], [126, 84], [-126, 84]); x.closePath(); ombre(x, 12, 6, '#0008'); x.strokeStyle = '#fff'; x.lineWidth = 48; x.stroke(); ombre(x); x.strokeStyle = c2; x.lineWidth = 30; x.stroke(); x.fillStyle = c1; x.fill(); x.strokeStyle = c1; x.lineWidth = 8; x.stroke(); x.fillStyle = c2; police(x, s.p, 175); texte(x, '!', 0, 66, c2); boite(x, -168, 92, 336, 72, 12); x.fillStyle = c2; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 8; x.stroke(); police(x, s.p, 48); tenir(x, s.L[0], 0, 146, 300, c1, 'center'); }, 1 + 0.03 * Math.sin(t * 9)); },
  },
  /** Bande de chantier qui défile. */
  chantier: {
    mesure: () => [900, 150],
    trace(x, t, s) { const [c1, c2] = s.c; tourner(x, -3, () => { x.beginPath(); x.rect(-440, -46, 880, 92); ombre(x, 12, 6, '#0007'); x.fillStyle = c1; x.fill(); ombre(x); x.save(); x.clip(); for (const y of [-46, 30]) for (let i = -2; i < 30; i++) { const a = -440 + i * 36 + ((t * 36) % 36); chemin(x, [a, y + 16], [a + 18, y + 16], [a + 30, y], [a + 12, y]); x.fillStyle = c2; x.fill(); } police(x, s.p, 48); const m = `${s.L[0]}   ⚠   `.replace('⚠', '•'), w = large(x, m); for (let a = -440 - ((t * 90) % w); a < 440; a += w) texte(x, m, a, 17, c2, 'left'); x.restore(); }); },
  },
  /** Note sur 5 étoiles. */
  etoiles: {
    mesure: () => [560, 190],
    trace(x, t, s) { const [c1] = s.c, n = borner(parseFloat((s.L[0] ?? '5').replace(',', '.')) || 0, 0, 5); for (let i = 0; i < 5; i++) { const u = ressort((t - 0.15 - i * 0.14) / 0.5); poser(x, -208 + i * 104, -26, () => { etoile(x, 5, 50, 23, -TAU / 4); ombre(x, 8, 4, '#0008'); x.strokeStyle = '#17121c'; x.lineWidth = 13; x.lineJoin = 'round'; x.stroke(); ombre(x); x.fillStyle = '#4a4552'; x.fill(); if (i < n && u > 0) { x.save(); x.clip(); x.beginPath(); x.rect(-50, -50, 100 * Math.min(1, n - i), 100); x.clip(); x.fillStyle = degrade(x, -45, 45, clair(c1, 0.45), c1); x.fillRect(-50, -50, 100, 100); x.restore(); } }, 0, i < n ? 0.75 + 0.25 * Math.max(0, u) : 0.9); } if (s.L[1]) { police(x, s.p, 46); x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = '#17121c'; x.lineWidth = 12; x.strokeText(s.L[1], 0, 76); texte(x, s.L[1], 0, 76, '#fff'); } },
  },
  /** Barre « attends la fin » : se remplit sur toute la durée du sticker. */
  progression: {
    mesure: () => [820, 120],
    trace(x, t, s) { const [c1, c2] = s.c, u = borner(t / s.d, 0, 1), w = 760; boite(x, -w / 2, 6, w, 24, 12); ombre(x, 8, 3, '#0008'); x.fillStyle = '#17151ccc'; x.fill(); ombre(x); const g = x.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); boite(x, -w / 2, 6, Math.max(24, w * u), 24, 12); x.fillStyle = g; x.fill(); x.font = `44px ${SECOURS}`; texte(x, s.o.ic ?? '🔥', borner(-w / 2 + w * u, -w / 2 + 16, w / 2 - 12), 33, '#fff'); police(x, s.p, 38, '700'); x.strokeStyle = '#17151c'; x.lineWidth = 10; x.lineJoin = 'round'; x.textAlign = 'left'; x.strokeText(s.L[0], -w / 2 + 4, -12); texte(x, s.L[0], -w / 2 + 4, -12, '#fff', 'left'); },
  },
  /** Pastille et flèche vers le bas. */
  bio: {
    mesure(x, s) { police(x, s.p, 60, '700'); return [large(x, s.L[0]) + 130, 250]; },
    trace(x, t, s, [L]) { const [c1, c2] = s.c, b = Math.abs(Math.sin(t * 4.5)); boite(x, -L / 2 + 20, -100, L - 40, 104, 52); ombre(x, 14, 7, '#0007'); const g = x.createLinearGradient(-L / 2, 0, L / 2, 0); g.addColorStop(0, c1); g.addColorStop(1, c2); x.fillStyle = g; x.fill(); ombre(x); police(x, s.p, 60, '700'); texte(x, s.L[0], 0, -27, '#fff'); for (let i = 0; i < 2; i++) { x.globalAlpha = i ? 1 : 0.5; chemin(x, [-34, 28 + i * 32 + b * 12], [0, 56 + i * 32 + b * 12], [34, 28 + i * 32 + b * 12]); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#17151c'; x.lineWidth = 24; if (i) x.stroke(); x.strokeStyle = '#fff'; x.lineWidth = 13; x.stroke(); } },
  },
  /** Étiquette de prix ou de promo. */
  prix: {
    mesure: () => [330, 330],
    trace(x, t, s) { const [c1, c2] = s.c; tourner(x, t * 12, () => { etoile(x, 18, 146, 126); ombre(x, 14, 6, '#0007'); x.fillStyle = c1; x.fill(); ombre(x); x.strokeStyle = c2; x.lineWidth = 5; x.setLineDash([13, 9]); rond(x, 0, 0, 110); x.stroke(); }); x.setLineDash([]); tourner(x, -10, () => { police(x, s.p, 96); tenir(x, s.L[0], 0, s.L[1] ? 18 : 34, 196, c2, 'center'); if (s.L[1]) { police(x, s.p, 38); tenir(x, s.L[1], 0, 62, 170, c2, 'center'); } }, 1 + 0.05 * Math.sin(t * 6)); },
  },
  /** Bulle « en train d'écrire ». */
  ecrit: {
    mesure: () => [300, 210],
    trace(x, t, s) { const [c1, c2] = s.c; boite(x, -124, -76, 248, 122, 61); ombre(x, 14, 6, '#0006'); x.fillStyle = c1; x.fill(); rond(x, -92, 48, 18); x.fill(); rond(x, -122, 76, 9); x.fill(); ombre(x); for (let i = 0; i < 3; i++) { const u = Math.max(0, Math.sin(t * 6 - i * 0.9)); rond(x, -54 + i * 54, -15 - u * 16, 17); x.fillStyle = melange(c2, '#ffffff', 0.35 * (1 - u)); x.fill(); } },
  },
  /** Bulle de message : ce que tu veux dedans. */
  message: {
    mesure(x, s) { police(x, s.p, 50, '500'); const l = lignesDe(x, s, 62, 1); return [Math.max(180, l.w + 110), l.h + 160]; },
    trace(x, t, s, [L, H]) { const [c1, c2] = s.c, u = ressort(t / 0.5), droite = s.o.droite; police(x, s.p, 50, '500'); const l = lignesDe(x, s, 62, 1), w = L - 40, h = H - 50; poser(x, (droite ? 1 : -1) * w / 2, h / 2 - 10, () => { x.translate((droite ? -1 : 1) * w / 2, -h / 2 + 10); boite(x, -w / 2, -h / 2, w, h, 46); ombre(x, 14, 6, '#0005'); x.fillStyle = c1; x.fill(); ombre(x); const a = droite ? 1 : -1; x.beginPath(); x.moveTo(a * (w / 2 - 40), h / 2 - 3); x.quadraticCurveTo(a * (w / 2 - 4), h / 2 + 4, a * (w / 2 + 12), h / 2 + 12); x.quadraticCurveTo(a * (w / 2 + 2), h / 2 - 12, a * w / 2, h / 2 - 48); x.fill(); s.L.forEach((m, i) => texte(x, m, 0, l.y(i) - 3, c2)); }, 0, Math.max(0.01, u)); },
  },

  // --- Accessoires à poser sur un visage ou un perso
  lunettes: {
    mesure: () => [420, 150],
    trace(x, t, s) { const p = 12, G = ['################################', '################################', '..############....############..', '..#oo#o#######....#oo#o#######..', '..##oo#o######....##oo#o######..', '...##oo#o####......##oo#o####...', '....########........########....']; const y = entre(-1, 0, 1 - (1 - borner(t / 0.7, 0, 1)) ** 2); x.globalAlpha = borner(t / 0.1, 0, 1); x.translate(-16 * p, -3.5 * p + y * 60); for (const [c, k] of [[s.c[0], '#o'], [s.c[1], 'o']]) { x.beginPath(); G.forEach((l, j) => [...l].forEach((m, i) => { if (k.includes(m)) x.rect(i * p, j * p, p + 0.4, p + 0.4); })); if (k !== 'o') ombre(x, 6, 5, '#0006'); x.fillStyle = c; x.fill(); ombre(x); } },
  },
  couronne: { mesure: () => [320, 250], trace(x, t, s) { poser(x, 0, 6, () => couronne(x, 1, s.c[0], s.c[1]), Math.sin(t * 2.6) * 4); reflet(x, ((t * 0.5) % 1) * 2 - 0.3, 300, 250, 0.8); for (let i = 0; i < 4; i++) eclat(x, [-104, 96, -30, 60][i], [-64, -76, 40, 24][i], 20 * Math.max(0, Math.sin(t * 4 + i * 1.7)), '#fff'); } },
  moustache: { mesure: () => [380, 150], trace(x, t, s) { tourner(x, Math.sin(t * 5) * 3, () => { x.beginPath(); x.moveTo(0, -22); x.bezierCurveTo(30, -58, 82, -44, 104, -6); x.bezierCurveTo(118, 18, 150, 16, 166, -16); x.bezierCurveTo(172, 34, 128, 56, 84, 48); x.bezierCurveTo(46, 42, 18, 34, 0, 8); x.bezierCurveTo(-18, 34, -46, 42, -84, 48); x.bezierCurveTo(-128, 56, -172, 34, -166, -16); x.bezierCurveTo(-150, 16, -118, 18, -104, -6); x.bezierCurveTo(-82, -44, -30, -58, 0, -22); x.closePath(); ombre(x, 10, 5, '#0007'); x.fillStyle = degrade(x, -50, 50, clair(s.c[0], 0.22), s.c[0]); x.fill(); ombre(x); x.strokeStyle = '#ffffff30'; x.lineWidth = 4; x.beginPath(); x.moveTo(22, -26); x.quadraticCurveTo(66, -30, 92, 8); x.moveTo(-22, -26); x.quadraticCurveTo(-66, -30, -92, 8); x.stroke(); }); } },
  nez: { mesure: () => [200, 200], trace(x, t, s) { const u = (t * 1.2) % 1, k = 0.12 * Math.exp(-u * 5) * Math.sin(u * 20); tourner(x, 0, () => { const g = x.createRadialGradient(-26, -30, 6, 0, 0, 84); g.addColorStop(0, '#fff'); g.addColorStop(0.18, clair(s.c[0], 0.45)); g.addColorStop(0.6, s.c[0]); g.addColorStop(1, fonce(s.c[0], 0.4)); rond(x, 0, 0, 78); ombre(x, 14, 8, '#0008'); x.fillStyle = g; x.fill(); }, 1 + k, 1 - k); } },
  yeux: { mesure: () => [380, 210], trace(x, t, s) { const q = [[0, 0], [18, 6], [18, -10], [-18, 8], [-14, -12], [4, 16]], n = pose(t, 2.2), f = douce(((t * 2.2) % 1) * 4), [a, b] = q[n % 6], [c, d] = q[(n + 5) % 6], X = entre(c, a, f), Y = entre(d, b, f), cil = (t % 2.7) > 2.55 ? 0.12 : 1; for (const i of [-1, 1]) poser(x, i * 84, 0, () => { rond(x, 0, 0, 78, 86 * cil); ombre(x, 12, 6, '#0007'); x.fillStyle = s.c[0]; x.fill(); ombre(x); x.strokeStyle = '#17121c'; x.lineWidth = 9; x.stroke(); if (cil === 1) { rond(x, X * 1.5, Y * 1.7, 37, 40); x.fillStyle = s.c[1]; x.fill(); rond(x, X * 1.5 - 13, Y * 1.7 - 15, 11); x.fillStyle = '#fff'; x.fill(); } }); } },
  veine: { mesure: () => [230, 230], trace(x, t, s) { const k = 1 + 0.1 * Math.max(0, Math.sin(t * 11)); tourner(x, 8, () => { x.lineCap = 'round'; for (const [l, c] of [[42, '#fff'], [22, s.c[0]]]) { x.strokeStyle = c; x.lineWidth = l; for (let i = 0; i < 4; i++) { x.save(); x.rotate((i * TAU) / 4); x.beginPath(); x.moveTo(18, -76); x.quadraticCurveTo(20, -20, 76, -18); x.stroke(); x.restore(); } } }, k); } },
  goutte: { mesure: () => [170, 250], trace(x, t, s) { const u = (t % 1.8) / 1.8, y = u < 0.35 ? 0 : (u - 0.35) * 40; poser(x, 0, y, () => { x.beginPath(); x.moveTo(0, -102); x.bezierCurveTo(14, -50, 56, -12, 56, 34); x.bezierCurveTo(56, 102, -56, 102, -56, 34); x.bezierCurveTo(-56, -12, -14, -50, 0, -102); x.closePath(); ombre(x, 10, 5, '#0006'); x.strokeStyle = '#fff'; x.lineWidth = 16; x.lineJoin = 'round'; x.stroke(); ombre(x); x.fillStyle = degrade(x, -100, 90, clair(s.c[0], 0.6), s.c[0]); x.fill(); x.strokeStyle = '#ffffffcc'; x.lineWidth = 10; x.lineCap = 'round'; x.beginPath(); x.arc(0, 34, 34, TAU * 0.3, TAU * 0.44); x.stroke(); }, 0, 1, 1 + 0.05 * Math.sin(t * 9)); } },
  larmes: { mesure: () => [380, 420], trace(x, t, s) { for (const i of [-1, 1]) poser(x, i * 98, -170, () => { x.beginPath(); x.moveTo(-26, 0); x.bezierCurveTo(-40, 120, -56, 200, -48, 330); for (let k = 0; k <= 6; k++) x.lineTo(-48 + k * 16, 330 + (k % 2 ? 14 : 0) + Math.sin(t * 14 + k) * 8); x.bezierCurveTo(56, 200, 40, 120, 26, 0); x.quadraticCurveTo(0, -16, -26, 0); x.closePath(); x.fillStyle = degrade(x, 0, 330, `${clair(s.c[0], 0.5)}f0`, `${s.c[0]}d0`, `${s.c[0]}66`); x.fill(); x.save(); x.clip(); x.strokeStyle = '#ffffffb0'; x.lineCap = 'round'; for (let k = 0; k < 6; k++) { const y = ((hasard(k + i) + t * 1.6) % 1) * 380 - 40; x.lineWidth = 5 + hasard(k) * 6; chemin(x, [-28 + k * 11, y], [-29 + k * 11.5, y + 46]); x.stroke(); } x.restore(); }); } },
  joues: { mesure: () => [420, 130], trace(x, t, s) { for (const i of [-1, 1]) poser(x, i * 138, 0, () => { const g = x.createRadialGradient(0, 0, 4, 0, 0, 62); g.addColorStop(0, `${s.c[0]}dd`); g.addColorStop(1, `${s.c[0]}00`); x.fillStyle = g; rond(x, 0, 0, 62, 44); x.fill(); x.strokeStyle = s.c[1]; x.lineWidth = 6; x.lineCap = 'round'; for (const a of [-24, 0, 24]) { chemin(x, [a + 7, -15], [a - 7, 15]); x.stroke(); } }, 0, 1 + 0.05 * Math.sin(t * 5)); } },
  aureole: { mesure: () => [330, 160], trace(x, t, s) { poser(x, 0, Math.sin(t * 3) * 7, () => { x.lineWidth = 24; ombre(x, 34, 0, s.c[0]); x.strokeStyle = s.c[0]; rond(x, 0, 0, 122, 36); x.stroke(); x.stroke(); ombre(x); x.strokeStyle = '#fffbe6'; x.lineWidth = 9; x.stroke(); }); } },
  cornes: { mesure: () => [380, 210], trace(x, t, s) { for (const i of [-1, 1]) poser(x, i * 108, 26, () => { x.beginPath(); x.moveTo(-42, 52); x.bezierCurveTo(-34, -10, 6, -34, 34, -106); x.bezierCurveTo(62, -40, 48, 24, 34, 58); x.quadraticCurveTo(0, 74, -42, 52); x.closePath(); ombre(x, 12, 5, '#0008'); x.fillStyle = degrade(x, -100, 60, clair(s.c[0], 0.35), s.c[0], fonce(s.c[0], 0.5)); x.fill(); ombre(x); x.strokeStyle = '#ffffff55'; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(-16, 30); x.quadraticCurveTo(12, -14, 32, -62); x.stroke(); }, Math.sin(t * 3 + i) * 3, i, 1); } },
  lasers: {
    mesure: () => [720, 300],
    trace(x, t, s) { const k = 1 + 0.22 * Math.sin(t * 40) + 0.12 * Math.sin(t * 67); for (const i of [-1, 1]) poser(x, i * 70 - 200, -40, () => { x.lineCap = 'round'; x.globalCompositeOperation = 'lighter'; for (const [l, c] of [[46 * k, `${s.c[0]}44`], [26 * k, `${s.c[0]}aa`], [10 * k, '#ffffff']]) { x.strokeStyle = c; x.lineWidth = l; ombre(x, 18, 0, s.c[0]); chemin(x, [0, 0], [440, 128]); x.stroke(); } const g = x.createRadialGradient(0, 0, 2, 0, 0, 66 * k); g.addColorStop(0, '#fff'); g.addColorStop(0.3, s.c[0]); g.addColorStop(1, `${s.c[0]}00`); x.fillStyle = g; ombre(x); rond(x, 0, 0, 66 * k); x.fill(); eclat(x, 0, 0, 92 * k, '#fff'); }); },
  },
  interro: { mesure: () => [380, 330], trace(x, t, s) { [[-104, 34, 0.75, 0], [0, -10, 1.25, 1], [108, 40, 0.8, 2]].forEach(([a, b, k, i]) => { const u = ressort((t - i * 0.18) / 0.5); if (u <= 0) return; poser(x, a, b - Math.abs(Math.sin(t * 4 + i)) * 14, () => { police(x, s.p, 170); x.textAlign = 'center'; x.lineJoin = 'round'; ombre(x, 10, 6, '#0007'); x.strokeStyle = '#fff'; x.lineWidth = 34; x.strokeText(s.L[0], 0, 58); ombre(x); x.strokeStyle = '#17121c'; x.lineWidth = 13; x.strokeText(s.L[0], 0, 58); x.fillStyle = degrade(x, -60, 60, clair(s.c[i % 2], 0.35), s.c[i % 2]); x.fillText(s.L[0], 0, 58); }, [-16, 4, 17][i] + Math.sin(t * 3 + i) * 5, k * u); }); } },
  dodo: { mesure: () => [330, 330], trace(x, t, s) { for (let i = 0; i < 4; i++) { const v = (t * 0.42 + i / 4) % 1; x.globalAlpha = Math.sin(Math.min(1, v * 1.05) * Math.PI) ** 0.6; poser(x, entre(-100, 100, v) + Math.sin(v * 7) * 14, entre(120, -110, v), () => { police(x, s.p, 110); x.textAlign = 'center'; x.lineJoin = 'round'; x.strokeStyle = '#17121c'; x.lineWidth = 20; x.strokeText(s.L[0], 0, 38); x.fillStyle = degrade(x, -40, 38, '#fff', s.c[0]); x.fillText(s.L[0], 0, 38); }, -12 + Math.sin(v * 9) * 12, 0.35 + v * 0.75); } } },
  billets: { mesure: () => [900, 560], trace(x, t, s) { for (let i = 0; i < 24; i++) { const v = (hasard(i) + t * (0.32 + hasard(i + 5) * 0.25)) % 1, k = 0.65 + hasard(i + 11) * 0.65; poser(x, (hasard(i + 3) - 0.5) * 860 + Math.sin(t * 2 + i) * 22, entre(-330, 330, v), () => { x.fillStyle = degrade(x, -26, 26, clair(s.c[0], 0.25), s.c[0]); boite(x, -56, -27, 112, 54, 6); ombre(x, 6, 4, '#0006'); x.fill(); ombre(x); x.strokeStyle = fonce(s.c[0], 0.4); x.lineWidth = 3.5; boite(x, -49, -20, 98, 40, 4); x.stroke(); rond(x, 0, 0, 15); x.fillStyle = fonce(s.c[0], 0.4); x.fill(); police(x, 'Poppins', 24, '700'); texte(x, s.L[0] || '€', 0, 8.5, clair(s.c[0], 0.6)); }, hasard(i + 8) * 360 + t * 90 * (hasard(i) - 0.5), k, k * Math.cos(t * 3 + i * 2)); } } },
  confettis: { mesure: () => [900, 700], trace(x, t, s) { const v = t % 2.6, C = [...s.c, '#ffd23f', '#3bceac', '#ffffff']; for (let i = 0; i < 90; i++) { const g = i % 2 ? 1 : -1, a = -TAU / 4 + g * (0.12 + hasard(i) * 0.62), f = 620 + hasard(i + 40) * 620, u = Math.max(0, v - hasard(i + 60) * 0.12), fr = 1 - Math.exp(-u * 1.9), X = -g * 420 + Math.cos(a) * g * g * f * fr * 0.62 + Math.cos(a) * 0, Y = 300 + Math.sin(a) * f * fr * 0.62 + 170 * u * u; x.globalAlpha = 1 - douce((v - 1.9) / 0.6); poser(x, X + Math.sin(t * 5 + i) * 9, Y, () => { x.fillStyle = C[i % C.length]; if (i % 3) x.fillRect(-10, -6, 20, 12); else { rond(x, 0, 0, 8); x.fill(); } }, hasard(i) * 360 + t * 300 * (hasard(i + 2) - 0.5), 1, Math.cos(t * 8 + i)); } } },
  etincelles: { mesure: () => [420, 380], trace(x, t, s) { for (let i = 0; i < 11; i++) { const u = Math.max(0, Math.sin(t * 3.2 + hasard(i) * 9)); ombre(x, 16, 0, s.c[0]); eclat(x, (hasard(i + 20) - 0.5) * 340, (hasard(i + 50) - 0.5) * 300, (18 + hasard(i + 5) * 46) * u, i % 3 ? s.c[0] : '#fff'); } } },
  coeurs: { mesure: () => [420, 620], trace(x, t, s) { for (let i = 0; i < 16; i++) { const v = (hasard(i) + t * 0.38) % 1, r = 18 + hasard(i + 4) * 26; x.globalAlpha = Math.min(1, (1 - v) * 2.2) * Math.min(1, v * 8); poser(x, (hasard(i + 9) - 0.5) * 270 + Math.sin(v * 8 + i) * 26, entre(270, -270, v), () => { coeur(x, r); ombre(x, 6, 4, '#0005'); x.fillStyle = degrade(x, -r, r, clair(s.c[i % 2], 0.35), s.c[i % 2]); x.fill(); ombre(x); rond(x, -r * 0.45, -r * 0.5, r * 0.2, r * 0.13, -0.6); x.fillStyle = '#ffffffb8'; x.fill(); }, Math.sin(v * 9 + i) * 14, 0.6 + v * 0.5); } } },
  lignes: { mesure: () => [1000, 1000], trace(x, t, s) { const n = pose(t, 12), N = 64; x.fillStyle = s.c[0]; for (let i = 0; i < N; i++) { const a = (i / N) * TAU + hasard(i + n * 7) * 0.08, r = 270 + hasard(i * 3 + n * 13) * 150, e = 0.008 + hasard(i + n * 5) * 0.026; chemin(x, [Math.cos(a) * r, Math.sin(a) * r], [Math.cos(a - e) * 760, Math.sin(a - e) * 760], [Math.cos(a + e) * 760, Math.sin(a + e) * 760]); x.fill(); } } },
  viseur: { mesure: () => [330, 330], trace(x, t, s) { const k = 1 + 0.05 * Math.sin(t * 5); x.strokeStyle = s.c[0]; x.lineCap = 'butt'; ombre(x, 12, 0, `${s.c[0]}cc`); tourner(x, t * 40, () => { x.lineWidth = 11; for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(0, 0, 124, i * TAU / 4 + 0.2, (i + 1) * TAU / 4 - 0.2); x.stroke(); } }, k); tourner(x, -t * 25, () => { x.lineWidth = 5; x.setLineDash([16, 12]); rond(x, 0, 0, 92); x.stroke(); x.setLineDash([]); }); x.lineWidth = 8; for (let i = 0; i < 4; i++) { const a = i * TAU / 4; chemin(x, [Math.cos(a) * 34, Math.sin(a) * 34], [Math.cos(a) * 150, Math.sin(a) * 150]); x.stroke(); } rond(x, 0, 0, 8); x.fillStyle = s.c[0]; x.fill(); } },
  regarde: { mesure: () => [330, 330], trace(x, t, s) { const b = Math.abs(Math.sin(t * 5)) * 22; poser(x, -8 + b * 0.7, -8 + b * 0.7, () => { x.beginPath(); x.moveTo(-36, -128); x.lineTo(36, -128); x.lineTo(36, 0); x.lineTo(92, 0); x.lineTo(0, 118); x.lineTo(-92, 0); x.lineTo(-36, 0); x.closePath(); x.lineJoin = 'round'; ombre(x, 12, 7, '#0008'); x.strokeStyle = '#fff'; x.lineWidth = 36; x.stroke(); ombre(x); x.strokeStyle = '#17121c'; x.lineWidth = 14; x.stroke(); x.fillStyle = degrade(x, -128, 118, clair(s.c[0], 0.4), s.c[0]); x.fill(); x.fillStyle = '#ffffff55'; x.fillRect(-26, -120, 16, 118); }, -45, 0.86); } },
  entoure: { mesure: () => [460, 380], trace(x, t, s) { const u = borner(t / 0.5, 0, 1), n = pose(t, 6) % 3; x.lineCap = 'round'; ombre(x, 5, 3, '#0008'); x.strokeStyle = s.c[0]; x.lineWidth = 16; x.beginPath(); for (let i = 0; i <= 90 * u; i++) { const a = -2.2 + (i / 90) * TAU * 1.12, r = 1 + Math.sin(i * 0.21 + n) * 0.018 + (i / 90) * 0.05; x.lineTo(Math.cos(a) * 190 * r, Math.sin(a) * 148 * r); } x.stroke(); } },
  loupe: { mesure: () => [330, 350], trace(x, t, s) { poser(x, Math.sin(t * 2.2) * 16, Math.cos(t * 2.9) * 12, () => { x.lineCap = 'round'; ombre(x, 14, 8, '#0008'); x.strokeStyle = '#2b2530'; x.lineWidth = 36; chemin(x, [62, 62], [122, 128]); x.stroke(); ombre(x); x.strokeStyle = s.c[1]; x.lineWidth = 20; chemin(x, [76, 78], [120, 126]); x.stroke(); rond(x, -16, -20, 92); x.fillStyle = `${s.c[0]}30`; x.fill(); x.strokeStyle = '#2b2530'; x.lineWidth = 27; x.stroke(); x.strokeStyle = '#d9d5e0'; x.lineWidth = 11; x.stroke(); x.strokeStyle = '#ffffffcc'; x.lineWidth = 11; x.beginPath(); x.arc(-16, -20, 66, Math.PI * 1.05, Math.PI * 1.4); x.stroke(); }, Math.sin(t * 2) * 6); } },
  feu: {
    mesure: () => [1000, 330],
    trace(x, t, s) {
      const nappe = (n, h, c, v, d) => { x.beginPath(); x.moveTo(-520, 175); for (let i = 0; i < n; i++) { const l = 1000 / n, a = -500 + i * l, k = h * (0.5 + 0.28 * hasard(i + d) + 0.22 * Math.sin(t * v + i * 2.1 + d)), m = a + l / 2 + Math.sin(t * v * 0.7 + i * 1.7 + d) * l * 0.32, b = 165 - h * 0.13; x.bezierCurveTo(a - l * 0.16, b - k * 0.5, m - l * 0.1, b - k * 0.55, m, b - k); x.bezierCurveTo(m + l * 0.02, b - k * 0.6, a + l * 1.2, b - k * 0.42, a + l, b); } x.lineTo(520, 175); x.closePath(); x.fillStyle = degrade(x, 165 - h, 165, ...c); x.fill(); };
      ombre(x, 30, 0, s.c[0]); nappe(8, 330, [`${s.c[0]}55`, s.c[0], s.c[0]], 6, 1); ombre(x); nappe(10, 235, [s.c[1], s.c[1], clair(s.c[1], 0.2)], 7.5, 4); nappe(13, 130, ['#fff9d6', '#ffef9e'], 9, 8);
    },
  },
};
/** Couronne dorée, centrée, de 260 × 190. */
function couronne(x, k, c, joyau = '#e5383b') {
  x.save(); x.scale(k, k); x.lineJoin = 'round'; x.beginPath(); x.moveTo(-112, 78); x.lineTo(-130, -44); x.lineTo(-64, 12); x.lineTo(0, -88); x.lineTo(64, 12); x.lineTo(130, -44); x.lineTo(112, 78); x.quadraticCurveTo(0, 96, -112, 78); x.closePath(); ombre(x, 12, 6, '#0008'); x.strokeStyle = fonce(c, 0.65); x.lineWidth = 15; x.stroke(); ombre(x); x.fillStyle = degrade(x, -88, 90, clair(c, 0.55), c, fonce(c, 0.18)); x.fill();
  x.save(); x.clip(); x.fillStyle = fonce(c, 0.22); x.fillRect(-140, 42, 280, 60); x.fillStyle = clair(c, 0.5); x.fillRect(-140, 40, 280, 6); x.restore(); for (const [a, b, r] of [[-130, -48, 15], [0, -92, 18], [130, -48, 15]]) { rond(x, a, b, r); x.fillStyle = joyau; x.strokeStyle = fonce(c, 0.65); x.lineWidth = 7; x.stroke(); x.fill(); rond(x, a - r * 0.3, b - r * 0.35, r * 0.28); x.fillStyle = '#ffffffcc'; x.fill(); } for (const [a, q] of [[-66, '#3bceac'], [0, joyau], [66, '#4d96ff']]) { x.beginPath(); x.moveTo(a, 50); x.lineTo(a + 15, 64); x.lineTo(a, 78); x.lineTo(a - 15, 64); x.closePath(); x.fillStyle = q; x.fill(); }
  x.restore();
}

// ---------- Catalogue ----------
/** [clé, modèle, texte (une ligne par « / »), police, couleurs, taille, réglages] */
const LISTE = {
  'Tendance': [
    ['aura', 'aura', '+1000/AURA', 'Luckiest Guy', '#b388ff #6a3df0', 0.5], ['auramoins', 'aura', '-9999/AURA', 'Luckiest Guy', '#ff6b6b #c1121f', 0.5], ['67', 'decoupe', '6 7', 'Titan One', '#ffd23f #ff7a00', 0.34, { anim: 'balance' }], ['masterclass', 'decoupe', 'MASTER/CLASS', 'Lilita One', '#ffe27a #f0a202', 0.5],
    ['banger', 'decoupe', 'BANGER', 'Bowlby One', '#ff8fab #e0115f', 0.5, { anim: 'pouls' }], ['cuisine', 'decoupe', 'IL A/CUISINÉ', 'Chewy', '#ff9f43 #d1440c', 0.46], ['carre', 'decoupe', 'C’EST CARRÉ', 'Archivo Black', '#7bf1a8 #0a9f5b', 0.56, { base: 0.36 }], ['sheesh', 'decoupe', 'SHEEESH', 'Bangers', '#7ae7ff #0077ff', 0.5, { anim: 'tremble' }],
    ['nocap', 'decoupe', 'NO CAP', 'Dela Gothic One', '#ffffff #cfd6ff', 0.5, { trait: '#1b1a52' }], ['goat', 'decoupe', 'LE GOAT', 'Luckiest Guy', '#fff3b0 #e09f3e', 0.48], ['npc', 'pixel', 'NPC', 'Press Start', '#ffffff #6c757d', 0.3], ['pov', 'ruban', 'POV : c’est toi', 'Permanent Marker', '#17121c #ffe066', 0.5],
    ['maincharacter', 'neon', 'Main character', 'Pacifico', '#ff5fd2 #57e2ff', 0.6], ['skillissue', 'fenetre', 'Erreur/Skill issue détecté/OK', 'Pixelify Sans', '#1b2a8f #5f8bff', 0.56], ['cringe', 'tampon', 'CRINGE', 'Black Ops One', '#e5383b', 0.46], ['w', 'decoupe', 'W', 'Bowlby One', '#80ffb4 #00a86b', 0.26, { anim: 'saute' }], ['l', 'decoupe', 'L', 'Bowlby One', '#ff9b9b #d00000', 0.24, { anim: 'balance' }], ['attendsfin', 'progression', 'Attends la fin…', 'Poppins', '#ffb703 #fb3b5c', 0.86, { bas: 0.3 }],
  ],
  'Drôle': [
    ['mdr', 'decoupe', 'MDR', 'Titan One', '#ffe66d #ff9f1c', 0.38, { anim: 'tremble' }], ['ptdr', 'decoupe', 'PTDR', 'Chango', '#9bf6ff #2d7dd2', 0.44, { anim: 'saute' }], ['jpp', 'decoupe', 'J’EN PEUX/PLUS', 'Lilita One', '#ffc6ff #b5179e', 0.48], ['wesh', 'eclat', 'WESH !', 'Bangers', '#ffd60a #ff5400', 0.5], ['wtf', 'eclat', 'HEIN ?!', 'Bangers', '#4cc9f0 #4361ee', 0.5], ['boom', 'eclat', 'BOOM', 'Bangers', '#ff595e #ffca3a #ffe66d', 0.5], ['aie', 'eclat', 'AÏE', 'Bangers', '#fee440 #f15bb5', 0.42],
    ['cerveau', 'chargement', 'Chargement du cerveau', 'Pixelify Sans', '#7bf1a8', 0.6], ['talent', 'fenetre', 'Erreur 404/Talent introuvable/Dommage', 'Pixelify Sans', '#7a1fa2 #e05299', 0.56], ['maman', 'notif', 'Maman/À TABLE !!! Je le répète pas', 'Inter', '#ff9a9e #ff5f6d', 0.66, { ic: '👩' }], ['cerveaunotif', 'notif', 'Ton cerveau/Connexion perdue depuis 3 jours', 'Inter', '#c77dff #7b2cbf', 0.66, { ic: '🧠' }], ['batterie', 'notif', 'Énergie sociale/1 % restant, rentre chez toi', 'Inter', '#7bf1a8 #2a9d8f', 0.66, { ic: '🪫' }], ['comment', 'recherche', 'comment devenir bon en 5 min', 'Inter', '#4361ee', 0.7], ['pourquoi', 'recherche', 'pourquoi je suis nul à ce jeu', 'Inter', '#e5383b', 0.7],
    ['genant', 'jauge', 'Niveau de gêne/100 %', 'Poppins', '#ff4d6d #ffb3c1', 0.52], ['honte', 'tampon', 'LA HONTE', 'Black Ops One', '#c1121f', 0.5], ['tranquille', 'ruban', 'tranquille le chat', 'Gloria Hallelujah', '#17121c #cdb4ff', 0.52], ['allo', 'message', 'allô ??', 'Inter', '#e9e9eb #111111', 0.34], ['vu', 'message', 'non rien', 'Inter', '#0a84ff #ffffff', 0.34, { droite: true }], ['ecrit', 'ecrit', '', 'Inter', '#e9e9eb #8e8e93', 0.28], ['suspect', 'danger', 'SUSPECT', 'Archivo Black', '#ffd60a #17121c', 0.38], ['malaise', 'chantier', 'ZONE DE MALAISE', 'Archivo Black', '#ffd60a #17121c', 0.9],
  ],
  'Gaming': [
    ['elim', 'elim', 'ÉLIMINÉ', 'Black Ops One', '#ff3b30 #ffc9c4', 0.42], ['top1', 'banniere', 'TOP 1', 'Lilita One', '#ffd23f #5a2ea6', 0.66], ['victoire', 'banniere', 'VICTOIRE', 'Lilita One', '#ffd23f #1d6fe0', 0.76], ['headshot', 'elim', 'HEADSHOT', 'Black Ops One', '#ffb703 #ffe8a3', 0.44], ['touche', 'touche', '', 'Inter', '#ffffff', 0.2], ['toucherouge', 'touche', '', 'Inter', '#ff2d2d', 0.2], ['degats', 'degats', '33/87/200', 'Luckiest Guy', '#6ad4ff #ffd23f', 0.4], ['vie', 'vie', '', 'Luckiest Guy', '#4db8ff #5be36a', 0.52],
    ['butin', 'butin', 'LÉGENDAIRE/Objet rare', 'Lilita One', '#ffa62b #b5530a', 0.42, { ic: '🏆' }], ['epique', 'butin', 'ÉPIQUE/Objet rare', 'Lilita One', '#b76bff #5a189a', 0.42, { ic: '💎' }], ['gg', 'decoupe', 'GG', 'Bowlby One', '#7bf1ff #0f6fff', 0.32, { anim: 'pouls' }], ['ez', 'decoupe', 'EZ', 'Titan One', '#c6ff7a #4ea600', 0.3, { anim: 'saute' }], ['clutch', 'decoupe', 'CLUTCH', 'Black Ops One', '#ffd166 #ef476f', 0.48], ['ragequit', 'decoupe', 'RAGE QUIT', 'Metal Mania', '#ff7b54 #b3001b', 0.52, { anim: 'tremble' }], ['skill', 'jauge', 'Skill/100 %', 'Poppins', '#ffd23f #ff7a00', 0.52], ['rage', 'jauge', 'Rage/97 %', 'Poppins', '#ff3b30 #ffb347', 0.52],
    ['levelup', 'pixel', 'LEVEL UP', 'Press Start', '#fff27a #7b2ff7', 0.46], ['gameover', 'pixel', 'GAME/OVER', 'Press Start', '#ff4d4d #1c1726', 0.36, { clignote: true }], ['pause', 'pixel', 'PAUSE', 'Press Start', '#ffffff #2a6fdb', 0.36, { clignote: true }], ['start', 'pixel', 'PRESS START', 'Press Start', '#7bf1a8 #14532d', 0.52, { clignote: true }], ['noob', 'tampon', 'NOOB', 'Black Ops One', '#ff9f1c', 0.42], ['viseur', 'viseur', '', 'Inter', '#ff3b30', 0.34], ['rebours', 'rebours', 'GO', 'Lilita One', '#7bf1a8 #ff4d4d', 0.28], ['zone', 'chantier', 'LA ZONE SE REFERME', 'Archivo Black', '#b76bff #17121c', 0.9],
  ],
  'Réseaux': [
    ['abonne', 'abonne', 'S’abonner/Abonné', 'Poppins', '#ff2d3d', 0.52], ['suivre', 'suivre', '@tonpseudo/Suis-moi pour la suite', 'Poppins', '#fe2c55 #7b2ff7', 0.6], ['jaime', 'jaime', '12 400', 'Poppins', '#ff2d55', 0.44], ['commentaire', 'commentaire', '@fan_numero1/Refais la même en 4K stp', 'Inter', '#4cc9f0 #4361ee', 0.66], ['sondage', 'sondage', 'Il méritait la win ?/Oui 87 %/Non 13 %', 'Poppins', '#a0e8af #ffb3b3', 0.56], ['direct', 'direct', 'LIVE/2 481', 'Poppins', '#ff2d3d', 0.4], ['rec', 'rec', 'REC', 'Share Tech Mono', '#ff2d2d #ffffff', 0.94, { plein: 'cadre' }], ['bio', 'bio', 'Lien en bio', 'Poppins', '#7b2ff7 #f72585', 0.46],
    ['partie2', 'bio', 'Partie 2 ?', 'Poppins', '#ff6a00 #ee0979', 0.44], ['nouveau', 'prix', 'NEW/nouveau', 'Archivo Black', '#ff2d55 #ffffff', 0.3], ['promo', 'prix', '-50%/en ce moment', 'Archivo Black', '#ffd60a #17121c', 0.3], ['gratuit', 'prix', '0 €/gratuit', 'Archivo Black', '#2ec4b6 #ffffff', 0.3], ['etoiles', 'etoiles', '5/Je recommande', 'Poppins', '#ffb703', 0.54], ['zero', 'etoiles', '0,5/Je déconseille', 'Poppins', '#ffb703', 0.54], ['valide', 'tampon', 'VALIDÉ', 'Black Ops One', '#0a9f5b', 0.44], ['certifie', 'tampon', 'CERTIFIÉ/100 %', 'Black Ops One', '#1d6fe0', 0.46], ['onair', 'neon', 'ON AIR', 'Righteous', '#ff3b3b #ff8a8a', 0.46], ['bonnenuit', 'neon', 'Bonne nuit', 'Mr Dafoe', '#7ae7ff #b388ff', 0.54], ['merci', 'decoupe', 'MERCI !', 'Fredoka', '#ff9ecd #e8307f', 0.44, { anim: 'pouls' }], ['swipe', 'bio', 'Lis la description', 'Poppins', '#0a84ff #30d5c8', 0.58],
  ],
  'Accessoires': [
    ['lunettes', 'lunettes', '', 'Inter', '#0b0a0f #ffffff', 0.36], ['couronne', 'couronne', '', 'Inter', '#ffc93c #e5383b', 0.3], ['moustache', 'moustache', '', 'Inter', '#1f1714', 0.3], ['nez', 'nez', '', 'Inter', '#e5202b', 0.12], ['yeux', 'yeux', '', 'Inter', '#ffffff #17121c', 0.28], ['larmes', 'larmes', '', 'Inter', '#3aa0ff', 0.34], ['veine', 'veine', '', 'Inter', '#e5202b', 0.16], ['goutte', 'goutte', '', 'Inter', '#3a9bff', 0.16], ['joues', 'joues', '', 'Inter', '#ff6f91 #e8467c', 0.32], ['aureole', 'aureole', '', 'Inter', '#ffd23f', 0.28], ['cornes', 'cornes', '', 'Inter', '#d00000', 0.3], ['lasers', 'lasers', '', 'Inter', '#ff1f1f', 0.62],
    ['interro', 'interro', '?', 'Titan One', '#ffd23f #ff6b6b', 0.34], ['exclam', 'interro', '!', 'Titan One', '#ff4d4d #ffd23f', 0.32], ['dodo', 'dodo', 'Z', 'Titan One', '#8ecbff', 0.3], ['regarde', 'regarde', '', 'Inter', '#ff3b30', 0.28], ['entoure', 'entoure', '', 'Inter', '#ff2d2d', 0.4], ['loupe', 'loupe', '', 'Inter', '#8ecbff #e5383b', 0.3],
  ],
  'Ambiance': [
    ['lignes', 'lignes', '', 'Inter', '#ffffff', 1.02, { plein: 'cadre' }], ['lignesnoires', 'lignes', '', 'Inter', '#0b0a0f', 1.02, { plein: 'cadre' }], ['confettis', 'confettis', '', 'Inter', '#ff4d6d #4d96ff', 1.05, { plein: 'largeur' }], ['billets', 'billets', '€', 'Poppins', '#3fae5a', 1.05, { plein: 'largeur' }], ['coeurs', 'coeurs', '', 'Inter', '#ff2d55 #ff8fab', 0.7], ['etincelles', 'etincelles', '', 'Inter', '#ffe066', 0.5], ['feu', 'feu', '', 'Inter', '#ff3d00 #ff9e00', 1.02, { plein: 'largeur', bas: 0.33 }], ['feubleu', 'feu', '', 'Inter', '#0a5cff #3fd0ff', 1.02, { plein: 'largeur', bas: 0.33 }],
  ],
};
/** Emojis 3D : code, et durée de la boucle en secondes quand il bouge. */
const TROIS_D = {
  'Visages 3D': '1f602:2.02 1f62d:3.07 1f923:3.02 1f480:3.07 1f92f:3.07 1f60e:3.07 1f976:3.02 1f975:3.02 1f921:2.77 1f631:2.35 1f621:3.02 1f92c:3.02 1f973:3.07 1f60d:3.02 1f970:3.02 1f618:3.02 1f914:3.07 1f644:2.39 1f60f:3.07 1f62c:3.07 1f92e:1.81 1f634:3.07 1f911:2.73 1f913:3.07 1f978:3.02 1fae0 1fae1 1fae3 1f97a:3.02 1f92d:3.07 1f92b:3.02 1f608:3.02 1f635:3.07 1f622:3.86 1f624:3.07 1f92a:3.07 1f61c:2.31 1f920:1.72 1f9d0:2.69 1f928:3.07 1f62e:3.07 1f47b:3.07 1f47d:3.07 1f916:2.18 1f4a9:3.02 1f383:3.07 1f648:2.94 1f649:3.02 1f64a:3.02',
  'Gestes 3D': '1f44d:2.14 1f44e:2.56 1f44f:1.18 1f64f:3.02 1f4aa:3.02 1f449:1.89 1f448:1.89 1f446:1.97 1f447:1.97 1f44b:2.06 1f918:1.76 1f919:2.1 270c:1.55 1f91e:2.65 1f91d:2.69 1f90c:3.02 1f44c:2.94 1f44a:2.6 1faf6:3.07 1f64c:1.85 1f440:2.06 1f9e0:1.18',
  'Objets 3D': '1f525:2.02 1f4af:2.02 2764:3.07 1f494:3.07 1f496:1.68 1f498:2.18 26a1:3.02 2b50:3.02 1f31f:3.02 2728 1f4a5 1f4a2 1f4a8 1f4a6 1f389:2.56 1f451 1f3c6 1f947 1f3af 1f3ae 1f680:3.07 1f6a8 1f514 1f4a3:3.02 1f4b8 1f4b0 1f48e 1f4a4:3.07 1f410:2.56 1f40d:3.02 1f984:3.02 1f438:3.02 1f436:3.02 1f431:3.02 1f435:2.06 1f988:3.02 1f3b5 1f3b6:3.02 1f3a4 1f3a7 1f381 1f37f 1f355 1f354 1f308:3.02 1f319 1f30d 1f384:3.02 23f0:1.55 231b:3.02 1f4a1 1f512 1f4f1 1f4f8:2.56 1f3ac 1f4e2 1f52e:2.69 1f3b2 26bd 1f3c0',
};
export const STICKERS = new Map();
for (const [famille, l] of Object.entries(LISTE)) for (const [cle, modele, texte, p, couleurs, taille, o = {}] of l) STICKERS.set(cle, { cle, famille, modele, texte: texte.replaceAll('/', '\n'), police: p, couleurs: couleurs.split(' '), taille, o });
for (const [famille, l] of Object.entries(TROIS_D)) for (const m of l.split(' ')) { const [code, duree] = m.split(':'); STICKERS.set(`e${code}`, { cle: `e${code}`, famille, code, boucle: +duree || 0, emoji: String.fromCodePoint(parseInt(code, 16)), taille: 0.3, o: {} }); }
const NOMS = { touche: 'Impact', toucherouge: 'Impact rouge', vie: 'Bouclier et vie', ecrit: 'En train d’écrire', viseur: 'Viseur', lunettes: 'Lunettes pixel', couronne: 'Couronne', moustache: 'Moustache', nez: 'Nez de clown', yeux: 'Gros yeux', larmes: 'Torrent de larmes', veine: 'Énervé', goutte: 'Goutte de sueur', joues: 'Joues roses', aureole: 'Auréole', cornes: 'Cornes', lasers: 'Yeux laser', interro: 'Points d’interrogation', exclam: 'Points d’exclamation', dodo: 'Dodo', regarde: 'Flèche qui tape', entoure: 'Entourer', loupe: 'Loupe', lignes: 'Lignes de vitesse', lignesnoires: 'Lignes noires', confettis: 'Confettis', billets: 'Pluie de billets', coeurs: 'Cœurs qui montent', etincelles: 'Étincelles', feu: 'Feu', feubleu: 'Feu bleu' };
for (const s of STICKERS.values()) s.nom = NOMS[s.cle] ?? s.emoji ?? s.texte.replaceAll('\n', ' ');
/** Ceux qui ont déjà leur propre entrée en scène : pas de rebond en plus. */
const SEULS = new Set(['tampon', 'notif', 'commentaire', 'message', 'elim', 'banniere', 'butin', 'lignes', 'confettis', 'billets', 'coeurs', 'feu', 'etincelles', 'rec', 'progression', 'chantier', 'touche', 'degats', 'lunettes', 'jaime', 'aura', 'joues', 'larmes', 'lasers', 'entoure', 'dodo', 'neon']);
/** Le calque à poser pour un sticker, dans une image de l × h points. */
export function calqueSticker(cle, l, h) {
  const s = STICKERS.get(cle), petit = Math.min(l, h), { plein, bas } = s.o, taille = s.taille * (plein ? (plein === 'cadre' ? Math.max(l, h) : l) / petit : 1);
  return { sticker: cle, texte: s.texte ?? s.emoji, police: s.police, taille, x: 0, y: plein && bas ? 0.5 - (taille * petit * bas) / 2 / h : bas ?? 0, ...(s.code || !SEULS.has(s.modele) ? { animE: { nom: 'rebond', duree: 0.5 } } : {}) };
}
export const FAMILLES = [...Object.keys(LISTE), ...Object.keys(TROIS_D)];
/** Les modèles dont le texte peut être changé, et ce que veut dire chaque ligne. */
export const LIGNES = { aura: 'Points, puis mot', jauge: 'Titre, puis pourcentage', notif: 'Nom, puis message', abonne: 'Avant le clic, puis après', suivre: 'Pseudo, puis invitation', jaime: 'Nombre de j’aime', commentaire: 'Pseudo, puis commentaire', sondage: 'Question, puis les deux réponses avec leur %', rebours: 'Mot de la fin', direct: 'Badge, puis spectateurs', butin: 'Rareté, puis détail', fenetre: 'Titre, message, bouton', etoiles: 'Note sur 5, puis avis', prix: 'Gros texte, puis petit', degats: 'Trois nombres' };

// ---------- Planches d'images 3D ----------
const planches = new Map();
/** Charge la planche d'un emoji 3D. mini : petite version pour le panneau. */
export function chargerSticker(cle, mini = false) {
  const s = STICKERS.get(cle); if (!s?.code) return Promise.resolve(true); const k = `${mini ? 'mini/' : ''}${s.code}`, x = planches.get(k); if (x) return x.fini;
  const im = new Image(), e = { im, pret: false }; planches.set(k, e);
  e.fini = new Promise((ok) => { im.onload = async () => { await im.decode?.().catch(() => {}); e.pret = true; dispatchEvent(new Event('police')); ok(true); }; im.onerror = () => { planches.delete(k); ok(false); }; }); im.src = new URL(`../vendor/stickers/${k}.webp`, import.meta.url).href; return e.fini;
}
export const chargerStickersDe = (p) => Promise.all(p.calques.filter((c) => c.sticker).map((c) => chargerSticker(c.sticker)));
const planche = (s, mini) => planches.get(`${mini ? 'mini/' : ''}${s.code}`);

// ---------- Dessin ----------
/** Ce qui change dans un sticker à l'instant t : sert de clé pour ne redessiner que quand il le faut. */
export function etatSticker(c, t, d) { const s = STICKERS.get(c.sticker); if (!s) return null; const v = c.fige ? 1.5 : t * (c.allure ?? 1); return s.code ? { t: s.boucle ? Math.floor(((v % s.boucle) / s.boucle) * 36) : 0, d: 0, pret: !!planche(s)?.pret } : { t: Math.round(v * 60) / 60, d }; }
const mesures = new Map(), brouillon = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d');
/** Dessine le sticker du calque c ; `petit` : petit côté de l'image. toile.utile = [largeur, hauteur] sans la marge. */
export function dessinerSticker(c, petit, { t = 0, d = 3, r = 9 / 16 } = {}, toile = document.createElement('canvas'), mini = false) {
  const s = STICKERS.get(c.sticker), cote = Math.max(8, c.taille * petit), x = toile.getContext('2d');
  if (!s) { toile.width = toile.height = 2; return toile; }
  if (s.code) {
    const n = Math.ceil(cote), p = planche(s, mini); toile.width = toile.height = n; toile.utile = [n, n]; if (!p?.pret) { chargerSticker(s.cle, mini); return toile; }
    x.imageSmoothingQuality = 'high'; if (!s.boucle) { x.drawImage(p.im, 0, 0, n, n); return toile; } const k = mini ? 4 : 6, w = p.im.naturalWidth / k, i = mini ? Math.floor((t / 36) * 16) : t; x.drawImage(p.im, (i % k) * w, Math.floor(i / k) * w, w, w, 0, 0, n, n); return toile;
  }
  const m = M[s.modele], couleurs = s.couleurs.map((v, i) => c.couleurs?.[i] ?? v), lignes = (c.texte ?? s.texte).split('\n'), e = { L: lignes, c: couleurs, p: c.police ?? s.police, d, r, o: s.o };
  // La taille d'origine sert de référence : un texte plus long s'étend sans rapetisser
  const cle = `${s.cle}|${e.p}|${r}`; if (mesures.get(cle)?.[2] !== document.fonts.size) mesures.set(cle, [...m.mesure(brouillon, { ...e, L: s.texte.split('\n') }), document.fonts.size]);
  const [rl, rh] = mesures.get(cle), D = m.mesure(brouillon, e), k = Math.min(cote / Math.max(rl, rh), 8000 / Math.max(...D)), l = Math.ceil(D[0] * k), h = Math.ceil(D[1] * k);
  toile.width = Math.max(2, l); toile.height = Math.max(2, h); x.setTransform(k, 0, 0, k, toile.width / 2, toile.height / 2); E = k; x.lineJoin = 'round'; x.textBaseline = 'alphabetic'; x.save(); m.trace(x, t, e, D); x.restore(); x.setTransform(1, 0, 0, 1, 0, 0); toile.utile = [l, h]; return toile;
}
