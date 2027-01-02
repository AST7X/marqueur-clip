// Son : un seul mélangeur, utilisé par la lecture et par l'export. Ce qu'on entend est ce qui est exporté.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { medias, ouvrirEntree, pisteSon } from './medias.js';
import { tempsSource, vitesseA, dureeClip, finClip, borner, volumeA } from './projet.js';

export const CADENCE = 48000;
export const VOIX = {
  aucune: 'Normale', aigu: 'Aiguë', grave: 'Grave', ecureuil: 'Écureuil', geant: 'Géant', robot: 'Robot',
  telephone: 'Téléphone', echo: 'Écho', cathedrale: 'Cathédrale', megaphone: 'Mégaphone', sousmarin: 'Sous l’eau',
  monstre: 'Monstre', helium: 'Hélium', extraterrestre: 'Extraterrestre', chorale: 'Chorale', radio: 'Vieille radio', salle: 'Petite salle', stade: 'Stade', tremblante: 'Tremblante', autotune: 'Métallique',
};
const HAUTEUR = { aigu: 1.25, grave: 0.8, ecureuil: 1.7, geant: 0.6, monstre: 0.5, helium: 1.45, extraterrestre: 1.18 };
const TRAINE = { echo: 1.6, cathedrale: 2.2, salle: 0.7, stade: 1.9, monstre: 0.7, chorale: 0.1 };
/** Égaliseur : cinq bandes, en décibels. */
export const BANDES = [['Graves', 80], ['Bas-médiums', 250], ['Médiums', 1000], ['Présence', 3500], ['Aigus', 10000]];
export const EGALISEURS = { neutre: ['Neutre', [0, 0, 0, 0, 0]], voix: ['Voix claire', [-6, -3, 1, 5, 3]], podcast: ['Podcast', [2, -2, 0, 3, 1]], basses: ['Plus de basses', [8, 4, 0, 0, 0]], clair: ['Plus clair', [-1, 0, 0, 3, 7]], chaleur: ['Chaleur', [3, 4, 0, -2, -3]], doux: ['Doux', [1, 1, 0, -4, -6]], punch: ['Punch', [6, -2, -1, 3, 4]], lointain: ['Lointain', [-10, -4, 2, -4, -12]] };

/** Lit un passage d'un fichier en échantillons bruts : { voies: [Float32Array], cadence }. */
const entrees = new Map();
async function piste(m) {
  let x = entrees.get(m.id);
  if (!x) {
    x = (async () => { const e = ouvrirEntree(m), a = await pisteSon(e); return a && { sink: new MB.AudioBufferSink(a), cadence: await a.getSampleRate() }; })();
    entrees.set(m.id, x);
    x.catch(() => entrees.delete(m.id));
  }
  return x;
}
export async function lirePassage(m, de, a) {
  const p = await piste(m); if (!p) return null;
  const r = p.cadence, n = Math.max(1, Math.ceil((a - de) * r)), voies = [new Float32Array(n), new Float32Array(n)];
  if (a <= 0 || de >= m.duree) return { voies, cadence: r };
  for await (const { buffer: b, timestamp: t } of p.sink.buffers(Math.max(0, de), a)) {
    const ou = Math.round((t - de) * r);
    for (let v = 0; v < 2; v++) {
      const d = b.getChannelData(Math.min(v, b.numberOfChannels - 1)), i0 = Math.max(0, -ou), i1 = Math.min(d.length, n - ou);
      if (i1 > i0) voies[v].set(d.subarray(i0, i1), ou + i0);
    }
  }
  return { voies, cadence: r };
}

/** Étire le son sans changer la hauteur (WSOLA) ; `source(t)` donne la position lue à l'instant t. */
export function etirer(voies, cadence, n, source, hauteur = 1) {
  const G = Math.round(cadence * 0.04) & ~1, H = G >> 1, R = Math.round(cadence * 0.01), ref = voies[0], L = ref.length;
  const sortie = voies.map(() => new Float32Array(n + G)), fen = Float32Array.from({ length: G }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / G));
  const lire = (d, x) => { const i = Math.floor(x), f = x - i; return i < 0 || i + 1 >= L ? 0 : d[i] + (d[i + 1] - d[i]) * f; };
  let suite = null;
  for (let k = 0; k < n; k += H) {
    const ideal = source(k / cadence) * cadence;
    let pos = ideal;
    if (suite !== null) {
      let mieux = -Infinity;
      for (let d = -R; d <= R; d += 6) {
        let c = 0, e = 1e-6;
        for (let i = 0; i < H; i += 12) { const a = lire(ref, suite + i * hauteur), b = lire(ref, ideal + d + i * hauteur); c += a * b; e += b * b; }
        const s = c / Math.sqrt(e) - Math.abs(d) * 1e-6;
        if (s > mieux) { mieux = s; pos = ideal + d; }
      }
    }
    for (let v = 0; v < voies.length; v++) for (let i = 0; i < G; i++) sortie[v][k + i] += lire(voies[v], pos + i * hauteur) * fen[i];
    suite = pos + H * hauteur;
  }
  return sortie.map((s) => s.subarray(0, n));
}

