// Panneaux, textes et compteurs du jeu qui n'apparaissent qu'un moment : leurs bords restent en place pendant que le décor bouge.
const vus = new WeakMap(), R = 3;
/** Déplacement du décor entre deux instants, en largeurs d'image. */
function trajet(z, a, b) { const { T, H: M } = z.sol ?? {}; if (!T?.length) return 0; let s = 0; for (let i = 1; i < T.length; i++) if (T[i] > a && T[i] <= b) { const m = M[i]; s += Math.hypot(m[2] + (m[0] - 1) * 0.1 - m[1] * 0.1, m[5] + m[3] * 0.1 - (m[4] - 1) * 0.1); } return s; }
function reperer(z, i, gradients) {
  const { rl: l, rh: h } = z, n = l * h, a = Math.max(0, i - R), b = Math.min(z.T.length - 1, i + R), k = b - a + 1, m = new Uint8Array(n), sx = new Float32Array(n), sy = new Float32Array(n), s2 = new Float32Array(n);
  for (let q = a; q <= b; q++) { const [x, y] = gradients(q); for (let o = 0; o < n; o++) { sx[o] += x[o]; sy[o] += y[o]; s2[o] += x[o] * x[o] + y[o] * y[o]; } }
  let part = 0; for (let o = 0; o < n; o++) { const x = sx[o] / k, y = sy[o] / k, f = x * x + y * y; if (f > 0.0012 && s2[o] / k - f < f * 0.3) m[o] = 1; }
  const passe = (v, rx, ry, max) => { let s = v; for (const [r, p, N, M] of [[rx, 1, l, h], [ry, l, h, l]]) { const t = new Uint8Array(n); for (let j = 0; j < M; j++) for (let x = 0; x < N; x++) { let e = max ? 0 : 1; for (let q = Math.max(0, x - r); q <= Math.min(N - 1, x + r); q++) { const w = s[p === 1 ? j * l + q : q * l + j]; if (max ? w : !w) { e = max ? 1 : 0; break; } } t[p === 1 ? j * l + x : x * l + j] = e; } s = t; } return s; };
  let f = passe(passe(m, 4, 3, true), 4, 3, false); f = passe(passe(f, 2, 2, false), 1, 1, true); for (let o = 0; o < n; o++) part += f[o]; return part / n > 0.3 ? null : f.map((v) => v * 255);
}
/** Masque de l'affichage du jeu à la mesure i (0 à 255, rl × rh), ou null. Si le décor ne bouge pas, impossible de savoir : on garde le dernier masque sûr. */
export function affichageA(z, i) {
  let v = vus.get(z); if (!v) vus.set(z, v = { faits: new Map(), g: new Map() }); if (v.faits.has(i)) return v.faits.get(i); const { rl: l, rh: h, T, coupes } = z;
  const gradients = (q) => { let r = v.g.get(q); if (r) return r; const I = z.I[q], y = new Float32Array(l * h), a = new Float32Array(l * h), b = new Float32Array(l * h); for (let o = 0; o < y.length; o++) y[o] = (0.2126 * I[o * 4] + 0.7152 * I[o * 4 + 1] + 0.0722 * I[o * 4 + 2]) / 255; for (let j = 1; j < h - 1; j++) for (let x = 1; x < l - 1; x++) { const o = j * l + x; a[o] = (y[o + 1] - y[o - 1]) * 0.5 + (y[o + 1 + l] - y[o - 1 + l] + y[o + 1 - l] - y[o - 1 - l]) * 0.25; b[o] = (y[o + l] - y[o - l]) * 0.5 + (y[o + l + 1] - y[o - l + 1] + y[o + l - 1] - y[o - l - 1]) * 0.25; } for (const k of v.g.keys()) if (Math.abs(k - q) > 2 * R + 14) v.g.delete(k); v.g.set(q, r = [a, b]); return r; };
  let r = null; for (let k = i; k >= 0 && k > i - 12; k--) { if (trajet(z, T[Math.max(0, k - R)], T[Math.min(T.length - 1, k + R)]) > 0.06) { r = k === i || !v.faits.has(k) ? reperer(z, k, gradients) : v.faits.get(k); if (r) break; } if (coupes[k]) break; }
  v.faits.set(i, r); return r;
}
