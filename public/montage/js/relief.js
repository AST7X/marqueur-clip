// Relief d'un clip : distance de chaque point, mesurée plusieurs fois par seconde, et zones fixes de l'affichage du jeu (carte, vie, armes).
import { medias, garder, garderPartiel, lirePartiels, oublierPartiels } from './medias.js';
import { parcourir, Arret } from './analyse.js';
import { borner } from './projet.js';
import { correspondances, ajusterSol } from './sol.js';
import { suivreArbres } from './arbres.js';

const COTE = 518, GARDE = 320, REPERE = 256; // image donnée au réseau, relief gardé, petite image qui sert à recaler le relief sur le mouvement
let ouvrier, numero = 0; const attentes = new Map();
function mesurer(pixels, l, h) {
  if (!ouvrier) {
    ouvrier = new Worker(new URL('./relief-ouvrier.js', import.meta.url), { type: 'module' });
    const tout = (e) => { for (const [, non] of attentes.values()) non(e); attentes.clear(); };
    ouvrier.onmessage = ({ data: { n, d, erreur } }) => { const [oui, non] = attentes.get(n) ?? []; attentes.delete(n); if (erreur) non?.(new Error(erreur)); else oui?.(d); };
    ouvrier.onerror = () => { ouvrier = null; tout(new Error('L’outil de relief n’a pas pu démarrer.')); };
  }
  return new Promise((oui, non) => { attentes.set(++numero, [oui, non]); ouvrier.postMessage({ n: numero, pixels, l, h }, [pixels.buffer]); });
}
/** Libère la mémoire du réseau : il pèse lourd sur un téléphone. */
export function fermerRelief() { ouvrier?.terminate(); ouvrier = null; for (const [, non] of attentes.values()) non(new Error('Arrêté')); attentes.clear(); }

/** Agrandit ou réduit une grille de nombres. */
export function reduire(d, l, h, L, H) {
  const r = new Float32Array(L * H), kx = l / L, ky = h / H;
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    let s = 0; for (const oy of [0.25, 0.75]) for (const ox of [0.25, 0.75]) {
      const X = borner((x + ox) * kx - 0.5, 0, l - 1), Y = borner((y + oy) * ky - 0.5, 0, h - 1), i = Math.min(l - 2, X | 0), j = Math.min(h - 2, Y | 0), u = X - i, v = Y - j, o = j * l + i;
      s += (d[o] * (1 - u) + d[o + 1] * u) * (1 - v) + (d[o + l] * (1 - u) + d[o + l + 1] * u) * v;
    } r[y * L + x] = s / 4;
  }
  return r;
}
const elargir = (b, l, h, r, max = true) => { // disque approché par deux passages
  const f = max ? Math.max : Math.min; let a = b;
  for (const [dx, dy] of [[1, 0], [0, 1]]) { const c = new Uint8Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { let v = a[y * l + x]; for (let k = -r; k <= r; k++) { const X = x + dx * k, Y = y + dy * k; if (X >= 0 && Y >= 0 && X < l && Y < h) v = f(v, a[Y * l + X]); } c[y * l + x] = v; } a = c; }
  return a;
};
/** Zones de l'image dont les contours ne bougent jamais : c'est l'affichage du jeu. Renvoie un masque 0-255, ou null. */
export function zonesFixes(vues, l, h) {
  if (vues.length < 6) return null; const n = vues.length, m = n >> 1, b = new Uint8Array(l * h), vx = new Float32Array(n), vy = new Float32Array(n); let mouvement = 0;
  for (let i = 0; i < l * h; i += 7) { let a = 1, z = 0; for (const v of vues) { a = Math.min(a, v[i]); z = Math.max(z, v[i]); } mouvement += z - a; } if (mouvement / (l * h / 7) < 0.12) return null; // plan fixe : impossible de savoir
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < l - 1; x++) { const o = y * l + x; for (let k = 0; k < n; k++) { const v = vues[k]; vx[k] = v[o + 1] - v[o]; vy[k] = v[o + l] - v[o]; } vx.sort(); vy.sort(); if (Math.hypot(vx[m], vy[m]) > 0.035) b[o] = 1; }
  const f = elargir(elargir(b, l, h, 5), l, h, 5, false), vu = new Uint8Array(l * h), r = new Uint8Array(l * h), pile = [];
  const remplir = (d, test) => { pile.length = 0; pile.push(d); vu[d] = 1; const z = []; while (pile.length) { const o = pile.pop(), x = o % l; z.push(o); for (const q of [x > 0 ? o - 1 : -1, x < l - 1 ? o + 1 : -1, o - l, o + l]) if (q >= 0 && q < l * h && !vu[q] && test(q)) { vu[q] = 1; pile.push(q); } } return z; };
  for (let i = 0; i < l * h; i++) if (f[i] && !vu[i]) { const z = remplir(i, (q) => f[q]); if (z.length > 14) for (const o of z) r[o] = 1; }
  vu.fill(0); for (let i = 0; i < l * h; i++) { const x = i % l; if ((x && x < l - 1 && i >= l && i < l * (h - 1)) || r[i] || vu[i]) continue; remplir(i, (q) => !r[q]); }
  const g = new Uint8Array(l * h); let part = 0; for (let i = 0; i < l * h; i++) if (r[i] || !vu[i]) { g[i] = 1; part++; } // l'intérieur des cadres compte aussi
  if (!part || part / (l * h) > 0.4) return null;
  let a = Float32Array.from(elargir(g, l, h, 2)); for (const [dx, dy] of [[1, 0], [0, 1], [1, 0], [0, 1]]) { const c = new Float32Array(l * h); for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) { let s = 0; for (let k = -1; k <= 1; k++) s += a[borner(y + dy * k, 0, h - 1) * l + borner(x + dx * k, 0, l - 1)]; c[y * l + x] = s / 3; } a = c; }
  return Uint8Array.from(a, (v) => v * 255);
}