// ---------- Réduction de bruit (soustraction spectrale) ----------
const N = 1024;
const cosT = Float32Array.from({ length: N / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / N)), sinT = Float32Array.from({ length: N / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / N));
function fft(re, im, inverse) {
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let l = 2; l <= N; l <<= 1) {
    const m = l >> 1, pas = N / l;
    for (let i = 0; i < N; i += l) for (let k = 0; k < m; k++) {
      const c = cosT[k * pas], s = inverse ? sinT[k * pas] : -sinT[k * pas], a = i + k, b = a + m;
      const x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
  if (inverse) for (let i = 0; i < N; i++) { re[i] /= N; im[i] /= N; }
}
const hann = Float32Array.from({ length: N }, (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)));
const profils = new Map();
/** Empreinte du bruit de fond : le niveau le plus faible de chaque fréquence sur le début du fichier. */
function profil(m) {
  if (!profils.has(m.id)) profils.set(m.id, (async () => {
    const { voies: [d] } = await lirePassage(m, 0, Math.min(m.duree, 30)), trames = [];
    const pas = Math.max(N, Math.floor(d.length / 300));
    for (let i = 0; i + N <= d.length; i += pas) {
      const re = new Float32Array(N), im = new Float32Array(N); let e = 0;
      for (let k = 0; k < N; k++) { re[k] = d[i + k] * hann[k]; e += Math.abs(d[i + k]); }
      if (e < 1e-4) continue;
      fft(re, im); trames.push(Float32Array.from({ length: N / 2 + 1 }, (_, k) => Math.hypot(re[k], im[k])));
    }
    if (!trames.length) return null;
    return Float32Array.from({ length: N / 2 + 1 }, (_, k) => { const v = trames.map((t) => t[k]).sort((a, b) => a - b); return v[Math.floor(v.length * 0.15)]; });
  })());
  return profils.get(m.id);
}
export function debruiter(d, bruit) {
  const s = new Float32Array(d.length), H = N / 2, g = new Float32Array(N / 2 + 1).fill(1);
  for (let i = -H; i < d.length; i += H) {
    const re = new Float32Array(N), im = new Float32Array(N);
    for (let k = 0; k < N; k++) re[k] = (d[i + k] ?? 0) * hann[k];
    fft(re, im);
    for (let k = 0; k <= H; k++) {
      const a = Math.hypot(re[k], im[k]), v = Math.max(0.06, 1 - (3.2 * bruit[k]) / (a + 1e-9));
      g[k] = v > g[k] ? v : g[k] * 0.5 + v * 0.5; // relâchement doux
      re[k] *= g[k]; im[k] *= g[k]; if (k && k < H) { re[N - k] *= g[k]; im[N - k] *= g[k]; }
    }
    fft(re, im, true);
    for (let k = 0; k < N; k++) if (i + k >= 0 && i + k < s.length) s[i + k] += re[k] * hann[k];
  }
  return s;
}

// ---------- Mélange ----------
const salles = new Map();
/** Réverbération : du bruit qui s'éteint, toujours le même pour que l'aperçu et l'export soient identiques. */
function salle(ctx, duree) {
  const cle = `${ctx.sampleRate}|${duree}`; let b = salles.get(cle);
  if (!b) { b = ctx.createBuffer(2, Math.round(ctx.sampleRate * duree), ctx.sampleRate); let g = 7; const alea = () => { g = (g * 16807) % 2147483647; return (g / 2147483647) * 2 - 1; }; for (let v = 0; v < 2; v++) { const d = b.getChannelData(v); for (let i = 0; i < d.length; i++) d[i] = alea() * (1 - i / d.length) ** 3; } salles.set(cle, b); }
  return b;
}
const saturation = (k) => Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * k));

