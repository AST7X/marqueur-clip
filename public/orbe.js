// Sphère de particules. Économe : dessine 30 images/s au plus, et seulement quand c'est utile.
const ANNEAUX = 46, POINTS = 84, NIVEAUX = 9;
const MENTHE = [84, 240, 205];
const calme = matchMedia('(prefers-reduced-motion: reduce)');

const sphere = [];
for (let i = 1; i < ANNEAUX; i++) {
  const a = (i / ANNEAUX) * Math.PI;
  for (let j = 0; j < POINTS; j++) {
    const b = (j / POINTS) * Math.PI * 2;
    sphere.push([Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]);
  }
}

/** continu : tourne en permanence ; sinon, seulement après une impulsion. */
export function creerOrbe(toile, { continu = false, rayon = 0.4 } = {}) {
  const ctx = toile.getContext('2d');
  let temps = 4, avant = 0, image = 0, force = 0, couleur = MENTHE;

  function dessiner() {
    const l = toile.width, h = toile.height;
    if (!l || !h) return;
    const R = Math.min(l, h) * rayon, taille = Math.max(1, l / toile.clientWidth);
    const seaux = Array.from({ length: NIVEAUX }, () => []);
    const c = Math.cos(temps * 0.12), s = Math.sin(temps * 0.12), houle = 0.09 + force * 0.1;
    for (const [x, y, z] of sphere) {
      const r = 1 + houle * (Math.sin(3.1 * x + temps * 0.7) * Math.cos(2.7 * y - temps * 0.5) + 0.7 * Math.sin(4.3 * z + 2 * y + temps * 0.6));
      const px = x * c + z * s, pz = z * c - x * s;
      const bord = 1 - Math.abs(pz);
      const vague = 0.5 + 0.5 * Math.sin(5 * x + 3 * y * Math.cos(temps * 0.2) + 2 * z + temps * 0.4);
      const lumiere = (0.1 + 0.85 * bord ** 2 + 0.4 * vague ** 5) * (0.72 - 0.4 * y) + force * 0.3;
      const n = Math.min(NIVEAUX - 1, Math.floor(lumiere * NIVEAUX));
      if (n > 0) seaux[n].push(l / 2 + px * r * R, h / 2 - y * r * R);
    }
    ctx.clearRect(0, 0, l, h);
    const teinte = MENTHE.map((v, i) => Math.round(v + (couleur[i] - v) * Math.min(1, force * 1.5)));
    seaux.forEach((points, n) => {
      const t = taille * (1 + n * 0.13);
      ctx.fillStyle = `rgba(${teinte}, ${(n + 1) / NIVEAUX})`;
      for (let i = 0; i < points.length; i += 2) ctx.fillRect(points[i], points[i + 1], t, t);
    });
  }

  function boucle(t) {
    image = 0;
    if (!toile.clientWidth) return; // page masquée
    if (t - avant >= 32) {
      const dt = Math.min(0.1, (t - avant) / 1000);
      avant = t;
      temps += dt * (1 + force * 5);
      force = force < 0.01 ? 0 : force * Math.exp(-dt * 1.8);
      dessiner();
    }
    if (continu || force) image = requestAnimationFrame(boucle);
  }
  const lancer = () => { if (!image && !calme.matches) { avant = performance.now(); image = requestAnimationFrame(boucle); } };

  new ResizeObserver(() => {
    const d = Math.min(2, devicePixelRatio);
    toile.width = toile.clientWidth * d;
    toile.height = toile.clientHeight * d;
    dessiner();
    if (continu && toile.clientWidth) lancer();
  }).observe(toile);

  return {
    impulsion(hex) {
      couleur = [1, 3, 5].map((i) => parseInt(hex.trim().slice(i, i + 2), 16));
      force = 1;
      lancer();
    },
  };
}