/** Passages du clip dont le relief n'a pas encore été mesuré. */
export function reliefManquant(m, de, a) {
  if (m.genre === 'image') return m.reliefs?.length ? [] : [[0, 0]];
  let l = [[Math.max(0, de), Math.min(m.duree, a)]]; for (const z of m.reliefs ?? []) l = l.flatMap(([x, y]) => (z.a <= x || z.de >= y ? [[x, y]] : [[x, z.de], [z.a, y]])); const vu = (m.reliefs ?? []).some((z) => z.a > de && z.de < a); return l.filter(([x, y]) => y - x > (vu ? 0.12 : 0)); // un bout de moins de 0,12 s se passe de mesure s'il touche un passage déjà mesuré
}
let occupe = () => false;
/** Le calcul laisse la place à la lecture : f() dit si le montage est en train de jouer. */
export const laisserPasser = (f) => { occupe = f; };
const dodo = (ms) => new Promise((r) => setTimeout(r, ms)), libre = async (signal) => { while (occupe() && !signal?.aborted) await dodo(250); if (signal?.aborted) throw new Arret('Arrêté'); };
const visible = () => (document.hidden ? new Promise((ok) => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); ok(); } }; document.addEventListener('visibilitychange', f); }) : null);
/** Se résout si, au retour dans l'appli, le calcul n'avance plus. fait() compte les étapes finies. */
const bloqueAuRetour = (fait, signal) => new Promise((ok) => { document.addEventListener('visibilitychange', async () => { if (document.hidden) return; const n = fait(); await dodo(2500); if (!document.hidden && !occupe() && fait() === n) ok(); }, { signal }); });
/** Mesure le relief d'un passage et le garde avec le fichier. suivi(0 à 1). Une analyse arrêtée en route reprend où elle en était. */
export async function mesurerRelief(m, de, a, suivi, signal) {
  const manque = reliefManquant(m, de, a), total = manque.reduce((s, [x, y]) => s + Math.max(0.5, y - x), 0), commences = manque.length ? await lirePartiels(m) : []; let fait = 0; m.reliefs ??= [];
  for (const [x, y] of manque) {
    const debut = commences.find((p) => p.J && p.de <= x + 0.01 && p.a >= y - 0.01), [u, v] = debut ? [debut.de, debut.a] : m.genre === 'image' ? [0, 0] : [Math.max(0, x - 0.15), Math.min(m.duree, y + 0.15)];
    const z = await passage(m, u, v, debut && commences.filter((p) => p.id === debut.id || p.id.startsWith(`${debut.id}~`)), (q) => suivi?.((fait + q * Math.max(0.5, y - x)) / total), signal); m.reliefs.push(z); fait += Math.max(0.5, y - x);
  }
  if (manque.length) { await garder(m); await oublierPartiels(m); } return m.reliefs;
}
/** Première partie, courte : les images utiles du passage, le mouvement du sol, les changements de plan et l'affichage du jeu. Le reste du calcul n'a plus besoin de la vidéo. */
async function relever(m, de, a, [L, H, rl, rh, toile], suivi, signal) {
  const asp = m.largeur / m.hauteur, ips = borner(360 / Math.max(0.1, a - de), 3, 8), n0 = Math.max(1, Math.ceil((a - de) * ips)), g = toile(L, H), petit = toile(rl, rh), vue = toile(asp >= 1 ? 480 : Math.round(480 * asp), asp >= 1 ? Math.round(480 / asp) : 480), { width: vl, height: vh } = vue.canvas;
  const pasVue = Math.max(1, Math.floor(n0 / 20)), vues = [], T = [], J = [], coupes = [], TS = [], PS = []; let avant = null, passe = null, prochaine = -Infinity;
  await parcourir(m, de, a, COTE, async (gris, t, c) => {
    await libre(signal); const x = correspondances(gris, passe); passe = x.p; TS.push(t); PS.push(x.P); suivi(borner((t - de) / Math.max(0.01, a - de), 0, 1));
    if (t < prochaine - 0.004) return; prochaine = Math.max(Number.isFinite(prochaine) ? prochaine + 1 / ips : t + 1 / ips, t + 0.5 / ips);
    g.drawImage(c, 0, 0, L, H); petit.drawImage(c, 0, 0, rl, rh); const i = petit.getImageData(0, 0, rl, rh).data;
    if (T.length % pasVue === 0) { vue.drawImage(c, 0, 0, vl, vh); const v = vue.getImageData(0, 0, vl, vh).data, f = new Float32Array(vl * vh); for (let o = 0; o < f.length; o++) f[o] = (0.2126 * v[o * 4] + 0.7152 * v[o * 4 + 1] + 0.0722 * v[o * 4 + 2]) / 255; vues.push(f); }
    let ecart = 0; if (avant) { for (let o = 0; o < i.length; o += 16) ecart += Math.abs(i[o + 1] - avant[o + 1]); ecart /= i.length / 16; } avant = i; coupes.push(ecart > 62 ? 1 : 0); T.push(t);
    J.push(new Uint8Array(await (await new Promise((ok) => g.canvas.toBlob(ok, 'image/jpeg', 0.94))).arrayBuffer()));
  }, { ips: 60, signal });
  if (!T.length) throw new Error('Aucune image lisible dans ce clip.');
  const hud = zonesFixes(vues, vl, vh), zones = hud && { d: hud, l: vl, h: vh }; return { de, a, T, J, coupes, hud: zones, sol: { T: TS, H: PS.map((p) => ajusterSol(p, zones)) }, P: PS };
}
async function passage(m, de, a, gardes, suivi, signal) {
  const photo = m.genre === 'image', asp = m.largeur / m.hauteur, pair = (v) => Math.max(14, Math.round(v / 14) * 14), L = pair(asp >= 1 ? COTE : COTE * asp), H = pair(asp >= 1 ? COTE / asp : COTE), k = GARDE / COTE, l = Math.round(L * k), h = Math.round(H * k), q = REPERE / COTE, rl = Math.round(L * q), rh = Math.round(H * q);
  const toile = (x, y) => { const c = document.createElement('canvas'); c.width = x; c.height = y; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; return g; }, cle = `${de.toFixed(2)}_${a.toFixed(2)}`, part = photo ? 0 : 0.2;
  let r = gardes?.find((p) => p.J); const D = [], I = [], E = [], bas = [], haut = [];
  for (const p of (gardes ?? []).filter((x) => x.D).sort((x, y) => x.i - y.i)) if (p.i === D.length) { D.push(...p.D); E.push(...p.E); bas.push(...p.bas); haut.push(...p.haut); }
  if (photo) r = { T: [0], J: [m.image], coupes: [0], hud: null, sol: { T: [], H: [] } };
  for (let essai = 0; !r; essai++) { // quitter l'appli coupe la lecture de la vidéo : cette partie recommence alors au retour
    await visible(); let pas = 0; const veille = new AbortController(), arret = signal ? AbortSignal.any?.([signal, veille.signal]) ?? signal : veille.signal;
    try { const x = await Promise.race([relever(m, de, a, [L, H, rl, rh, toile], (v) => { pas++; suivi(v * part); }, arret), bloqueAuRetour(() => pas, veille.signal).then(() => null)]); if (x) { r = x; await garderPartiel(m, cle, r); } }
    catch (e) { if (signal?.aborted || (essai > 2 && !document.hidden)) throw e; console.warn('Analyse reprise', e); await dodo(300); } finally { veille.abort(); }
  }
  const g = toile(L, H), petit = toile(rl, rh), n = r.T.length; let range = D.length;
  for (let i = 0; i < n; i++) {
    const im = photo ? m.image : await createImageBitmap(new Blob([r.J[i]], { type: 'image/jpeg' })); petit.drawImage(im, 0, 0, rl, rh); I.push(new Uint8Array(petit.getImageData(0, 0, rl, rh).data));
    if (i >= D.length) {
      await libre(signal); g.drawImage(im, 0, 0, L, H); let d;
      for (let essai = 0; !d; essai++) try { d = reduire(await mesurer(g.getImageData(0, 0, L, H).data, L, H), L, H, l, h); } catch (e) { if (signal?.aborted) throw new Arret('Arrêté'); if (essai > 1) throw e; fermerRelief(); await visible(); await dodo(300); }
      const tri = Float32Array.from(d).sort(), max = Math.max(1e-3, tri.at(-1)), u = new Uint16Array(d.length); for (let o = 0; o < d.length; o++) u[o] = borner(d[o] / max, 0, 1) * 65535;
      D.push(u); E.push(max); bas.push(tri[Math.floor(tri.length * 0.01)]); haut.push(tri[Math.floor(tri.length * 0.995)]);
      if (!photo && D.length - range >= 12) { const i0 = range; range = D.length; garderPartiel(m, `${cle}~${String(i0).padStart(5, '0')}`, { i: i0, D: D.slice(i0), E: E.slice(i0), bas: bas.slice(i0), haut: haut.slice(i0) }); }
      suivi(part + (1 - part) * ((i + 1) / n));
    }
    if (!photo) im.close();
  }
  // L'échelle des distances varie un peu d'une image à l'autre : on l'adoucit, sauf d'un plan à l'autre
  const plan = []; let c = 0; for (const x of r.coupes) plan.push(c += x); const doux = (v) => v.map((_, i) => { let s = 0, w = 0; for (let j = Math.max(0, i - 8); j <= Math.min(v.length - 1, i + 8); j++) if (plan[j] === plan[i]) { const p = Math.exp(-((i - j) ** 2) / 18); s += v[j] * p; w += p; } return s / w; });
  const b = doux(bas), z = doux(haut);
  const fini = { de: photo ? 0 : de, a: photo ? Infinity : a, T: r.T, D, I, E, bas: b, haut: z.map((v, i) => Math.max(v, b[i] + 1e-3)), coupes: r.coupes, l, h, rl, rh, hud: r.hud, sol: r.sol, id: `${m.id}-${de.toFixed(2)}-${a.toFixed(2)}` };
  if (r.P) fini.sol = { ...r.sol, C: suivreArbres(fini, r.P) }; return fini;
}
/** Relief utile à l'instant source s : { z, k, u } — entre la mesure k et la suivante, à la fraction u — ou null. */
export function reliefA(id, s) {
  const m = medias.get(id), z = m?.reliefs?.find((x) => s >= x.de - 0.05 && s <= x.a + 0.05); if (!z) return null; const { T } = z; let a = 0, b = T.length - 1;
  while (a < b) { const c = (a + b + 1) >> 1; if (T[c] <= s + 1e-6) a = c; else b = c - 1; }
  if (a >= T.length - 1) return { z, s, k: a, u: 0 }; if (z.coupes[a + 1]) return { z, s, k: a, u: 0 }; return { z, s, k: a, u: borner((s - T[a]) / (T[a + 1] - T[a]), 0, 1) };
}