/** Branche la chaîne d'effets d'un clip et renvoie son entrée. */
function chaine(ctx, clip, sortie) {
  const f = (type, frequency, plus = {}) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = Math.min(frequency, ctx.sampleRate * 0.45); if (plus.Q) n.Q.value = plus.Q; if (plus.gain) n.gain.value = plus.gain; return n; };
  const noeuds = [], gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; }, osc = (type, hz, vers) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(vers); o.start(); }, sature = (k) => { const w = ctx.createWaveShaper(); w.curve = saturation(k); return w; }, v = clip.voix;
  if (clip.eq?.some(Boolean)) clip.eq.forEach((g, i) => { if (g) noeuds.push(f(i === 0 ? 'lowshelf' : i === 4 ? 'highshelf' : 'peaking', BANDES[i][1], { gain: g, Q: 0.9 })); });
  if (clip.clarifier) { const c = ctx.createDynamicsCompressor(); c.threshold.value = -26; c.ratio.value = 4; noeuds.push(f('highpass', 85), f('peaking', 280, { gain: -3 }), f('peaking', 3200, { gain: 4 }), c, gain(1.5)); }
  if (clip.compresseur) { const c = ctx.createDynamicsCompressor(), k = clip.compresseur; c.threshold.value = -14 - 26 * k; c.ratio.value = 2 + 8 * k; c.attack.value = 0.004; c.release.value = 0.18; noeuds.push(c, gain(1 + 1.1 * k)); }
  if (v === 'telephone' || v === 'megaphone') noeuds.push(f('highpass', 450), f('lowpass', 3000), sature(v === 'telephone' ? 3 : 9), gain(0.7));
  if (v === 'radio') noeuds.push(f('highpass', 600), f('peaking', 1600, { gain: 9, Q: 1.2 }), f('lowpass', 3600), sature(4), gain(0.55));
  if (v === 'sousmarin') noeuds.push(f('lowpass', 520, { Q: 3 }));
  if (v === 'robot') { const g = gain(0); osc('square', 52, g.gain); noeuds.push(g); }
  if (v === 'extraterrestre') { const g = gain(0.35); const m = gain(0.65); osc('sine', 38, m); m.connect(g.gain); noeuds.push(g, gain(1.5)); }
  if (v === 'autotune') { const g = gain(0.4), m = gain(0.6); osc('sawtooth', 110, m); m.connect(g.gain); noeuds.push(g, f('highpass', 160), f('peaking', 2600, { gain: 6 }), gain(1.3)); }
  if (v === 'tremblante') { const g = gain(0.6), m = gain(0.4); osc('sine', 6.5, m); m.connect(g.gain); noeuds.push(g); }
  if (v === 'monstre') noeuds.push(f('lowshelf', 180, { gain: 8 }), sature(2.2), gain(0.75));
  if (clip.pano) { const p = ctx.createStereoPanner(); p.pan.value = clip.pano; noeuds.push(p); }
  let entree = sortie;
  if (TRAINE[v]) {
    entree = ctx.createGain(); entree.connect(sortie);
    const g = ctx.createGain(); g.connect(sortie);
    if (v === 'echo') { const d = ctx.createDelay(1), r = gain(0.42); d.delayTime.value = 0.28; g.gain.value = 0.6; entree.connect(d); d.connect(r); r.connect(d); d.connect(g); }
    else if (v === 'chorale') { g.gain.value = 0.5; for (const [t, hz, p] of [[0.018, 0.7, -0.8], [0.027, 0.9, 0.8], [0.036, 0.55, 0]]) { const d = ctx.createDelay(0.1), m = gain(0.0035), s = ctx.createStereoPanner(); d.delayTime.value = t; osc('sine', hz, m); m.connect(d.delayTime); s.pan.value = p; entree.connect(d); d.connect(s); s.connect(g); } }
    else { const c = ctx.createConvolver(), stade = v === 'stade'; c.buffer = salle(ctx, { cathedrale: 2, stade: 1.4 }[v] ?? 0.5); g.gain.value = { cathedrale: 0.7, stade: 0.55, monstre: 0.35 }[v] ?? 0.5; if (stade) { const d = ctx.createDelay(1); d.delayTime.value = 0.19; entree.connect(d); d.connect(c); } else entree.connect(c); c.connect(g); }
  }
  for (const n of noeuds.reverse()) { n.connect(entree); entree = n; }
  return entree;
}

const sonore = (c) => (c.genre === 'video' || c.genre === 'son') && c.volume > 0 && medias.get(c.media)?.son;

/** Calcule le mélange du projet entre t0 et t1 (secondes). Renvoie un AudioBuffer stéréo. */
export async function melanger(p, t0, t1, { cadence = CADENCE, garder = () => true } = {}) {
  const clips = [...p.principale, ...p.calques, ...p.sons].filter((c) => sonore(c) && garder(c) && c.debut < t1 && finClip(c) + (TRAINE[c.voix] ?? 0) > t0);
  const elan = Math.max(0.1, ...clips.map((c) => TRAINE[c.voix] ?? 0)), depart = Math.max(0, t0 - elan), n = Math.max(1, Math.round((t1 - t0) * cadence));
  const saut = Math.round((t0 - depart) * cadence), ctx = new OfflineAudioContext(2, saut + n, cadence);
  await Promise.all(clips.map(async (c) => {
    const m = medias.get(c.media), d = dureeClip(c), a = Math.max(depart, c.debut), b = Math.min(t1, c.debut + d);
    if (b <= a) return;
    const la = a - c.debut, lb = b - c.debut, s0 = tempsSource(c, la) - 0.1, s1 = tempsSource(c, lb) + 0.15;
    if (vitesseA(c, (la + lb) / 2) > 12) return; // inaudible à cette vitesse
    const lu = await lirePassage(m, s0, s1); if (!lu) return;
    let { voies } = lu; const { cadence: r } = lu;
    if (c.debruiter) { const q = await profil(m); if (q) voies = voies.map((v) => debruiter(v, q)); }
    const nb = Math.ceil((lb - la) * r), ton = (HAUTEUR[c.voix] ?? 1) * 2 ** ((c.ton ?? 0) / 12);
    if (c.vitesse === 1 && !c.courbe && ton === 1) { const i = Math.round(0.1 * r); voies = voies.map((v) => v.subarray(i, i + nb)); }
    else if (c.garderTon || ton !== 1) voies = etirer(voies, r, nb, (t) => tempsSource(c, la + t) - s0, ton);
    else voies = voies.map((v) => Float32Array.from({ length: nb }, (_, i) => { const x = (tempsSource(c, la + i / r) - s0) * r, k = Math.floor(x); return (v[k] ?? 0) + ((v[k + 1] ?? 0) - (v[k] ?? 0)) * (x - k); }));
    const buf = ctx.createBuffer(2, nb, r); voies.forEach((v, i) => buf.copyToChannel(v, i));
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(), niveau = (t) => volumeA(c, t) * Math.min(1, borner(t / Math.max(0.006, c.fonduE), 0, 1), borner((d - t) / Math.max(0.006, c.fonduS), 0, 1));
    const quand = a - depart;
    g.gain.setValueAtTime(niveau(la), quand);
    for (const t of [Math.max(0.006, c.fonduE), d - Math.max(0.006, c.fonduS), d, ...(c.volumes ?? []).map((q) => q.t)].sort((x, y) => x - y)) if (t > la && t < lb) g.gain.linearRampToValueAtTime(niveau(t), depart0(c, t, depart));
    g.gain.linearRampToValueAtTime(niveau(lb), b - depart);
    src.connect(g); g.connect(chaine(ctx, c, ctx.destination)); src.start(quand);
  }));
  const plein = await ctx.startRendering(), r = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: cadence });
  for (let v = 0; v < 2; v++) {
    const d = plein.getChannelData(v).subarray(saut, saut + n);
    // Limiteur doux : évite la saturation quand plusieurs sons se superposent
    for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > 0.85) d[i] = Math.sign(d[i]) * (0.85 + 0.15 * Math.tanh((x - 0.85) / 0.15)); }
    r.copyToChannel(d, v);
  }
  return r;
}
const depart0 = (c, t, depart) => c.debut + t - depart;

