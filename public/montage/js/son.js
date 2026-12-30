// Son : un seul mélangeur, utilisé par la lecture et par l'export. Ce qu'on entend est ce qui est exporté.
import * as MB from '../vendor/mediabunny.js';
import { medias, ouvrirEntree } from './medias.js';
import { tempsSource, vitesseA, dureeClip, finClip, borner } from './projet.js';

export const CADENCE = 48000;
export const VOIX = {
  aucune: 'Normale', aigu: 'Aiguë', grave: 'Grave', ecureuil: 'Écureuil', geant: 'Géant', robot: 'Robot',
  telephone: 'Téléphone', echo: 'Écho', cathedrale: 'Cathédrale', megaphone: 'Mégaphone', sousmarin: 'Sous l’eau',
};
const HAUTEUR = { aigu: 1.25, grave: 0.8, ecureuil: 1.7, geant: 0.6 };
const TRAINE = { echo: 1.6, cathedrale: 2.2 };

/** Lit un passage d'un fichier en échantillons bruts : { voies: [Float32Array], cadence }. */
const entrees = new Map();
async function piste(m) {
  let x = entrees.get(m.id);
  if (!x) {
    x = (async () => { const e = ouvrirEntree(m), a = await e.getPrimaryAudioTrack(); return a && { sink: new MB.AudioBufferSink(a), cadence: await a.getSampleRate() }; })();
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
let salle;
function cathedrale(ctx) {
  if (!salle || salle.sampleRate !== ctx.sampleRate) {
    salle = ctx.createBuffer(2, ctx.sampleRate * 2, ctx.sampleRate);
    for (let v = 0; v < 2; v++) { const d = salle.getChannelData(v); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
  }
  return salle;
}
const saturation = (k) => Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * k));

/** Branche la chaîne d'effets d'un clip et renvoie son entrée. */
function chaine(ctx, clip, sortie) {
  const f = (type, frequency, plus = {}) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = Math.min(frequency, ctx.sampleRate * 0.45); if (plus.Q) n.Q.value = plus.Q; if (plus.gain) n.gain.value = plus.gain; return n; };
  const noeuds = [];
  if (clip.clarifier) { const c = ctx.createDynamicsCompressor(); c.threshold.value = -26; c.ratio.value = 4; const g = ctx.createGain(); g.gain.value = 1.5; noeuds.push(f('highpass', 85), f('peaking', 280, { gain: -3 }), f('peaking', 3200, { gain: 4 }), c, g); }
  if (clip.voix === 'telephone' || clip.voix === 'megaphone') { const w = ctx.createWaveShaper(); w.curve = saturation(clip.voix === 'telephone' ? 3 : 9); const g = ctx.createGain(); g.gain.value = 0.7; noeuds.push(f('highpass', 450), f('lowpass', 3000), w, g); }
  if (clip.voix === 'sousmarin') noeuds.push(f('lowpass', 520, { Q: 3 }));
  if (clip.voix === 'robot') { const g = ctx.createGain(), o = ctx.createOscillator(); g.gain.value = 0; o.type = 'square'; o.frequency.value = 52; o.connect(g.gain); o.start(); noeuds.push(g); }
  let entree = sortie;
  if (TRAINE[clip.voix]) {
    entree = ctx.createGain(); entree.connect(sortie);
    const g = ctx.createGain(); g.connect(sortie);
    if (clip.voix === 'echo') { const d = ctx.createDelay(1), r = ctx.createGain(); d.delayTime.value = 0.28; r.gain.value = 0.42; g.gain.value = 0.6; entree.connect(d); d.connect(r); r.connect(d); d.connect(g); }
    else { const c = ctx.createConvolver(); c.buffer = cathedrale(ctx); g.gain.value = 0.7; entree.connect(c); c.connect(g); }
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
    const nb = Math.ceil((lb - la) * r), ton = HAUTEUR[c.voix] ?? 1;
    if (c.vitesse === 1 && !c.courbe && ton === 1) { const i = Math.round(0.1 * r); voies = voies.map((v) => v.subarray(i, i + nb)); }
    else if (c.garderTon || ton !== 1) voies = etirer(voies, r, nb, (t) => tempsSource(c, la + t) - s0, ton);
    else voies = voies.map((v) => Float32Array.from({ length: nb }, (_, i) => { const x = (tempsSource(c, la + i / r) - s0) * r, k = Math.floor(x); return (v[k] ?? 0) + ((v[k + 1] ?? 0) - (v[k] ?? 0)) * (x - k); }));
    const buf = ctx.createBuffer(2, nb, r); voies.forEach((v, i) => buf.copyToChannel(v, i));
    const src = ctx.createBufferSource(); src.buffer = buf;
    const g = ctx.createGain(), niveau = (t) => c.volume * Math.min(1, borner(t / Math.max(0.006, c.fonduE), 0, 1), borner((d - t) / Math.max(0.006, c.fonduS), 0, 1));
    const quand = a - depart;
    g.gain.setValueAtTime(niveau(la), quand);
    for (const t of [Math.max(0.006, c.fonduE), d - Math.max(0.006, c.fonduS), d].sort((x, y) => x - y)) if (t > la && t < lb) g.gain.linearRampToValueAtTime(niveau(t), depart0(c, t, depart));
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

// ---------- Repérage du rythme ----------
export async function trouverRythme(m, de, a) {
  const { voies: [d], cadence } = await lirePassage(m, de, a), H = Math.round(cadence / 100), e = [];
  let bas = 0;
  for (let i = 0; i + H < d.length; i += H) { let s = 0; for (let k = 0; k < H; k++) { bas += (d[i + k] - bas) * 0.03; s += bas * bas; } e.push(Math.log(1e-5 + s / H)); }
  const flux = e.map((v, i) => Math.max(0, v - (e[i - 2] ?? v))), temps = [];
  for (let i = 3; i < flux.length - 3; i++) {
    const autour = flux.slice(Math.max(0, i - 40), i + 40), moy = autour.reduce((s, v) => s + v, 0) / autour.length;
    if (flux[i] > moy * 2.2 + 0.25 && flux[i] === Math.max(...flux.slice(i - 3, i + 4)) && (!temps.length || i / 100 + de - temps.at(-1) > 0.22)) temps.push(i / 100 + de);
  }
  return temps;
}

// ---------- Bruitages fabriqués sur place ----------
export const BRUITAGES = { woosh: 'Woosh', impact: 'Impact', pop: 'Pop', ding: 'Ding', clic: 'Clic', montee: 'Montée', bass: 'Chute de basse', erreur: 'Erreur', laser: 'Laser', piece: 'Pièce' };
export async function bruitage(nom) {
  const d = { woosh: 0.7, impact: 1.4, pop: 0.15, ding: 1.4, clic: 0.06, montee: 2, bass: 1.6, erreur: 0.6, laser: 0.4, piece: 0.5 }[nom], r = CADENCE, x = new OfflineAudioContext(1, Math.ceil(d * r), r);
  const g = (v, quand = 0, fin = d) => { const n = x.createGain(); n.gain.setValueAtTime(v, quand); n.gain.exponentialRampToValueAtTime(0.001, fin); n.connect(x.destination); return n; };
  const osc = (type, f0, f1, vers, quand = 0, fin = d) => { const o = x.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, quand); o.frequency.exponentialRampToValueAtTime(f1, fin); o.connect(vers); o.start(quand); o.stop(fin); };
  const souffle = (vers) => { const b = x.createBuffer(1, d * r, r), c = b.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; const s = x.createBufferSource(); s.buffer = b; s.connect(vers); s.start(); };
  const filtre = (type, f0, f1, vers) => { const f = x.createBiquadFilter(); f.type = type; f.Q.value = 1.4; f.frequency.setValueAtTime(f0, 0); f.frequency.exponentialRampToValueAtTime(f1, d); f.connect(vers); return f; };
  const cloche = (v, milieu) => { const n = x.createGain(); n.gain.setValueAtTime(0.001, 0); n.gain.exponentialRampToValueAtTime(v, milieu); n.gain.exponentialRampToValueAtTime(0.001, d); n.connect(x.destination); return n; };
  switch (nom) {
    case 'woosh': souffle(filtre('bandpass', 300, 3500, cloche(1, 0.35))); break;
    case 'impact': osc('sine', 130, 32, g(1)); souffle(filtre('lowpass', 2500, 80, g(0.6, 0, 0.5))); break;
    case 'pop': osc('sine', 380, 1100, g(0.8)); break;
    case 'ding': osc('sine', 1568, 1560, g(0.5)); osc('sine', 3136, 3130, g(0.2, 0, 0.7)); break;
    case 'clic': souffle(filtre('highpass', 2500, 2400, g(0.7))); break;
    case 'montee': souffle(filtre('bandpass', 200, 7000, cloche(0.8, 1.9))); osc('sawtooth', 90, 900, cloche(0.16, 1.9)); break;
    case 'bass': osc('sine', 110, 26, g(1)); break;
    case 'erreur': osc('square', 180, 178, g(0.25, 0, 0.2), 0, 0.2); osc('square', 140, 138, g(0.25, 0.25, 0.6), 0.25, 0.6); break;
    case 'laser': osc('sawtooth', 2200, 120, g(0.35)); break;
    case 'piece': osc('square', 988, 987, g(0.2, 0, 0.1), 0, 0.09); osc('square', 1319, 1318, g(0.22, 0.09), 0.09); break;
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
