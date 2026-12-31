// La plaque de l'accueil : une chronophotographie dessinée, à la manière d'Étienne-Jules Marey.
// Un coureur saute ; chaque trait est une image. En blanc, les images de la vidéo d'origine (30 par seconde) ;
// en teinte chaude, celles que l'appli crée pour arriver à 60 ou 120.
import { TACTILE } from './ui.js';

const D = Math.PI / 180, CHAUD = [255, 178, 107], BLANC = [255, 250, 244];
const cloche = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
const lisse = (a, b, x) => { const u = Math.min(1, Math.max(0, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const boucle = (p) => ((p % 1) + 1) % 1;

// Course : angles en degrés, positifs vers l'avant ; phi = 0 quand la cuisse est au plus haut devant
const cuisse = (phi) => 14 + 40 * Math.cos(2 * Math.PI * phi) - 5 * Math.cos(4 * Math.PI * phi);
const genou = (phi) => { const f = boucle(phi); return 16 + 92 * (cloche(f, 0.74, 0.15) + cloche(f, -0.26, 0.15)) + 22 * cloche(f, 0.24, 0.1); };
const bras = (phi) => -6 + 44 * Math.cos(2 * Math.PI * (phi + 0.5));

const VITESSE = 3.3, CADENCE = 1.45, SAUT = 0.62; // tailles de corps par seconde, foulées par seconde, durée du saut
/** Points du corps à l'instant t (le saut est centré sur 0). Unité : la taille du coureur, sol en y = 0. */
function pose(t) {
  const phi = t * CADENCE + 0.02, u = t / SAUT, vol = lisse(-0.62, -0.2, u) * (1 - lisse(0.26, 0.72, u)); // 1 en plein vol
  const mel = (a, b) => a + (b - a) * vol;
  const penche = mel(11, 4 - 10 * u) * D;
  const jambe = (p, cible) => [mel(cuisse(p), cible[0]), mel(genou(p), cible[1])];
  const A = jambe(phi, [88 - 14 * u, 14 + 26 * Math.max(0, u)]), B = jambe(phi + 0.5, [-58 + 18 * u, 30 + 30 * Math.max(0, u)]);
  const bA = [mel(bras(phi), -72 + 10 * u), mel(82, 28)], bB = [mel(bras(phi + 0.5), 98 - 8 * u), mel(82, 18)];
  const h = Math.max(0, 1 - (2 * u) ** 2) * 0.36 * lisse(-0.6, -0.4, u) * (1 - lisse(0.4, 0.6, u));
  const hanche = [t * VITESSE, 0.475 + 0.02 * Math.cos(4 * Math.PI * phi + 0.9) * (1 - vol) + h];
  const vers = ([x, y], a, l) => [x + Math.sin(a) * l, y - Math.cos(a) * l]; // a = 0 : vers le bas
  const cou = [hanche[0] + Math.sin(penche) * 0.31, hanche[1] + Math.cos(penche) * 0.31], tete = [cou[0] + Math.sin(penche + 0.12) * 0.105, cou[1] + Math.cos(penche + 0.12) * 0.105];
  const membre = (o, [a, f], l1, l2, l3, sens) => { const m = vers(o, a * D, l1), n = vers(m, (a + sens * f) * D, l2), e = vers(n, (a + sens * f + (sens < 0 ? 72 - 30 * vol : 10)) * D, l3); return [o, m, n, e]; };
  return { tete, tronc: [cou, hanche], membres: [membre(hanche, A, 0.245, 0.235, 0.075, -1), membre(hanche, B, 0.245, 0.235, 0.075, -1), membre(cou, bA, 0.165, 0.15, 0.05, 1), membre(cou, bB, 0.165, 0.15, 0.05, 1)] };
}

const VEILLE = TACTILE ? 12000 : 60000; // sans qu'on touche l'écran, le coureur s'arrête en plein saut : l'animation ferait chauffer un téléphone laissé sur l'accueil
export function plaque(toile) {
  const x = toile.getContext('2d'), calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Trois gravures, faites une seule fois : les images filmées, puis celles que Braise crée à mi-chemin et aux quarts
  const couches = [0, 1, 2].map(() => { const c = document.createElement('canvas'); return { c, f: c.getContext('2d') }; });
  let L = 0, H = 0, dpr = 1, taille = 1, sol = 0, centre = 0, ips = 120, densite = calme ? 1 : 0, avance = calme ? 1 : 0, visible = true, dernier = 0, image = 0, grave = -Infinity, vue = '', prevu = 0, touche = performance.now();
  const rapide = 1 / 120;
  const instants = () => { const n = Math.ceil((Math.max(centre, L - centre) / taille + 0.6) / VITESSE / rapide); return [-n, n]; };
  const dessiner = (c, p, [r, g, b], a, gros = 1) => {
    const P = ([px, py]) => [centre + px * taille, sol - py * taille];
    c.strokeStyle = `rgba(${r},${g},${b},${a})`; c.lineWidth = Math.max(0.7, taille * 0.0042) * gros; c.beginPath();
    for (const m of [...p.membres, p.tronc]) m.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...P(q)));
    const [tx, ty] = P(p.tete); c.moveTo(tx + taille * 0.056, ty); c.ellipse(tx, ty, taille * 0.056, taille * 0.068, 0.15, 0, 7); c.stroke();
    c.fillStyle = `rgba(${r},${g},${b},${Math.min(1, a * 1.9)})`; const rp = Math.max(0.8, taille * 0.0062) * gros;
    for (const m of p.membres) for (const q of m.slice(0, 3)) { const [a1, b1] = P(q); c.beginPath(); c.arc(a1, b1, rp, 0, 7); c.fill(); }
  };
  function graver() {
    const [n0, n1] = instants(), fin = Math.floor(n0 + (n1 - n0) * avance);
    for (let n = Math.max(n0, grave + 1); n <= fin; n++) { const i = n % 4 === 0 ? 0 : n % 2 === 0 ? 1 : 2; dessiner(couches[i].f, pose(n * rapide), i ? CHAUD : BLANC, i ? 0.27 : 0.5); }
    grave = Math.max(grave, fin);
  }
  const reveiller = () => { if (!prevu) { dernier = 0; prevu = requestAnimationFrame(tour); } };
  function tour(ici) {
    prevu = 0; if (!visible || !L || document.hidden) return;
    const dt = dernier ? Math.min(0.05, (ici - dernier) / 1000) : 0; dernier = ici;
    if (avance < 1) avance = Math.min(1, avance + dt / 1.3); else if (densite < 1) densite = Math.min(1, densite + dt / 1.1);
    graver();
    // L'image en cours de lecture, au ralenti et à la cadence choisie : la plaque n'est redessinée que si elle change
    const [n0, n1] = instants(), pas = 120 / ips; if (avance >= 1) image += dt * 120 * 0.3; const T = n1 - n0, n = Math.floor((avance < 1 ? n0 + T * avance : n0 + (image % T)) / pas) * pas, cle = `${L}|${H}|${grave}|${densite.toFixed(3)}|${ips}|${calme ? 0 : n}`;
    if (cle !== vue) {
      vue = cle; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, toile.width, toile.height); x.drawImage(couches[0].c, 0, 0); x.globalCompositeOperation = 'lighter';
      for (const [i, a] of [[1, ips >= 60 ? densite : 0], [2, ips === 120 ? Math.max(0, densite * 2 - 1) : 0]]) if (a > 0.01) { x.globalAlpha = a; x.drawImage(couches[i].c, 0, 0); } x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
      if (!calme) { x.setTransform(dpr, 0, 0, dpr, 0, 0); x.lineJoin = x.lineCap = 'round'; x.shadowColor = 'rgba(255,178,107,.9)'; x.shadowBlur = 14 * dpr; dessiner(x, pose(n * rapide), BLANC, 1, 1.9); x.shadowBlur = 0; }
    }
    if (avance < 1 || densite < 1 || (!calme && (ici - touche < VEILLE || Math.abs(n) > pas))) prevu = requestAnimationFrame(tour);
  }
  new ResizeObserver(() => {
    L = toile.clientWidth; H = toile.clientHeight; if (!L || !H) return; dpr = Math.min(2, devicePixelRatio || 1);
    taille = Math.min(H * 0.62, L * 0.62); sol = H * 0.5 + taille * 0.66; centre = L * (L > 900 ? 0.56 : 0.5); grave = -Infinity; toile.width = Math.round(L * dpr); toile.height = Math.round(H * dpr);
    for (const { c, f } of couches) { c.width = toile.width; c.height = toile.height; f.setTransform(dpr, 0, 0, dpr, 0, 0); f.globalCompositeOperation = 'lighter'; f.lineJoin = f.lineCap = 'round'; } reveiller();
  }).observe(toile);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { touche = performance.now(); reveiller(); } }).observe(toile);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { touche = performance.now(); reveiller(); } });
  for (const e of ['pointerdown', 'scroll']) addEventListener(e, () => { touche = performance.now(); if (visible) reveiller(); }, { passive: true });
  return { cadence(v) { ips = v; densite = calme ? 1 : 0.02; reveiller(); }, finir() { avance = densite = 1; reveiller(); } };
}