// ---------- Réglages automatiques ----------
/** Niveau sonore moyen des passages audibles d'un clip (0 si silencieux). */
async function niveauMoyen(c) {
  const m = medias.get(c.media), e = [];
  for (let t = c.de; t < c.a; t += 20) { const lu = await lirePassage(m, t, Math.min(c.a, t + 20)); if (!lu) return 0; const [g, d] = lu.voies, n = Math.round(lu.cadence * 0.2); for (let i = 0; i + n <= g.length; i += n) { let s = 0; for (let k = 0; k < n; k += 3) s += g[i + k] ** 2 + d[i + k] ** 2; e.push((s * 3) / (2 * n)); } }
  const max = e.reduce((a, v) => Math.max(a, v), 0), utiles = e.filter((v) => v > max * 0.01 && v > 1e-7); return utiles.length ? Math.sqrt(utiles.reduce((s, v) => s + v, 0) / utiles.length) : 0;
}
/** Volume qui amène le clip au niveau habituel des réseaux. */
export async function volumeIdeal(c) { const n = await niveauMoyen(c); return n ? Math.round(borner((c.genre === 'son' && !c.parole ? 0.09 : 0.14) / n, 0.1, 3) * 100) / 100 : null; }
/** Baisse le clip c quand quelqu'un parle dans les autres : renvoie des points de volume, ou null si personne ne parle. */
export async function baisserSousLaVoix(p, c, force = 0.75) {
  const d = dureeClip(c), pas = 0.05, e = [], voix = (x) => x !== c && (x.genre === 'video' || x.parole);
  for (let t = 0; t < d; t += 20) { const b = await melanger(p, c.debut + t, c.debut + Math.min(d, t + 20), { cadence: 16000, garder: voix }), v = b.getChannelData(0), n = 16000 * pas; let bas = 0, x = 0; for (let i = 0; i + n <= v.length; i += n) { let s = 0; for (let k = 0; k < n; k++) { x += (v[i + k] - x) * 0.7; bas += (x - bas) * 0.09; s += (x - bas) ** 2; } e.push(Math.sqrt(s / n)); } }
  const tri = [...e].sort((a, b) => a - b), fond = tri[Math.floor(tri.length * 0.15)] ?? 0, haut = tri[Math.floor(tri.length * 0.95)] ?? 0; if (haut < 0.006) return null;
  const seuil = Math.max(0.005, fond * 2.2 < haut * 0.7 ? fond * 2.2 : haut * 0.3), zones = [];
  e.forEach((v, i) => { if (v < seuil) return; const t = i * pas; if (zones.length && t - zones.at(-1)[1] < 0.8) zones.at(-1)[1] = t + pas; else zones.push([t, t + pas]); });
  const l = zones.filter(([a, b]) => b - a > 0.12), bas = 1 - force; if (!l.length) return null; const pts = [{ t: 0, v: l[0][0] < 0.3 ? bas : 1 }];
  for (const [a, b] of l) { if (a >= 0.3) pts.push({ t: Math.max(pts.at(-1).t + 0.01, a - 0.3), v: 1 }, { t: a, v: bas }); pts.push({ t: Math.min(d, b + 0.15), v: bas }); if (b + 0.65 < d) pts.push({ t: b + 0.65, v: 1 }); }
  return pts;
}

