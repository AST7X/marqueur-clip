// Dessin des textes, titres, sous-titres et autocollants.
export const POLICES = {
  'Gabarito': 'Gabarito', 'Poppins': 'Poppins', 'Anton': 'Anton', 'Bebas Neue': 'Bebas', 'Bangers': 'Bangers', 'Playfair': 'Playfair',
  'Pacifico': 'Pacifico', 'Permanent Marker': 'Marqueur', 'Press Start': 'Pixel',
};
export const TEXTE_BASE = {
  texte: 'Ton texte', police: 'Poppins', taille: 0.11, couleur: '#ffffff', contour: '#000000', epaisseur: 0, ombre: 0.4,
  boite: null, aligne: 'center', espacement: 0, interligne: 1.15, majuscules: false, surligne: '#ffc247',
};
export const STYLES_TEXTE = {
  simple: { nom: 'Simple', s: {} },
  contour: { nom: 'Contour', s: { police: 'Anton', epaisseur: 0.14, ombre: 0 } },
  tiktok: { nom: 'Étiquette', s: { couleur: '#1b1016', boite: '#ffffff', ombre: 0 } },
  jaune: { nom: 'Impact jaune', s: { police: 'Anton', couleur: '#ffd83d', epaisseur: 0.14, majuscules: true } },
  bd: { nom: 'BD', s: { police: 'Bangers', couleur: '#ff5a4f', contour: '#ffffff', epaisseur: 0.16, espacement: 0.03 } },
  neon: { nom: 'Néon', s: { police: 'Pacifico', couleur: '#fff0fb', contour: '#ff3fb4', epaisseur: 0.03, ombre: 1.6, ombreCouleur: '#ff3fb4' } },
  elegant: { nom: 'Élégant', s: { police: 'Playfair', ombre: 0.3 } },
  affiche: { nom: 'Affiche', s: { police: 'Bebas Neue', taille: 0.18, espacement: 0.06, majuscules: true } },
  jeu: { nom: 'Jeu vidéo', s: { police: 'Press Start', taille: 0.065, couleur: '#7dffb2', contour: '#123324', epaisseur: 0.2, ombre: 0 } },
  feutre: { nom: 'Feutre', s: { police: 'Permanent Marker', couleur: '#ffffff' } },
};
export const chargerPolices = () => Promise.all(Object.keys(POLICES).map((p) => document.fonts.load(`40px "${p}"`, 'Aé')));

const dynamique = new Set(['id', 'debut', 'x', 'y', 'echelle', 'rot', 'opacite', 'cles', 'de', 'a', 'vitesse', 'reglages', 'effets', 'filtre', 'mots', 'masque', 'animE', 'animS', 'animB']);
export function cleTexte(c, petit, large, lettres, actif) {
  const s = JSON.stringify(c, (k, v) => (dynamique.has(k) ? undefined : v));
  return `${s}|${petit}|${large}|${Math.round(lettres * [...c.texte].length)}|${actif}`;
}

export function dessinerTexte(c, petit, large, haut, lettres, actif, toile = document.createElement('canvas')) {
  const x = toile.getContext('2d'), corps = Math.max(4, c.taille * petit);
  const police = `${corps}px "${c.police}", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  const preparer = () => { x.font = police; x.textBaseline = 'middle'; x.textAlign = 'left'; if ('letterSpacing' in x) x.letterSpacing = `${corps * c.espacement}px`; x.lineJoin = 'round'; };
  preparer();
  const brut = c.majuscules ? c.texte.toLocaleUpperCase('fr') : c.texte, max = large * 0.92;
  // Retour à la ligne automatique ; chaque mot garde son numéro pour le surlignage des sous-titres.
  const lignes = []; let numero = 0;
  for (const para of brut.split('\n')) {
    let l = [], w = 0; const esp = x.measureText(' ').width;
    for (const mot of para.split(' ')) {
      const lm = x.measureText(mot).width;
      if (l.length && w + esp + lm > max) { lignes.push({ mots: l, w }); l = []; w = 0; }
      const xm = l.length ? w + esp : 0;
      l.push({ mot, x: xm, w: lm, n: mot ? numero++ : -1 }); w = xm + lm;
    }
    lignes.push({ mots: l, w });
  }
  const marge = Math.ceil(corps * (0.35 + c.epaisseur + Math.min(1, c.ombre ?? 0) * 0.35)), pas = corps * c.interligne;
  const W = Math.max(...lignes.map((l) => l.w)), H = pas * lignes.length;
  toile.width = Math.min(8192, Math.ceil(W + marge * 2)); toile.height = Math.min(8192, Math.ceil(H + marge * 2));
  preparer();
  let reste = lettres >= 1 ? Infinity : Math.round(lettres * [...c.texte].length);
  const dec = (l) => marge + (c.aligne === 'left' ? 0 : c.aligne === 'right' ? W - l.w : (W - l.w) / 2);
  if (c.boite) {
    x.fillStyle = c.boite;
    lignes.forEach((l, i) => { if (l.w && reste) { x.beginPath(); x.roundRect(dec(l) - corps * 0.26, marge + i * pas - corps * 0.03, l.w + corps * 0.52, pas + corps * 0.06, corps * 0.2); x.fill(); } });
  }
  const ecrire = (fn) => { let r = reste; lignes.forEach((l, i) => { for (const m of l.mots) { if (r <= 0) return; const s = r === Infinity ? m.mot : [...m.mot].slice(0, r).join(''); r -= [...m.mot].length + 1; fn(s, dec(l) + m.x, marge + (i + 0.5) * pas, m); } }); };
  if (c.ombre) { x.shadowColor = c.ombreCouleur ?? 'rgba(0,0,0,.75)'; x.shadowBlur = corps * 0.22 * c.ombre; x.shadowOffsetY = c.ombreCouleur ? 0 : corps * 0.05; }
  if (c.epaisseur) { x.strokeStyle = c.contour; x.lineWidth = corps * c.epaisseur * 1.6; ecrire((s, a, b) => x.strokeText(s, a, b)); if (!c.ombreCouleur) x.shadowColor = 'transparent'; }
  ecrire((s, a, b, m) => { x.fillStyle = m.n === actif && c.mots ? c.surligne : c.couleur; x.fillText(s, a, b); });
  x.shadowColor = 'transparent';
  return toile;
}
