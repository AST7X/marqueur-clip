// Modèle du montage : calculs purs (durées, vitesses, images clés, animations), sans navigateur.
// Un clip va de `de` à `a` (secondes dans le fichier source) ; `debut` est sa place sur la frise
// (calculée pour la piste principale, libre pour les autres pistes).

let compteur = 0;
export const nouvelId = () => `${Date.now().toString(36)}${(compteur++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
export const borner = (v, min, max) => Math.min(max, Math.max(min, v));
const lisse = (x) => x * x * (3 - 2 * x);

export const REGLAGES_NEUTRES = {
  exposition: 0, contraste: 0, saturation: 0, temperature: 0, teinte: 0,
  lumieres: 0, ombres: 0, nettete: 0, delave: 0, vignette: 0, grain: 0, flou: 0, peau: 0, bruit: 0,
};

export const nouveauProjet = (nom = 'Mon montage') => ({
  id: nouvelId(), nom, format: 'original', fond: { type: 'couleur', couleur: '#000000' }, finition: 0,
  principale: [], calques: [], sons: [], modifie: Date.now(),
});

export const nouveauClip = (genre, plus = {}) => ({
  id: nouvelId(), genre, debut: 0, de: 0, a: 3, vitesse: 1, courbe: null, garderTon: true, fluide: false,
  volume: 1, fonduE: 0, fonduS: 0, voix: 'aucune', debruiter: false, clarifier: false,
  x: 0, y: 0, echelle: 1, rot: 0, opacite: 1, miroirH: false, miroirV: false,
  recadrage: { g: 0, d: 0, h: 0, b: 0 }, melange: 'normal', masque: null,
  reglages: { ...REGLAGES_NEUTRES }, filtre: null, effets: [], fondVert: null, detourage: false,
  animE: null, animS: null, animB: null, cles: [], transition: null, flouMouv: null, etalon: null, rendu: null, stab: 0, ...plus,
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

/** Finesse du calcul d'une courbe : un ralenti court dans un long clip doit rester précis. */
const pasDe = (L) => Math.max(200, Math.min(6000, Math.ceil(L / 0.02)));
const tables = new WeakMap();
/** Temps de frise cumulé à chaque fraction du clip source, pour une courbe de vitesse. */
function table(clip) {
  const cle = `${clip.de}|${clip.a}|${JSON.stringify(clip.courbe)}`;
  const connue = tables.get(clip);
  if (connue?.cle === cle) return connue;
  const L = clip.a - clip.de, pts = clip.courbe, PAS = pasDe(L), temps = new Float64Array(PAS + 1);
  const v = (s) => {
    let i = 0;
    while (i < pts.length - 2 && s > pts[i + 1][0]) i++;
    const [s0, v0] = pts[i], [s1, v1] = pts[i + 1];
    return v0 * (v1 / v0) ** borner((s - s0) / (s1 - s0 || 1), 0, 1);
  };
  for (let i = 0; i < PAS; i++) temps[i + 1] = temps[i] + L / PAS / v((i + 0.5) / PAS);
  const r = { cle, temps, PAS, v0: v(0), v1: v(1) };
  tables.set(clip, r);
  return r;
}

export const dureeClip = (c) => (c.courbe ? table(c).temps.at(-1) : (c.a - c.de) / c.vitesse);

/** Temps source affiché à `t` secondes après le début du clip (prolongé au-delà des bords). */
export function tempsSource(c, t) {
  if (!c.courbe) return c.de + t * c.vitesse;
  const { temps, PAS, v0, v1 } = table(c), fin = temps[PAS];
  if (t <= 0) return c.de + t * v0;
  if (t >= fin) return c.a + (t - fin) * v1;
  let bas = 0, haut = PAS;
  while (haut - bas > 1) { const m = (bas + haut) >> 1; if (temps[m] <= t) bas = m; else haut = m; }
  return c.de + ((bas + (t - temps[bas]) / (temps[haut] - temps[bas])) / PAS) * (c.a - c.de);
}

/** Instant du clip (secondes après son début) où l'on voit le temps source s. */
export function tempsFrise(c, s) {
  if (!c.courbe) return (s - c.de) / c.vitesse; const { temps, PAS, v0, v1 } = table(c), x = ((s - c.de) / (c.a - c.de)) * PAS; if (x <= 0) return (s - c.de) / v0; if (x >= PAS) return temps[PAS] + (s - c.a) / v1;
  const i = Math.floor(x); return temps[i] + (x - i) * (temps[i + 1] - temps[i]);
}

export const vitesseA = (c, t) => (c.courbe ? (tempsSource(c, t + 0.01) - tempsSource(c, t - 0.01)) / 0.02 : c.vitesse);

// ---------- Disposition ----------
/** Recalcule le début de chaque clip de la piste principale (ils s'enchaînent sans trou). */
/** Change la forme de la vidéo. Une forme choisie est toujours remplie : pas de barres unies sur les côtés, sauf si on les demande ensuite. */
export function changerFormat(p, format) {
  p.format = format; if (format === 'original') { if (!p.fond.choisi) p.fond.type = 'couleur'; } else if (p.fond.type === 'couleur') Object.assign(p.fond, { type: 'remplir', choisi: false });
}
// ---------- Facecam ----------
/** Place de la caméra du joueur et du jeu dans une image L × H, en points (coin en haut à gauche). La caméra prend toute la largeur, au-dessus ou au-dessous du jeu, ou se pose sur le jeu. Dans une vidéo large, rien ne change : renvoie null. */
export function placesCamera(k, L, H) {
  if (!k || L > H * 1.05) return null; const h = Math.round(H * k.part);
  if (k.place === 'dessus') { const a = Math.min(h, Math.round(L * 0.9 / k.forme)), l = Math.round(a * k.forme); return { camera: { x: Math.round((L - l) / 2), y: Math.round(H * 0.075), l, h: a }, jeu: { x: 0, y: 0, l: L, h: H } }; }
  const bas = k.place === 'bas'; return { camera: { x: 0, y: bas ? H - h : 0, l: L, h }, jeu: { x: 0, y: bas ? 0 : h, l: L, h: H - h } };
}
/** Morceau de la vidéo (en fractions) qui remplit une place de proportions a : pris dans le cadre de la caméra, autour du visage. L, H : taille de la vidéo. */
export function morceauCamera(k, a, L, H) {
  const b = 0.007, x = k.x + k.l * b, y = k.y + k.h * b, l = k.l * (1 - 2 * b), h = k.h * (1 - 2 * b), w = Math.min(l * L, h * H * a) / (k.zoom || 1) / L, t = (w * L) / a / H; // sans le liseré du cadre
  return { x: borner(k.vx - w / 2, x, x + l - w), y: borner(k.vy + k.h * 0.06 - t / 2, y, y + h - t), l: w, h: t };
}
/** Réglage facecam d'un clip d'après la caméra trouvée dans sa vidéo (L × H points) : la taille qui montre la caméra en entier, et le jeu décalé pour ne pas la revoir en dessous. */
export function reglageCamera(q, L, H, place = 'haut') {
  const forme = (q.l * L) / (q.h * H), k = { x: q.x, y: q.y, l: q.l, h: q.h, vx: q.vx ?? q.x + q.l / 2, vy: q.vy ?? q.y + q.h * 0.45, forme, place, zoom: 1, decal: 0, part: borner(9 / 16 / forme, 0.26, 0.42) }; if (place === 'dessus') { k.part = 0.24; return k; }
  const vu = Math.min(1, ((9 / 16 / (1 - k.part)) * H) / L), cote = q.x + q.l / 2 < 0.5 ? 1 : -1, cache = cote > 0 ? q.x + q.l - (1 - vu) / 2 : (1 + vu) / 2 - q.x; if (cache > 0) k.decal = -cote * Math.min(cache / vu, 0.2, (1 - vu) / 2 / vu); return k;
}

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
    const cle = (temps) => ({ t: temps, e: c.cles.findLast((q) => q.t <= local)?.e, x: au.x, y: au.y, echelle: au.echelle, rot: au.rot, opacite: au.opacite });
    droite.cles = [cle(0), ...c.cles.filter((q) => q.t > local).map((q) => ({ ...q, t: q.t - local }))];
    c.cles = [...c.cles.filter((q) => q.t < local), cle(local)];
  }
  if (c.volumes?.length) {
    const v = volumeA({ ...c, volume: 1 }, local);
    droite.volumes = [{ t: 0, v }, ...c.volumes.filter((q) => q.t > local).map((q) => ({ t: q.t - local, v: q.v }))]; c.volumes = [...c.volumes.filter((q) => q.t < local), { t: local, v }];
  }
  if (c.masque?.cles) { droite.masque.cles = droite.masque.cles.map((k) => ({ ...k, t: k.t - local })).filter((k, i, l) => k.t >= 0 || l[i + 1]?.t > 0); c.masque.cles = c.masque.cles.filter((k, i, l) => k.t <= local || l[i - 1]?.t < local); }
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
/** Allures du mouvement entre deux images clés : nom affiché. */
export const ALLURES = { doux: 'Douce', lineaire: 'Constante', entree: 'Démarre lentement', sortie: 'Freine', vive: 'Très vive', depasse: 'Dépasse', rebond: 'Rebondit', elastique: 'Élastique', saut: 'D’un coup' };
export function allure(nom, u) {
  switch (nom) {
    case 'lineaire': return u;
    case 'entree': return u ** 3;
    case 'sortie': return 1 - (1 - u) ** 3;
    case 'vive': return u < 0.5 ? 16 * u ** 5 : 1 - (2 - 2 * u) ** 5 / 2;
    case 'depasse': return 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2;
    case 'rebond': { const n = 7.5625; if (u < 1 / 2.75) return n * u * u; if (u < 2 / 2.75) return n * (u -= 1.5 / 2.75) * u + 0.75; if (u < 2.5 / 2.75) return n * (u -= 2.25 / 2.75) * u + 0.9375; return n * (u -= 2.625 / 2.75) * u + 0.984375; }
    case 'elastique': return u <= 0 ? 0 : u >= 1 ? 1 : 1 + 2 ** (-10 * u) * Math.sin((u * 10 - 0.75) * ((2 * Math.PI) / 3));
    case 'saut': return u >= 1 ? 1 : 0;
    default: return lisse(u);
  }
}
/** Volume d'un clip à t secondes de son début (points de volume compris, sans les fondus). */
export function volumeA(c, t) {
  const l = c.volumes; if (!l?.length) return c.volume;
  let i = l.findIndex((q) => q.t > t); if (i === 0) return c.volume * l[0].v; if (i < 0) return c.volume * l.at(-1).v;
  const a = l[i - 1], b = l[i]; return c.volume * (a.v + (b.v - a.v) * ((t - a.t) / (b.t - a.t || 1)));
}
export function etatA(c, t) {
  const e = { x: c.x, y: c.y, echelle: c.echelle, rot: c.rot, opacite: c.opacite };
  const k = c.cles;
  if (!k.length) return e;
  let i = k.findIndex((q) => q.t > t);
  if (i === 0) i = 1;
  if (i < 0 || k.length === 1) { for (const n of PROPS_CLES) e[n] = k.at(-1)[n]; if (i < 0) return e; }
  const a = k[i - 1], b = k[i] ?? a, u = allure(a.e, borner((t - a.t) / (b.t - a.t || 1), 0, 1));
  for (const n of PROPS_CLES) e[n] = a[n] + (b[n] - a[n]) * u;
  return e;
}
/** Masque à t secondes : fixe, ou en mouvement quand il suit un objet. */
export function masqueA(m, t) {
  const k = m?.cles; if (!k?.length) return m;
  let i = k.findIndex((q) => q.t > t); if (i === 0) i = 1; if (i < 0) i = k.length - 1;
  const a = k[i - 1] ?? k[0], b = k[i], u = borner((t - a.t) / (b.t - a.t || 1), 0, 1), v = (n) => a[n] + (b[n] - a[n]) * u;
  return { ...m, x: m.x + v('x'), y: m.y + v('y'), l: m.l * v('echelle'), h: m.h * v('echelle') };
}
export const TOLERANCE_CLE = 0.05;
/** Change une propriété ; si le clip a des images clés, l'enregistre à l'instant t. */
export function regler(c, valeurs, t) {
  if (!c.cles.length) return Object.assign(c, valeurs);
  if (c.suivi) { // mouvement suivi : on décale tout le trajet au lieu de casser un seul point
    const e = etatA(c, t); for (const [n, v] of Object.entries(valeurs)) for (const k of c.cles) k[n] = n === 'echelle' ? (k[n] * v) / (e[n] || 1) : k[n] + v - e[n];
    return c;
  }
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

// Animations du clip entier. Celles de ANIMATIONS_LETTRES bougent chaque lettre, mot ou ligne (voir texte.js).
export const ANIMATIONS = {
  fondu: 'Fondu', haut: 'Monte', bas: 'Descend', gauche: 'Vers la gauche', droite: 'Vers la droite', zoom: 'Zoom', dezoom: 'Dézoom', flou: 'Flou',
  rebond: 'Rebond', elastique: 'Élastique', tourne: 'Tourne', spirale: 'Spirale', chute: 'Chute', pendule: 'Pendule', secousse: 'Secousse', volet: 'Volet', voletH: 'Volet vertical',
  retourne: 'Retournement', retourneV: 'Bascule', etire: 'Étirement', ecrase: 'Écrasement', fouette: 'Fouetté', zoomflou: 'Zoom flou', clignote: 'Clignotement', carte: 'Lancé de carte',
};
export const ANIMATIONS_LETTRES = {
  machine: 'Machine à écrire', motparmot: 'Mot par mot', lignes: 'Ligne par ligne', leve: 'Lettres montantes', tombe: 'Lettres qui tombent', bond: 'Lettres élastiques', glisse: 'Glissade', tournel: 'Lettres tournantes',
  eclate: 'Rassemblement', etirel: 'Lettres étirées', pivote: 'Pivot 3D', code: 'Décodage', impact: 'Impact par mot', neon: 'Allumage néon', ecarte: 'Resserrement', vaguel: 'Vague', hasard: 'Au hasard',
};
export const ANIMATIONS_TEXTE = { ...ANIMATIONS_LETTRES, ...ANIMATIONS };
export const BOUCLES = { battement: 'Battement', balance: 'Balancement', flotte: 'Flottement', clignote: 'Clignote', tourne: 'Rotation', vibre: 'Vibration', respire: 'Respiration', derive: 'Dérive', coeur: 'Cœur qui bat', swing: 'Swing', toupie: 'Toupie 3D', zoomlent: 'Zoom lent' };
export const BOUCLES_LETTRES = { ondule: 'Ondulation', saute: 'Saut des lettres', arcenciel: 'Arc-en-ciel', tremble: 'Tremblement', dandine: 'Dandinement', scintille: 'Scintillement', surligneur: 'Surligneur', karaoke: 'Karaoké' };

const elastique = (u) => (u >= 1 ? 1 : 1 - Math.cos(u * 14) * Math.exp(-u * 6));
// u va de 0 (absent) à 1 (en place)
function poser(nom, u, r) {
  const e = 1 - (1 - u) ** 3, m = 1 - e, vite = Math.min(1, u * 2);
  switch (nom) {
    case 'fondu': r.opacite *= u; break;
    case 'haut': r.y += m * 0.35; r.opacite *= vite; break;
    case 'bas': r.y -= m * 0.35; r.opacite *= vite; break;
    case 'gauche': r.x += m; break;
    case 'droite': r.x -= m; break;
    case 'zoom': r.echelle *= 0.3 + 0.7 * e; r.opacite *= vite; break;
    case 'dezoom': r.echelle *= 1 + m; r.opacite *= vite; break;
    case 'flou': r.flou += m; r.opacite *= vite; break;
    case 'rebond': r.echelle *= u >= 1 ? 1 : Math.max(0, elastique(u)); break;
    case 'elastique': r.x += (1 - elastique(u)) * 0.6; r.opacite *= Math.min(1, u * 6); break;
    case 'tourne': r.rot -= m * 180; r.echelle *= 0.2 + 0.8 * e; r.opacite *= vite; break;
    case 'spirale': r.rot += m * 540; r.echelle *= e; r.x += Math.cos(m * 8) * m * 0.3; r.y += Math.sin(m * 8) * m * 0.2; r.opacite *= vite; break;
    case 'chute': r.y -= (1 - Math.min(1, u * 1.4) ** 2) * 0.8; r.rot += Math.sin(u * 12) * (1 - u) * 6; break;
    case 'pendule': r.rot += Math.cos(u * 11) * (1 - u) ** 1.5 * 40; r.y -= (1 - Math.min(1, u * 3)) * 0.5; r.opacite *= Math.min(1, u * 4); break;
    case 'secousse': r.x += Math.sin(u * 40) * (1 - u) * 0.05; r.opacite *= Math.min(1, u * 5); break;
    case 'volet': r.volet[0] = Math.min(r.volet[0], e); break;
    case 'voletH': r.volet[1] = Math.min(r.volet[1], e); break;
    case 'retourne': r.ex *= Math.max(0.001, Math.sin((e * Math.PI) / 2)); r.opacite *= Math.min(1, u * 4); break;
    case 'retourneV': r.ey *= Math.max(0.001, Math.sin((e * Math.PI) / 2)); r.opacite *= Math.min(1, u * 4); break;
    case 'etire': r.ex *= 1 + m * 2.5; r.ey *= 1 - m * 0.9; r.opacite *= vite; break;
    case 'ecrase': { const k = u >= 1 ? 1 : elastique(u); r.ey *= Math.max(0.02, k); r.ex *= Math.max(0.3, 2 - k); r.opacite *= Math.min(1, u * 6); break; }
    case 'fouette': r.x += m * 1.6; r.flou += m * 0.5; break;
    case 'zoomflou': r.echelle *= 1 + m * 2.2; r.flou += m; r.opacite *= vite; break;
    case 'clignote': r.opacite *= u >= 1 || Math.floor(u * 8) % 2 ? 1 : 0.05; break;
    case 'carte': r.x -= m * 1.2; r.y += m * 0.5; r.rot -= m * 120; break;
  }
}
/** Position finale d'un clip visuel à `t` secondes de son début, animations comprises. */
export function apparence(c, t) {
  const d = dureeClip(c), r = { ...etatA(c, t), flou: 0, ex: 1, ey: 1, volet: [1, 1] };
  if (c.animE && t < c.animE.duree) poser(c.animE.nom, borner(t / c.animE.duree, 0, 1), r);
  if (c.animS && t > d - c.animS.duree) poser(c.animS.nom, borner((d - t) / c.animS.duree, 0, 1), r);
  if (c.animB) {
    const T = c.animB.duree, w = (t * 2 * Math.PI) / T;
    switch (c.animB.nom) {
      case 'battement': r.echelle *= 1 + 0.08 * Math.max(0, Math.sin(w)); break;
      case 'balance': r.rot += Math.sin(w) * 8; break;
      case 'flotte': r.y += Math.sin(w) * 0.02; break;
      case 'clignote': r.opacite *= Math.sin(w) > -0.3 ? 1 : 0.1; break;
      case 'tourne': r.rot += (t / T) * 360; break;
      case 'vibre': r.x += Math.sin(t * 71) * 0.006; r.y += Math.cos(t * 83) * 0.006; break;
      case 'respire': r.echelle *= 1 + 0.05 * Math.sin(w); break;
      case 'derive': r.x += Math.sin(w) * 0.025; r.y += Math.sin(w * 0.73 + 1) * 0.018; r.rot += Math.sin(w * 0.61) * 1.5; break;
      case 'coeur': { const f = (t / T) % 1; r.echelle *= 1 + 0.13 * Math.exp(-(((f - 0.12) / 0.06) ** 2)) + 0.09 * Math.exp(-(((f - 0.34) / 0.07) ** 2)); break; }
      case 'swing': r.rot += Math.sin(w) * 14; r.x += Math.sin(w) * 0.03; break;
      case 'toupie': r.ex *= Math.cos(w) || 0.001; break;
      case 'zoomlent': r.echelle *= 1 + 0.04 * (t / T); break;
    }
  }
  return r;
}
/** État des animations de lettres d'un texte à t, ou null s'il est immobile. */
export function etatLettres(c, t) {
  const d = dureeClip(c), l = (k) => c[k] && c[k].nom in ANIMATIONS_LETTRES, r = {};
  if (l('animE') && t < c.animE.duree) r.e = [c.animE.nom, borner(t / c.animE.duree, 0, 1)];
  if (l('animS') && t > d - c.animS.duree) r.s = [c.animS.nom, borner((d - t) / c.animS.duree, 0, 1)];
  if (c.animB?.nom in BOUCLES_LETTRES) r.b = [c.animB.nom, t / c.animB.duree, borner(t / d, 0, 1)];
  return r.e || r.s || r.b ? r : null;
}

// ---------- Format de sortie ----------
export const FORMATS = { original: 'Comme filmé', '9:16': 'TikTok', '16:9': 'YouTube', '1:1': 'Carré', '4:5': 'Instagram', '4:3': 'Classique', '21:9': 'Cinéma' };
export function rapport(p, medias) {
  if (p.format !== 'original') { const [l, h] = p.format.split(':').map(Number); return l / h; }
  const c = [...p.principale, ...p.calques].find((x) => medias.get(x.media)?.largeur), m = c && medias.get(c.media), r = c?.recadrage?.auto ? c.recadrage : { g: 0, d: 0, h: 0, b: 0 }; // sans les bandes noires coupées
  return m ? (m.largeur * (1 - r.g - r.d)) / (m.hauteur * (1 - r.h - r.b)) : 9 / 16;
}
/** Dimensions pour un petit côté donné (2160 = 4K), grand côté limité à 3840 en 4K. Toujours paires. */
export function dimensions(r, petit) {
  const max = Math.round((petit * 16) / 9);
  let l = r >= 1 ? petit * r : petit, h = r >= 1 ? petit : petit / r;
  const k = Math.min(1, max / Math.max(l, h));
  const pair = (v) => Math.max(2, Math.round((v * k) / 2) * 2);
  return [pair(l), pair(h)];
}
/** Débit conseillé en bit/s. matieres : l'image est pleine d'herbe, de feuilles et de tissu, qui font des carrés si le fichier est trop léger. */
export function debit(l, h, ips, qualite = 1, codec = 'avc', matieres = false) {
  const base = l * h * 0.11 * 30 * (ips / 30) ** 0.6 * (!matieres ? 1 : l * h > 4e6 ? 1.5 : 2);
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
/** Lit un fichier .srt ou .vtt : [{ t0, t1, texte }]. */
export function lireSrt(texte) {
  const h = (s) => { const p = s.trim().replace(',', '.').split(':').map(Number); return p.reduce((a, v) => a * 60 + v, 0); };
  return texte.replace(/\r/g, '').split(/\n\s*\n/).map((bloc) => {
    const l = bloc.split('\n'), i = l.findIndex((x) => x.includes('-->')); if (i < 0) return null;
    const [a, b] = l[i].split('-->'), t0 = h(a), t1 = h(b.trim().split(/\s/)[0]), t = l.slice(i + 1).join('\n').replace(/<[^>]+>|\{[^}]+\}/g, '').trim();
    return t && t1 > t0 ? { t0, t1, texte: t } : null;
  }).filter(Boolean);
}
export const duree = (t) => { const s = Math.max(0, t), m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