// ---------- Repérage du rythme ----------
/** Attaques nettes d'un son (coups de batterie, basses) : [{ t, f }], t en secondes à partir de zero, f la force de la basse. */
function attaquesDe(d, cadence, zero) {
  const H = Math.round(cadence / 100), e = [];
  let bas = 0;
  for (let i = 0; i + H < d.length; i += H) { let s = 0; for (let k = 0; k < H; k++) { bas += (d[i + k] - bas) * 0.03; s += bas * bas; } e.push(Math.log(1e-5 + s / H)); }
  const flux = e.map((v, i) => Math.max(0, v - (e[i - 2] ?? v))), temps = [];
  for (let i = 3; i < flux.length - 3; i++) {
    const autour = flux.slice(Math.max(0, i - 40), i + 40), moy = autour.reduce((s, v) => s + v, 0) / autour.length;
    if (flux[i] > moy * 2.2 + 0.25 && flux[i] === Math.max(...flux.slice(i - 3, i + 4)) && (!temps.length || i / 100 + zero - temps.at(-1).t > 0.22)) temps.push({ t: i / 100 + zero, f: Math.sqrt(Math.exp(Math.max(...e.slice(i, i + 6)))) });
  }
  return temps;
}
export async function trouverRythme(m, de, a) { const { voies: [d], cadence } = await lirePassage(m, de, a); return attaquesDe(d, cadence, de).map((x) => x.t); }
/** Écoute tout un fichier, par morceaux pour ne pas remplir la mémoire : { niveaux (un par pas), attaques, frappes (avec leur force) }. null s'il n'a pas de son. */
export async function ecouterTout(m, pas = 0.1, { suivi, signal, max = 600 } = {}) {
  const niveaux = [], frappes = [], fin = Math.min(m.duree, max);
  for (let t = 0; t < fin - 0.02; t += 20) {
    const lu = await lirePassage(m, t, Math.min(fin, t + 20)); if (!lu) return null; if (signal?.aborted) break; const { voies: [g, d], cadence } = lu, n = Math.round(cadence * pas);
    for (let i = 0; i + n / 2 < g.length; i += n) { let s = 0, k = 0; for (let j = i; j < Math.min(g.length, i + n); j += 3, k++) s += g[j] ** 2 + d[j] ** 2; niveaux.push(Math.sqrt(s / (2 * k || 1))); }
    frappes.push(...attaquesDe(g, cadence, t)); suivi?.(Math.min(1, (t + 20) / fin)); await new Promise((r) => setTimeout(r));
  }
  return { niveaux, frappes, attaques: frappes.map((x) => x.t), pas };
}

