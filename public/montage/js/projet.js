// Modèle du montage : calculs purs (durées, vitesses, images clés, animations), sans navigateur.
// Un clip va de `de` à `a` (secondes dans le fichier source) ; `debut` est sa place sur la frise
// (calculée pour la piste principale, libre pour les autres pistes).

let compteur = 0;
export const nouvelId = () => `${Date.now().toString(36)}${(compteur++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const borner = (v, min, max) => Math.min(max, Math.max(min, v));
const lisse = (x) => x * x * (3 - 2 * x);

export const REGLAGES_NEUTRES = {
  exposition: 0, contraste: 0, saturation: 0, temperature: 0, teinte: 0,
  lumieres: 0, ombres: 0, nettete: 0, delave: 0, vignette: 0, grain: 0, flou: 0, peau: 0,
};

export const nouveauProjet = (nom = 'Mon montage') => ({
  id: nouvelId(), nom, format: 'original', fond: { type: 'couleur', couleur: '#000000' },
  principale: [], calques: [], sons: [], modifie: Date.now(),
});

export const nouveauClip = (genre, plus = {}) => ({
  id: nouvelId(), genre, debut: 0, de: 0, a: 3, vitesse: 1, courbe: null, garderTon: true, fluide: false,
  volume: 1, fonduE: 0, fonduS: 0, voix: 'aucune', debruiter: false, clarifier: false,
  x: 0, y: 0, echelle: 1, rot: 0, opacite: 1, miroirH: false, miroirV: false,
  recadrage: { g: 0, d: 0, h: 0, b: 0 }, melange: 'normal', masque: null,
  reglages: { ...REGLAGES_NEUTRES }, filtre: null, effets: [], fondVert: null, detourage: false,
  animE: null, animS: null, animB: null, cles: [], transition: null, ...plus,
});

// ---------- Vitesse ----------
export const COURBES = {
  montage: { nom: 'Montage', points: [[0, 1], [0.25, 4], [0.5, 0.5], [0.75, 4], [1, 1]] },
  heros: { nom: 'Héros', points: [[0, 3], [0.3, 3], [0.5, 0.35], [0.7, 3], [1, 3]] },
  balle: { nom: 'Bullet time', points: [[0, 5], [0.4, 5], [0.5, 0.25], [0.6, 5], [1, 5]] },
  saut: { nom: 'Saut', points: [[0, 0.6], [0.35, 0.6], [0.5, 6], [0.65, 0.6], [1, 0.6]] },
  entree: { nom: 'Flash au début', points: [[0, 6], [0.25, 5], [0.45, 1], [0.7, 1], [1, 1]] },
  sortie: { nom: 'Flash à la fin', points: [[0, 1], [0.3, 1], [0.55, 1], [0.75, 5], [1, 6]] },
};

const PAS = 200;
const tables = new WeakMap();
/** Temps de frise cumulé à chaque fraction du clip source, pour une courbe de vitesse. */
function table(clip) {
  const cle = `${clip.de}|${clip.a}|${JSON.stringify(clip.courbe)}`;
  const connue = tables.get(clip);
  if (connue?.cle === cle) return connue;
  const L = clip.a - clip.de, pts = clip.courbe, temps = new Float64Array(PAS + 1);
  const v = (s) => {
    let i = 0;
    while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
    const [s0, v0] = pts[i], [s1, v1] = pts[i + 1];
    return v0 * (v1 / v0) ** borner((s - s0) / (s1 - s0 || 1), 0, 1);
  };
  for (let i = 0; i < PAS; i++) temps[i + 1] = temps[i] + L / PAS / v((i + 0.5) / PAS);
  const r = { cle, temps, v0: v(0), v1: v(1) };
  tables.set(clip, r);
  return r;
}

export const dureeClip = (c) => (c.courbe ? table(c).temps[PAS] : (c.a - c.de) / c.vitesse);

/** Temps source affiché à `t` secondes après le début du clip (prolongé au-delà des bords). */
export function tempsSource(c, t) {
  if (!c.courbe) return c.de + t * c.vitesse;
  const { temps, v0, v1 } = table(c), fin = temps[PAS];
  if (t <= 0) return c.de + t * v0;
  if (t >= fin) return c.a + (t - fin) * v1;
  let bas = 0, haut = PAS;
  while (haut - bas > 1) { const m = (bas + haut) >> 1; if (temps[m] <= t) bas = m; else haut = m; }
  return c.de + ((bas + (t - temps[bas]) / (temps[haut] - temps[bas])) / PAS) * (c.a - c.de);
}

export const vitesseA = (c, t) => (c.courbe ? (tempsSource(c, t + 0.01) - tempsSource(c, t - 0.01)) / 0.02 : c.vitesse);

// ---------- Disposition ----------
/** Recalcule le début de chaque clip de la piste principale (ils s'enchaînent sans trou). */
export function enchainer(p) {
  let t = 0;
  for (const c of p.principale) { c.debut = t; t += dureeClip(c); }
  p.principale.forEach((c, i) => {
    const suivant = p.principale[i + 1];
    if (!suivant) c.transition = null;
    else if (c.transition) c.transition.duree = borner(c.transition.duree, 0.1, Math.max(0.1, Math.min(dureeClip(c), dureeClip(suivant)) * 0.9));
  });
  return p;
}
export const tousLesClips = (p) => [...p.principale, ...p.calques, ...p.sons];
export const finClip = (c) => c.debut + dureeClip(c);
/** Durée du montage. Un effet ne la prolonge pas : après la dernière image, il n'aurait que du noir à traiter. */
export const dureeProjet = (p) => tousLesClips(p).reduce((m, c) => (c.genre === 'effet' ? m : Math.max(m, finClip(c))), 0);
export const pisteDe = (p, id) => ['principale', 'calques', 'sons'].find((n) => p[n].some((c) => c.id === id));
export const trouver = (p, id) => tousLesClips(p).find((c) => c.id === id);

/** Range les clips libres sur le moins de lignes possible, sans chevauchement. */
export function lignes(clips) {
  const fins = [], place = new Map();
  for (const c of [...clips].sort((a, b) => a.debut - b.debut)) {
    let l = fins.findIndex((f) => f <= c.debut + 1e-4);
    if (l < 0) l = fins.length;
    fins[l] = finClip(c);
    place.set(c.id, l);
  }
  return { place, nombre: fins.length };
}

/** Ce que la piste principale montre à t : un clip, ou deux pendant une transition. */
export function principaleA(p, t) {
  const n = p.principale.length;
  for (let i = 0; i < n; i++) {
    const c = p.principale[i], fin = finClip(c);
    if (c.transition && i < n - 1) {
      const d = c.transition.duree / 2;
      if (t >= fin - d && t < fin + d) return { a: c, b: p.principale[i + 1], nom: c.transition.nom, avance: (t - fin + d) / (2 * d) };
    }
    if (t < fin) return { a: c };
  }
  return null;
}

// ---------- Montage ----------
/** Coupe un clip à l'instant t de la frise ; renvoie le nouveau morceau de droite, ou null trop près du bord. */
export function diviser(p, id, t) {
  const piste = pisteDe(p, id), i = p[piste]?.findIndex((c) => c.id === id);
  if (i === undefined) return null;
  const c = p[piste][i], local = t - c.debut, d = dureeClip(c);
  if (local < 0.05 || local > d - 0.05) return null;
  const s = tempsSource(c, local), droite = structuredClone(c);
  droite.id = nouvelId();
  if (c.courbe) {
    const f = (s - c.de) / (c.a - c.de), pts = c.courbe;
    let k = pts.findIndex((q) => q[0] >= f); if (k < 1) k = 1;
    const u = (f - pts[k - 1][0]) / (pts[k][0] - pts[k - 1][0] || 1);
    const v = pts[k - 1][1] * (pts[k][1] / pts[k - 1][1]) ** u;
    c.courbe = [...pts.filter((q) => q[0] < f - 1e-3).map(([x, y]) => [x / f, y]), [1, v]];
    droite.courbe = [[0, v], ...pts.filter((q) => q[0] > f + 1e-3).map(([x, y]) => [(x - f) / (1 - f), y])];
  }
  c.a = s; droite.de = s;
  droite.debut = c.debut + local;
  if (c.cles.length) {
    const au = etatA(c, local);
    const cle = (temps) => ({ t: temps, x: au.x, y: au.y, echelle: au.echelle, rot: au.rot, opacite: au.opacite });
    droite.cles = [cle(0), ...c.cles.filter((q) => q.t > local).map((q) => ({ ...q, t: q.t - local }))];
    c.cles = [...c.cles.filter((q) => q.t < local), cle(local)];
  }
  if (c.mots) {
    droite.mots = c.mots.filter((m) => m.t0 >= local).map((m) => ({ ...m, t0: m.t0 - local, t1: m.t1 - local }));
    c.mots = c.mots.filter((m) => m.t0 < local);
    if (droite.mots.length && c.mots.length) {
      c.texte = c.mots.map((m) => m.m).join(' '); droite.texte = droite.mots.map((m) => m.m).join(' ');
    } else { delete c.mots; delete droite.mots; }
  }
  c.transition = null; c.animS = null; c.fonduS = 0;
  droite.animE = null; droite.fonduE = 0;
  p[piste].splice(i + 1, 0, droite);
  enchainer(p);
  return droite;
}

// ---------- Images clés et animations ----------
export const PROPS_CLES = ['x', 'y', 'echelle', 'rot', 'opacite'];
export function etatA(c, t) {
  const e = { x: c.x, y: c.y, echelle: c.echelle, rot: c.rot, opacite: c.opacite };
  const k = c.cles;
  if (!k.length) return e;
  let i = k.findIndex((q) => q.t > t);
  if (i === 0) i = 1;
  if (i < 0 || k.length === 1) { for (const n of PROPS_CLES) e[n] = k.at(-1)[n]; if (i < 0) return e; }
  const a = k[i - 1], b = k[i] ?? a, u = lisse(borner((t - a.t) / (b.t - a.t || 1), 0, 1));
  for (const n of PROPS_CLES) e[n] = a[n] + (b[n] - a[n]) * u;
  return e;
}
export const TOLERANCE_CLE = 0.05;
/** Change une propriété ; si le clip a des images clés, l'enregistre à l'instant t. */
export function regler(c, valeurs, t) {
  if (!c.cles.length) return Object.assign(c, valeurs);
  let k = c.cles.find((q) => Math.abs(q.t - t) < TOLERANCE_CLE);
  if (!k) { k = { t, ...etatA(c, t) }; c.cles.push(k); c.cles.sort((a, b) => a.t - b.t); }
  Object.assign(k, valeurs);
  return c;
}
export function basculerCle(c, t) {
  const i = c.cles.findIndex((q) => Math.abs(q.t - t) < TOLERANCE_CLE);
  if (i >= 0) {
    const [k] = c.cles.splice(i, 1);
    if (!c.cles.length) for (const n of PROPS_CLES) c[n] = k[n];
    return false;
  }
  const e = etatA(c, t);
  c.cles.push({ t, ...e }); c.cles.sort((a, b) => a.t - b.t);
  return true;
}

export const ANIMATIONS = {
  fondu: 'Fondu', haut: 'Monte', bas: 'Descend', gauche: 'Vers la gauche', droite: 'Vers la droite',
  zoom: 'Zoom', dezoom: 'Dézoom', rebond: 'Rebond', tourne: 'Tourne', chute: 'Chute', secousse: 'Secousse',
};
export const ANIMATIONS_TEXTE = { machine: 'Machine à écrire', ...ANIMATIONS };
export const BOUCLES = { battement: 'Battement', balance: 'Balancement', flotte: 'Flottement', clignote: 'Clignote', tourne: 'Rotation', vibre: 'Vibration' };

// u va de 0 (absent) à 1 (en place)
function poser(nom, u, r) {
  const e = 1 - (1 - u) ** 3, m = 1 - e;
  switch (nom) {
    case 'fondu': r.opacite *= u; break;
    case 'haut': r.y += m * 0.35; r.opacite *= Math.min(1, u * 2); break;
    case 'bas': r.y -= m * 0.35; r.opacite *= Math.min(1, u * 2); break;
    case 'gauche': r.x += m; break;
    case 'droite': r.x -= m; break;
    case 'zoom': r.echelle *= 0.3 + 0.7 * e; r.opacite *= Math.min(1, u * 2); break;
    case 'dezoom': r.echelle *= 1 + m; r.opacite *= Math.min(1, u * 2); break;
    case 'rebond': r.echelle *= u >= 1 ? 1 : Math.max(0, 1 - Math.cos(u * 14) * Math.exp(-u * 6)); break;
    case 'tourne': r.rot -= m * 180; r.echelle *= 0.2 + 0.8 * e; r.opacite *= Math.min(1, u * 2); break;
    case 'chute': r.y -= (1 - Math.min(1, u * 1.4) ** 2) * 0.8; r.rot += Math.sin(u * 12) * (1 - u) * 6; break;
    case 'secousse': r.x += Math.sin(u * 40) * (1 - u) * 0.05; r.opacite *= Math.min(1, u * 5); break;
    case 'machine': r.lettres = Math.min(r.lettres, u); break;
  }
}
/** Position finale d'un clip visuel à `t` secondes de son début, animations comprises. */
export function apparence(c, t) {
  const d = dureeClip(c), r = { ...etatA(c, t), lettres: 1 };
  if (c.animE && t < c.animE.duree) poser(c.animE.nom, borner(t / c.animE.duree, 0, 1), r);
  if (c.animS && t > d - c.animS.duree) poser(c.animS.nom, borner((d - t) / c.animS.duree, 0, 1), r);
  if (c.animB) {
    const w = (t * 2 * Math.PI) / c.animB.duree;
    switch (c.animB.nom) {
      case 'battement': r.echelle *= 1 + 0.08 * Math.max(0, Math.sin(w)); break;
      case 'balance': r.rot += Math.sin(w) * 8; break;
      case 'flotte': r.y += Math.sin(w) * 0.02; break;
      case 'clignote': r.opacite *= Math.sin(w) > -0.3 ? 1 : 0.1; break;
      case 'tourne': r.rot += (t / c.animB.duree) * 360; break;
      case 'vibre': r.x += Math.sin(t * 71) * 0.006; r.y += Math.cos(t * 83) * 0.006; break;
    }
  }
  return r;
}

// ---------- Format de sortie ----------
export const FORMATS = { original: 'Comme filmé', '9:16': 'TikTok', '16:9': 'YouTube', '1:1': 'Carré', '4:5': 'Instagram', '4:3': 'Classique', '21:9': 'Cinéma' };
export function rapport(p, medias) {
  if (p.format !== 'original') { const [l, h] = p.format.split(':').map(Number); return l / h; }
  const m = [...p.principale, ...p.calques].map((c) => medias.get(c.media)).find((x) => x?.largeur);
  return m ? m.largeur / m.hauteur : 9 / 16;
}
/** Dimensions pour un petit côté donné (2160 = 4K), grand côté limité à 3840 en 4K. Toujours paires. */
export function dimensions(r, petit) {
  const max = Math.round((petit * 16) / 9);
  let l = r >= 1 ? petit * r : petit, h = r >= 1 ? petit : petit / r;
  const k = Math.min(1, max / Math.max(l, h));
  const pair = (v) => Math.max(2, Math.round((v * k) / 2) * 2);
  return [pair(l), pair(h)];
}
/** Débit conseillé en bit/s. */
export function debit(l, h, ips, qualite = 1, codec = 'avc') {
  const base = l * h * 0.11 * 30 * (ips / 30) ** 0.6;
  return Math.round(base * qualite * ({ avc: 1, hevc: 0.7, av1: 0.6, vp9: 0.75 }[codec] ?? 1));
}

// ---------- Sous-titres ----------
/** Regroupe des mots horodatés en lignes courtes. */
export function grouperMots(mots, maxMots = 4, maxDuree = 2.2) {
  const groupes = []; let g = [];
  const clore = () => { if (g.length) groupes.push(g); g = []; };
  for (const [i, m] of mots.entries()) {
    if (g.length && (m.t0 - g.at(-1).t1 > 0.6 || m.t1 - g[0].t0 > maxDuree)) clore();
    g.push(m);
    const orphelin = g.length === maxMots && /[.,!?…]$/.test(mots[i + 1]?.m ?? ''); // ne laisse pas « toi. » seul sur sa ligne
    if ((g.length >= maxMots && !orphelin) || /[.!?…]$/.test(m.m)) clore();
  }
  clore();
  return groupes.map((x, i) => {
    const suivant = groupes[i + 1]?.[0].t0 ?? Infinity;
    return { t0: x[0].t0, t1: Math.max(x[0].t0 + 0.1, Math.min(suivant, Math.max(x.at(-1).t1, x[0].t0 + 0.4))), mots: x };
  });
}
export function versSrt(clips) {
  const h = (t) => { const ms = Math.round(t * 1000), p = (v, n = 2) => String(Math.floor(v)).padStart(n, '0'); return `${p(ms / 3600000)}:${p((ms / 60000) % 60)}:${p((ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  return [...clips].sort((a, b) => a.debut - b.debut).map((c, i) => `${i + 1}\n${h(c.debut)} --> ${h(finClip(c))}\n${c.texte}\n`).join('\n');
}
export const duree = (t) => { const s = Math.max(0, t), m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