// ---------- Bruitages fabriqués sur place ----------
export const FAMILLES_BRUITS = {
  Passages: { woosh: 'Woosh', wooshrapide: 'Woosh court', wooshgrave: 'Woosh grave', inverse: 'Aspiration', montee: 'Montée', monteelongue: 'Montée longue', descente: 'Descente', pellicule: 'Page tournée' },
  Tirs: { spas200: '-200 au SPAS-12', pompe: 'Coup de pompe', recharge: 'Pompe rechargé', tete: 'Tir à la tête', bouclier: 'Bouclier cassé' },
  Impacts: { impact: 'Impact', foudre: 'Foudre', bass: 'Chute de basse', boum: 'Boum de cinéma', coup: 'Coup sourd', gong: 'Gong', tambour: 'Tambour', caisse: 'Caisse claire', verre: 'Verre' },
  Interface: { pop: 'Pop', clic: 'Clic', ding: 'Ding', notification: 'Notification', succes: 'Succès', erreur: 'Erreur', bip: 'Bip de censure', compte: 'Compte à rebours', declencheur: 'Appareil photo', clavier: 'Clavier' },
  Jeu: { piece: 'Pièce', laser: 'Laser', saut: 'Saut', bonus: 'Bonus', perdu: 'Perdu', explosion: 'Explosion', glitch: 'Glitch' },
  Ambiances: { pluie: 'Pluie', vent: 'Vent', vagues: 'Vagues', vinyle: 'Vinyle', battement: 'Cœur qui bat', horloge: 'Tic-tac', suspense: 'Suspense', foule: 'Applaudissements' },
};
export const BRUITAGES = Object.assign({}, ...Object.values(FAMILLES_BRUITS));
const DUREES = { spas200: 1.9, pompe: 1.5, recharge: 0.5, tete: 0.7, bouclier: 0.8, woosh: 0.7, wooshrapide: 0.35, wooshgrave: 0.9, inverse: 1, montee: 2, monteelongue: 4, descente: 1.5, pellicule: 0.45, impact: 1.4, foudre: 2.4, bass: 1.6, boum: 3, coup: 0.5, gong: 4, tambour: 0.7, caisse: 0.35, verre: 0.9, pop: 0.15, clic: 0.06, ding: 1.4, notification: 0.7, succes: 1.1, erreur: 0.6, bip: 1, compte: 3.4, declencheur: 0.3, clavier: 1.4, piece: 0.5, laser: 0.4, saut: 0.35, bonus: 0.8, perdu: 1.3, explosion: 2.2, glitch: 0.6, pluie: 8, vent: 8, vagues: 9, vinyle: 6, battement: 4, horloge: 4, suspense: 6, foule: 4 };
export async function bruitage(nom) {
  const d = DUREES[nom], r = CADENCE, x = new OfflineAudioContext(1, Math.ceil(d * r), r);
  const g = (v, quand = 0, fin = d, vers = x.destination) => { const n = x.createGain(); n.gain.setValueAtTime(0.0001, 0); n.gain.setValueAtTime(v, quand); n.gain.exponentialRampToValueAtTime(0.001, fin); n.connect(vers); return n; };
  const osc = (type, f0, f1, vers, quand = 0, fin = d) => { const o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, quand); o.frequency.exponentialRampToValueAtTime(f1, fin); o.connect(vers); o.start(quand); o.stop(fin); };
  let blanc; const souffle = (vers, quand = 0) => { if (!blanc) { blanc = x.createBuffer(1, d * r, r); const c = blanc.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; } const s = x.createBufferSource(); s.buffer = blanc; s.connect(vers); s.start(quand); };
  const filtre = (type, f0, f1, vers, Q = 1.4) => { const f = x.createBiquadFilter(); f.type = type; f.Q.value = Q; f.frequency.setValueAtTime(f0, 0); f.frequency.exponentialRampToValueAtTime(f1, d); f.connect(vers); return f; };
  const cloche = (v, milieu, vers = x.destination) => { const n = x.createGain(); n.gain.setValueAtTime(0.001, 0); n.gain.exponentialRampToValueAtTime(v, milieu); n.gain.exponentialRampToValueAtTime(0.001, d); n.connect(vers); return n; };
  const tenue = (v, bord = 0.4, vers = x.destination) => { const n = x.createGain(); n.gain.setValueAtTime(0, 0); n.gain.linearRampToValueAtTime(v, bord); n.gain.setValueAtTime(v, d - bord); n.gain.linearRampToValueAtTime(0, d); n.connect(vers); return n; };
  const vague = (hz, prof, base, vers) => { const n = x.createGain(), o = x.createOscillator(), m = x.createGain(); n.gain.value = base; o.frequency.value = hz; m.gain.value = prof; o.connect(m); m.connect(n.gain); o.start(); n.connect(vers); return n; };
  const note = (hz, quand, dur, v = 0.25, type = 'triangle') => osc(type, hz, hz * 0.999, g(v, quand, quand + dur), quand, quand + dur);
  // Fusil à pompe : la détonation, la culasse qui recule puis revient, le choc clair de la tête, le bouclier qui éclate
  const balaye = (type, f0, f1, quand, fin, vers, Q = 0.8) => { const f = x.createBiquadFilter(); f.type = type; f.Q.value = Q; f.frequency.setValueAtTime(f0, quand); f.frequency.exponentialRampToValueAtTime(f1, fin); f.connect(vers); return f; };
  const sature = (force, vers = x.destination) => { const s = x.createWaveShaper(), n = x.createGain(); s.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * force)); s.oversample = '4x'; n.gain.value = 0.78; s.connect(n); n.connect(vers); return s; };
  const detonation = (t, v, vers) => {
    souffle(balaye('highpass', 2600, 1400, t, t + 0.05, g(1.1 * v, t, t + 0.045, vers))); // claquement
    souffle(balaye('lowpass', 6500, 420, t, t + 0.3, g(1.9 * v, t, t + 0.42, vers))); // corps, assez de médiums pour s'entendre sur un téléphone
    souffle(balaye('bandpass', 1300, 260, t + 0.02, t + 1, g(1.1 * v, t + 0.02, t + 1.35, vers), 0.5)); // traîne dehors
    osc('sine', 175, 40, g(1.15 * v, t, t + 0.42, vers), t, t + 0.42); osc('triangle', 380, 85, g(0.6 * v, t, t + 0.11, vers), t, t + 0.11);
  };
  const culasse = (t, v, vers) => [[0, 1500, 0.045, 210], [0.028, 2700, 0.03, 0], [0.165, 2100, 0.05, 260], [0.188, 3900, 0.035, 0], [0.2, 1250, 0.06, 150]].forEach(([k, hz, dur, bas]) => { const a = t + k; souffle(balaye('bandpass', hz, hz * 0.8, a, a + dur, g(4.2 * v, a, a + dur, vers), 2.2)); osc('square', hz * 1.31, hz * 1.24, g(0.07 * v, a, a + dur * 0.8, vers), a, a + dur * 0.8); if (bas) osc('sine', bas, bas * 0.6, g(0.3 * v, a, a + 0.06, vers), a, a + 0.06); });
  const choc = (t, v, vers) => { for (const [hz, k, dur] of [[1865, 0.5, 0.42], [2797, 0.34, 0.34], [4190, 0.24, 0.22], [6270, 0.12, 0.12]]) osc('sine', hz * 1.02, hz, g(k * v, t, t + dur, vers), t, t + dur); souffle(balaye('highpass', 5200, 3600, t, t + 0.03, g(0.6 * v, t, t + 0.025, vers))); };
  const eclats = (t, v, vers) => { souffle(balaye('highpass', 4200, 6500, t, t + 0.3, g(0.32 * v, t, t + 0.26, vers))); [2480, 3710, 5230, 3130, 6480, 4370, 7350, 2890, 5880].forEach((hz, i) => { const a = t + i * 0.024, f = a + 0.13 + (i % 3) * 0.05; osc('sine', hz, hz * 0.97, g((0.15 - i * 0.011) * v, a, f, vers), a, f); }); };
  switch (nom) {
    case 'spas200': detonation(0, 0.8, sature(1.7)); choc(0.05, 0.62, x.destination); eclats(0.08, 0.75, x.destination); culasse(0.62, 0.55, x.destination); break;
    case 'pompe': detonation(0, 0.8, sature(1.7)); culasse(0.62, 0.55, x.destination); break;
    case 'recharge': culasse(0.01, 0.7, x.destination); break;
    case 'tete': choc(0, 0.75, x.destination); osc('sine', 140, 60, g(0.5, 0, 0.09), 0, 0.09); break;
    case 'bouclier': eclats(0, 1.5, x.destination); osc('triangle', 900, 260, g(0.3, 0, 0.14), 0, 0.14); break;
    case 'woosh': souffle(filtre('bandpass', 300, 3500, cloche(1, 0.35))); break;
    case 'wooshrapide': souffle(filtre('bandpass', 900, 6000, cloche(1, 0.14))); break;
    case 'wooshgrave': souffle(filtre('bandpass', 120, 900, cloche(1.6, 0.4))); osc('sine', 60, 130, cloche(0.4, 0.4)); break;
    case 'inverse': souffle(filtre('bandpass', 400, 5000, cloche(1, 0.96))); break;
    case 'montee': souffle(filtre('bandpass', 200, 7000, cloche(0.8, 1.9))); osc('sawtooth', 90, 900, cloche(0.16, 1.9)); break;
    case 'monteelongue': souffle(filtre('bandpass', 150, 9000, cloche(0.8, 3.9))); osc('sawtooth', 55, 880, cloche(0.14, 3.9)); osc('sawtooth', 55.6, 892, cloche(0.14, 3.9)); break;
    case 'descente': souffle(filtre('bandpass', 6000, 150, g(0.8))); osc('sawtooth', 700, 50, g(0.18)); break;
    case 'pellicule': souffle(filtre('highpass', 1800, 4500, cloche(0.5, 0.2))); souffle(filtre('bandpass', 700, 2400, cloche(0.4, 0.3))); break;
    case 'impact': osc('sine', 130, 32, g(1)); souffle(filtre('lowpass', 2500, 80, g(0.6, 0, 0.5))); break;
    case 'foudre': for (const [t, v] of [[0, 1], [0.06, 0.55], [0.13, 0.8], [0.24, 0.4]]) { souffle(balaye('highpass', 3800, 900, t, t + 0.09, g(0.9 * v, t, t + 0.1))); souffle(balaye('bandpass', 2400, 300, t, t + 0.3, g(1.1 * v, t, t + 0.34), 0.6)); } souffle(balaye('lowpass', 900, 70, 0.1, 2.2, g(1.1, 0.1, 2.35))); osc('sine', 82, 27, g(0.75, 0.02, 1.6), 0.02, 1.6); break;
    case 'bass': osc('sine', 110, 26, g(1)); break;
    case 'boum': osc('sine', 75, 24, g(1)); osc('triangle', 150, 30, g(0.4, 0, 1)); souffle(filtre('lowpass', 1200, 40, g(0.7, 0, 1.4))); break;
    case 'coup': osc('sine', 95, 40, g(1)); souffle(filtre('lowpass', 500, 90, g(0.5, 0, 0.15))); break;
    case 'gong': for (const [k, v] of [[1, 0.4], [1.52, 0.25], [2.07, 0.2], [2.71, 0.14], [3.6, 0.1]]) osc('sine', 110 * k, 109 * k, g(v, 0, d / k ** 0.4)); break;
    case 'tambour': osc('sine', 190, 65, g(0.9)); souffle(filtre('lowpass', 900, 200, g(0.3, 0, 0.12))); break;
    case 'caisse': osc('triangle', 210, 150, g(0.5, 0, 0.14)); souffle(filtre('highpass', 1500, 1200, g(0.6))); break;
    case 'verre': for (let i = 0; i < 9; i++) osc('sine', 2200 + Math.random() * 5200, 2100 + Math.random() * 5000, g(0.13, i * 0.03, 0.25 + i * 0.06), i * 0.03, 0.25 + i * 0.06); souffle(filtre('highpass', 4500, 5500, g(0.35, 0, 0.25))); break;
    case 'pop': osc('sine', 380, 1100, g(0.8)); break;
    case 'clic': souffle(filtre('highpass', 2500, 2400, g(0.7))); break;
    case 'ding': osc('sine', 1568, 1560, g(0.5)); osc('sine', 3136, 3130, g(0.2, 0, 0.7)); break;
    case 'notification': note(880, 0, 0.25, 0.35, 'sine'); note(1319, 0.13, 0.5, 0.35, 'sine'); break;
    case 'succes': [523, 659, 784, 1047].forEach((n, i) => note(n, i * 0.1, 0.45, 0.28)); break;
    case 'erreur': osc('square', 180, 178, g(0.25, 0, 0.2), 0, 0.2); osc('square', 140, 138, g(0.25, 0.25, 0.6), 0.25, 0.6); break;
    case 'bip': osc('sine', 1000, 999.9, tenue(0.4, 0.004)); break;
    case 'compte': [0, 1, 2].forEach((t) => note(880, t, 0.12, 0.35, 'sine')); note(1760, 2.99, 0.4, 0.35, 'sine'); break;
    case 'declencheur': souffle(filtre('highpass', 2200, 2000, g(0.7, 0, 0.05))); souffle(filtre('highpass', 1500, 1400, g(0.7, 0.12, 0.2))); break;
    case 'clavier': for (let t = 0.02, i = 0; t < d - 0.08; t += 0.08 + Math.random() * 0.12, i++) { souffle(filtre('bandpass', 1800 + Math.random() * 1200, 1700, g(0.8, t, t + 0.035))); } break;
    case 'piece': osc('square', 988, 987, g(0.2, 0, 0.1), 0, 0.09); osc('square', 1319, 1318, g(0.22, 0.09), 0.09); break;
    case 'laser': osc('sawtooth', 2200, 120, g(0.35)); break;
    case 'saut': osc('square', 180, 760, g(0.25)); break;
    case 'bonus': [392, 523, 659, 784, 1047, 1319].forEach((n, i) => note(n, i * 0.07, 0.25, 0.2, 'square')); break;
    case 'perdu': [392, 370, 349, 262].forEach((n, i) => note(n, i * 0.24, 0.42, 0.24, 'square')); break;
    case 'explosion': souffle(filtre('lowpass', 5000, 45, g(1))); osc('sine', 90, 22, g(0.9)); break;
    case 'glitch': for (let i = 0; i < 12; i++) { const t = i * 0.045; osc('square', 100 + Math.random() * 3500, 100 + Math.random() * 3500, g(0.18, t, t + 0.035), t, t + 0.035); } break;
    case 'pluie': souffle(filtre('highpass', 1200, 1200, tenue(0.22))); souffle(filtre('bandpass', 5200, 5200, tenue(0.3), 0.6)); break;
    case 'vent': souffle(filtre('bandpass', 420, 420, vague(0.17, 0.35, 0.6, tenue(1, 1)), 2.2)); souffle(filtre('bandpass', 800, 800, vague(0.29, 0.2, 0.2, tenue(0.6, 1)), 3)); break;
    case 'vagues': souffle(filtre('lowpass', 900, 900, vague(0.22, 0.4, 0.45, tenue(0.9, 1)))); souffle(filtre('highpass', 2500, 2500, vague(0.22, 0.09, 0.09, tenue(0.8, 1)))); break;
    case 'vinyle': souffle(filtre('bandpass', 2500, 2500, tenue(0.035, 0.1))); for (let i = 0; i < 46; i++) { const t = Math.random() * (d - 0.02); souffle(filtre('highpass', 1800, 1700, g(0.1 + Math.random() * 0.4, t, t + 0.006))); } break;
    case 'battement': for (let t = 0; t < d - 0.4; t += 0.9) { osc('sine', 62, 38, g(1, t, t + 0.16), t, t + 0.16); osc('sine', 55, 34, g(0.75, t + 0.26, t + 0.44), t + 0.26, t + 0.44); } break;
    case 'horloge': for (let i = 0; i < d * 2; i++) souffle(filtre('bandpass', i % 2 ? 1700 : 2400, i % 2 ? 1700 : 2400, g(1.2, i * 0.5, i * 0.5 + 0.03), 6)); break;
    case 'suspense': osc('sawtooth', 55, 58, filtre('lowpass', 200, 700, tenue(0.5, 1.5))); osc('sawtooth', 55.5, 58.8, filtre('lowpass', 200, 700, tenue(0.4, 1.5))); osc('sine', 440, 466, tenue(0.05, 2)); break;
    case 'foule': for (let i = 0; i < 420; i++) { const t = Math.random() * (d - 0.1); souffle(filtre('bandpass', 900 + Math.random() * 1900, 1200, g(0.2 * Math.min(1, t * 3, (d - t) * 1.2), t, t + 0.03), 2)); } break;
  }
  return new File([wav(await x.startRendering())], `${BRUITAGES[nom]}.wav`, { type: 'audio/wav' });
}
export function wav(b) {
  const v = b.numberOfChannels, n = b.length, d = new DataView(new ArrayBuffer(44 + n * v * 2)), t = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); d.setUint32(4, 36 + n * v * 2, true); t(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, v, true); d.setUint32(24, b.sampleRate, true); d.setUint32(28, b.sampleRate * v * 2, true); d.setUint16(32, v * 2, true); d.setUint16(34, 16, true); t(36, 'data'); d.setUint32(40, n * v * 2, true);
  const c = Array.from({ length: v }, (_, i) => b.getChannelData(i));
  for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < v; k++, o += 2) d.setInt16(o, borner(c[k][i], -1, 1) * 32767, true);
  return d.buffer;
}
