// Style d'un clip pendant la lecture : le rendu complet demande des dizaines d'étapes par image, trop pour un téléphone. Ici, une seule :
// Braise compare quelques vignettes du clip avec et sans style, en tire une table de couleurs et des gains de contraste, puis les applique à chaque image. À l'arrêt et à l'export, c'est toujours le rendu complet.
import { REDUIRE, TETE } from './shaders.js';
import { rendreIA, veutRelief } from './rendu.js';
import { reliefA } from './relief.js';
import { matieres } from './matieres.js';
import { lumiereDe, auLoin } from './ambiance.js';
import { estimer, tailleEstimee } from './relief-vite.js';
import { POSER, vivesPretes, suivreMatieres } from './matieres-vives.js';

const HAUT = 0.06, LONG = 0.68, N = 17, IMAGES = 8, L = 64, H = 36, PETIT = 480; // points de la table par couleur, vignettes regardées, points relevés par vignette, côté de l'image réduite qui donne les flous
const FLOUS = `vec3 flou(vec2 p,float n){ vec2 d=exp2(n)*.5/vec2(textureSize(uPetit,0)); return (textureLod(uPetit,p+d,n).rgb+textureLod(uPetit,p-d,n).rgb+textureLod(uPetit,p+vec2(d.x,-d.y),n).rgb+textureLod(uPetit,p+vec2(-d.x,d.y),n).rgb)*.25; }`;
/** Cinq petites images côte à côte : avec style, sans style, puis de plus en plus floue. */
const RELEVE = `${TETE}uniform sampler2D uTex,uStyle,uPetit; ${FLOUS}
void main(){ float k=uv.x*5.; int i=int(k); vec2 p=vec2(fract(k),uv.y); sortie=vec4(i==0?textureLod(uStyle,p,0.).rgb:i==1?textureLod(uTex,p,0.).rgb:flou(p,float(i)*2.-3.),1); }`;
/** pose : avec les matières (matieres-vives.js), ou seulement les couleurs et la lumière. */
const vif = (pose) => `${TETE}uniform sampler2D uTex,uPetit; uniform highp sampler3D uTable; uniform vec4 uLum; uniform vec3 uCoul; uniform float uDoux,uBandes; ${FLOUS}
${pose ? `${POSER} uniform float uTraits;` : ''}
vec3 table(vec3 c,float b){ return texture(uTable,vec3(c.xy*${((N - 1) / N).toFixed(6)}+${(0.5 / N).toFixed(6)},(c.z*${N - 1}.+.5+b*${N}.)/(${N}.*uBandes))).rgb; }
/** Agrandissement sans marches d'escalier, pour une vignette. */
vec4 lisse(vec2 p){ vec2 T=vec2(textureSize(uTex,0)), q=p*T-.5, f=fract(q); q-=f; vec2 a=f*f, b=a*f, w0=(1.-3.*f+3.*a-b)/6., w1=(4.-6.*a+3.*b)/6., w3=b/6., w2=1.-w0-w1-w3, g=w0+w1, h=w2+w3, u=(q-.5+w1/g)/T, v=(q+1.5+w3/h)/T; return (texture(uTex,u)*g.x+texture(uTex,vec2(v.x,u.y))*h.x)*g.y+(texture(uTex,vec2(u.x,v.y))*g.x+texture(uTex,v)*h.x)*h.y; }
void main(){ vec4 s=uDoux>.5?lisse(uv):texture(uTex,uv); vec3 c=s.rgb, a=flou(uv,1.), b=flou(uv,3.), d=flou(uv,5.); ${pose ? `if(uTraits>0.){ // les traits noirs du dessin prennent la couleur de leurs voisins, sauf sur le personnage, l'affichage du jeu et les pseudos écrits en blanc
    vec3 w=c; float y=lum(c), k=0., blanc=0.; for(int i=0;i<2;i++){ vec2 e=i==0?vec2(.0044,0.):vec2(0.,.0044*uAsp); vec3 p=texture(uTex,uv+e).rgb, m=texture(uTex,uv-e).rgb; float g=min(lum(p),lum(m))-y; if(g>k){ k=g; w=(p+m)*.5; } vec3 p1=texture(uTex,uv+e*.5).rgb, m1=texture(uTex,uv-e*.5).rgb; blanc=max(blanc,smoothstep(.80,.90,max(max(min(p.r,min(p.g,p.b)),min(m.r,min(m.g,m.b))),max(min(p1.r,min(p1.g,p1.b)),min(m1.r,min(m1.g,m1.b)))))); }
    if(k>.05) c=mix(c,w,uTraits*(1.-blanc)*smoothstep(.05,.13,k)*(1.-texture(uHud,uv).r)*(1.-.75*smoothstep(.3,.6,texture(uCarte,clamp(uv+texture(uSuivi,uv).xy,0.,1.)).g))); }` : ''} if(uBandes>1.) c=mix(b,c,smoothstep(.004,.018,abs(lum(c-a))+abs(lum(a-b)))); // ciel et aplats : les carrés de la compression disparaissent
  float e=clamp((uv.y-${HAUT})/${LONG},0.,1.)*(uBandes-1.), e0=min(floor(e),max(0.,uBandes-2.)); vec3 o=table(c,e0); if(uBandes>1.) o=mix(o,table(c,e0+1.),e-e0); vec3 y=vec3(lum(c-a),lum(a-b),lum(b-d)); vec2 v=uv-.5;
  o+=dot(y,uLum.xyz)+(c-a-y.x)*uCoul.x+(a-b-y.y)*uCoul.y+(b-d-y.z)*uCoul.z-dot(v,v)*uLum.w*o; ${pose ? 'o=poser(clamp(o,0.,1.),c,a,b);' : ''} sortie=vec4(clamp(o,0.,1.)*s.a,s.a); }`, VIF = vif(false), VIVE = vif(true);

const modeles = new Map(), lum = (a, o) => a[o] * 0.2126 + a[o + 1] * 0.7152 + a[o + 2] * 0.0722;
/** Passage analysé qui contient l'instant s : le style y est bien plus poussé qu'ailleurs, il s'apprend à part. */
const zoneA = (clip, m, s) => (veutRelief(clip.rendu) ? (m.reliefs ?? []).find((z) => s >= z.de - 0.05 && s <= z.a + 0.05) : null) ?? null;
const cleDe = (clip, m, z) => `${m.id}|${JSON.stringify(clip.rendu)}|${z?.id ?? ''}`;
/** Parties des passages [de, a] qui sont dans la zone, ou hors de toutes les zones. */
function garderDans(bornes, clip, m, z) {
  if (z) return bornes.map(([a, b]) => [Math.max(a, z.de), Math.min(b, z.a)]).filter(([a, b]) => b > a);
  let l = bornes; if (veutRelief(clip.rendu)) for (const x of m.reliefs ?? []) l = l.flatMap(([a, b]) => (x.a <= a || x.de >= b ? [[a, b]] : [[a, x.de], [x.a, b]])).filter(([a, b]) => b - a > 0.05); return l;
}
function modele(clip, m, z) { const k = cleDe(clip, m, z); let x = modeles.get(k); if (!x) { if (modeles.size > 24) modeles.delete(modeles.keys().next().value); modeles.set(k, x = { k, vus: new Set(), P: [], v: 0, B: clip.rendu.ambiance > 0 || clip.rendu.fidele > 0 ? 3 : 1 }); } return x; }

/** Image réduite et ses réductions successives : les flous de VIF. */
function reduite(mo, nom, img) { const k = PETIT / Math.max(img.l, img.h), l = Math.max(2, Math.round(img.l * k)), h = Math.max(2, Math.round(img.h * k)), p = mo.cible(nom, l, h, 'RGBA8', true); mo.passe(REDUIRE, p, { uTex: img, uPas: [1 / l, 1 / h] }); mo.mip(p.tex); return p; }

/** Regarde une vignette de plus, sur n'importe quelle partie des passages utilisés dans le montage. Renvoie faux quand il n'y a plus rien à apprendre. */
export function apprendre(mo, clip, m, bornes = [[clip.de, clip.a]]) {
  if (!m || !clip.rendu) return false; const zones = veutRelief(clip.rendu) ? (m.reliefs ?? []).filter((z) => bornes.some(([a, b]) => z.a > a && z.de < b)) : [];
  return [...zones, null].some((z) => { const l = garderDans(bornes, clip, m, z); return l.length > 0 && regarder(mo, clip, m, z, l); });
}
/** Instant qui tombe à la fraction q des passages donnés. */
const placer = (bornes) => { const total = bornes.reduce((s, [a, b]) => s + b - a, 0); return (q) => { let d = q * total; for (const [a, b] of bornes) { if (d <= b - a) return a + d; d -= b - a; } return bornes.at(-1)[1]; }; };
function regarder(mo, clip, m, z, bornes) {
  const v = m.vignettes, x = v?.liste?.length && mo.flottant ? modele(clip, m, z) : null, clarte = clip.rendu.ambiance > 0 || clip.rendu.fidele > 0 ? lumiereDe(m) : null, pose = `${veutRelief(clip.rendu) && !!matieres}|${clarte}`; if (x && x.pose !== pose) { x.pose = pose; x.soir = clip.rendu.ambiance > 0 && (clarte === null || (clarte[0] > 0.4 && clarte[1] < 0.08)); x.vus.clear(); x.P = []; x.fini = false; } // les matières ou la clarté du clip viennent d'arriver : on réapprend, sans perdre la table en attendant
  if (!x || x.vus.size >= IMAGES || x.fini) return false;
  const n = v.liste.length, au = placer(bornes); let i; for (const q of PLACES) { const j = Math.max(0, Math.min(n - 1, Math.floor(au(q) / v.pas))); if (!x.vus.has(j) && v.liste[j]) { i = j; break; } } if (i === undefined) { x.fini = !!m.apercusFaits; return false; }
  x.vus.add(i); const gl = mo.gl, avant = [mo.finesse, mo.zone], s = z ? Math.min(z.a, Math.max(z.de, (i + 0.5) * v.pas)) : (i + 0.5) * v.pas; mo.finesse = 0.99; mo.zone = null; mo.meler(false);
  try {
    const img = { tex: mo.vigVif = mo.envoyer(mo.vigVif, v.liste[i], true), l: v.l, h: v.h }, relief = z ? reliefA(m.id, s) : mo.vite && veutRelief(clip.rendu) ? { z: estimerToile(v.liste[i], s, m.affichage), s, k: 0, u: 0 } : null, st = rendreIA(mo, 'vif', img, clip.rendu, 1, null, relief, img, clarte), p = reduite(mo, 'vif-p', img), c = mo.cible('vif-r', L * 5, H), px = new Uint8Array(L * 5 * H * 4);
    mo.passe(RELEVE, c, { uTex: img, uStyle: st, uPetit: p }); gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo); gl.readPixels(0, 0, L * 5, H, gl.RGBA, gl.UNSIGNED_BYTE, px); x.P.push(px); if (vivesPretes(mo, clip.rendu)) mo.prog(VIVE); // prêt avant l'appui sur Lire
  } catch (e) { console.warn('Style de lecture', e); x.fini = true; return false; } finally { [mo.finesse, mo.zone] = avant; }
  if (x.P.length === 1 || x.P.length % 4 === 0) resoudre(x); else x.attend = true; return true;
}
let LOIN; /** Cases de la table qui sont de l'eau ou un arbre du fond, et leur correction. */
const loin = () => Array.from({ length: N ** 3 }, (_, o) => { const c = [o % N, Math.floor(o / N) % N, Math.floor(o / N / N)].map((v) => v / (N - 1)), v = auLoin(c); return v && [o, v.map((y, k) => y - c[k])]; }).filter(Boolean);
/** Tire la table et les gains des points relevés. */
function resoudre(x) {
  x.attend = false; const n = x.P.length * L * H, S = new Float32Array(n * 3), F = [1, 2, 3, 4].map(() => new Float32Array(n * 3)), R = new Float32Array(n); let q = 0;
  for (const px of x.P) for (let j = 0; j < H; j++) for (let i = 0; i < L; i++, q++) { for (let c = 0; c < 3; c++) { S[q * 3 + c] = px[(j * L * 5 + i) * 4 + c] / 255; for (let k = 0; k < 4; k++) F[k][q * 3 + c] = px[(j * L * 5 + i + L * (k + 1)) * 4 + c] / 255; } R[q] = ((i + 0.5) / L - 0.5) ** 2 + ((j + 0.5) / H - 0.5) ** 2; }
  const [C, ...G] = F, D = G.map((g, k) => { const r = new Float32Array(n * 3), a = k ? G[k - 1] : C; for (let o = 0; o < r.length; o++) r[o] = a[o] - g[o]; return r; }), yl = [0, 0, 0, 0], yc = [0, 0, 0];
  // Place de chaque point dans la table : huit coins et leurs poids. Avec l'ambiance, le ciel change de couleur de haut en bas : une table par hauteur, et le point se partage entre les deux plus proches
  const { B } = x, K = B > 1 ? 16 : 8, N3 = N ** 3, coins = new Uint16Array(n * K), poids = new Float32Array(n * K); for (let p = 0; p < n; p++) { const e = Math.min(1, Math.max(0, (((Math.floor(p / L) % H) + 0.5) / H - HAUT) / LONG)) * (B - 1), e0 = Math.min(Math.floor(e), Math.max(0, B - 2)); const a = [0, 1, 2].map((c) => C[p * 3 + c] * (N - 1)), b = a.map((v) => Math.min(N - 2, Math.floor(v))), f = a.map((v, c) => v - b[c]); for (let k = 0; k < 8; k++) { const d = [k & 1, (k >> 1) & 1, k >> 2]; coins[p * K + k] = e0 * N3 + b[0] + d[0] + N * (b[1] + d[1] + N * (b[2] + d[2])); const w = d.reduce((s, v, c) => s * (v ? f[c] : 1 - f[c]), 1); if (B > 1) { coins[p * K + k + 8] = coins[p * K + k] + N3; poids[p * K + k] = w * (1 - e + e0); poids[p * K + k + 8] = w * (e - e0); } else poids[p * K + k] = w; } }
  const T = new Float32Array(N3 * B * 3), pas = [1, N, N * N], lire = (p, c) => { let s = 0; for (let k = 0; k < K; k++) s += T[coins[p * K + k] * 3 + c] * poids[p * K + k]; return s; }, O = new Float32Array(n * 3);
  for (let tour = 0; tour < 3; tour++) {
    const W = new Float32Array(N3 * B), V = new Float32Array(N3 * B * 3); let moy = [0, 0, 0];
    for (let p = 0; p < n; p++) { const y = D.reduce((s, d, k) => s + lum(d, p * 3) * yl[k], 0), g = 1 - R[p] * yl[3]; for (let c = 0; c < 3; c++) { let e = S[p * 3 + c] - y; for (let k = 0; k < 3; k++) e -= (D[k][p * 3 + c] - lum(D[k], p * 3)) * yc[k]; e = e / g - C[p * 3 + c]; moy[c] += e / n; for (let k = 0; k < K; k++) V[coins[p * K + k] * 3 + c] += e * poids[p * K + k]; } for (let k = 0; k < K; k++) W[coins[p * K + k]] += poids[p * K + k]; }
    if (B > 1 && x.soir) for (const [o, e] of LOIN ??= loin()) for (const t of [0, N3]) { const w = 4 * x.P.length; W[o + t] += w; for (let c = 0; c < 3; c++) V[(o + t) * 3 + c] += w * e[c]; }
    // Les couleurs jamais vues prennent la valeur de leurs voisines
    const dose = 1.5 * x.P.length, E = new Float32Array(N3 * B * 3).map((_, o) => { const w = W[(o / 3) | 0]; return w ? V[o] / w : moy[o % 3]; });
    for (let r = 0; r < 24; r++) for (let t = 0, o = 0; t < B; t++) for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let a = 0; a < N; a++, o++) { const vo = [a > 0 && o - 1, a < N - 1 && o + 1, y > 0 && o - N, y < N - 1 && o + N, z > 0 && o - N * N, z < N - 1 && o + N * N, t > 0 && o - N3, t < B - 1 && o + N3].filter((v) => v !== false); for (let c = 0; c < 3; c++) { let s = 0; for (const v of vo) s += E[v * 3 + c]; E[o * 3 + c] = (V[o * 3 + c] + (dose * s) / vo.length) / (W[o] + dose); } }
    for (let o = 0; o < N3 * B; o++) for (let c = 0; c < 3; c++) T[o * 3 + c] = Math.min(1, Math.max(0, (Math.floor(o / pas[c]) % N) / (N - 1) + E[o * 3 + c]));
    // Gains : ce que la table seule n'explique pas (contraste local, couleurs plus vives, bords assombris)
    const M = Array.from({ length: 4 }, () => [0, 0, 0, 0, 0]), Q = Array.from({ length: 3 }, () => [0, 0, 0, 0]);
    for (let p = 0; p < n; p++) { for (let c = 0; c < 3; c++) O[p * 3 + c] = lire(p, c); const e = [0, 1, 2].map((c) => S[p * 3 + c] - O[p * 3 + c]), ye = e[0] * 0.2126 + e[1] * 0.7152 + e[2] * 0.0722, d = D.map((v) => lum(v, p * 3)), f = [...d, -R[p] * lum(O, p * 3)]; for (let a = 0; a < 4; a++) { for (let b = 0; b < 4; b++) M[a][b] += f[a] * f[b]; M[a][4] += f[a] * ye; } for (let c = 0; c < 3; c++) for (let a = 0; a < 3; a++) { const g = D[a][p * 3 + c] - d[a]; for (let b = 0; b < 3; b++) Q[a][b] += g * (D[b][p * 3 + c] - d[b]); Q[a][3] += g * (e[c] - ye); } }
    regler(M, yl, n); regler(Q, yc, n);
  }
  yl[0] = Math.max(yl[0], 0.15); x.lum = yl; x.coul = yc; x.table = new Uint8Array(N3 * B * 4).map((_, o) => (o % 4 === 3 ? 255 : Math.round(T[(o >> 2) * 3 + (o % 4)] * 255))); x.v++;
}
/** Résout un petit système de moindres carrés ; les gains restent raisonnables. */
function regler(M, vers, n) {
  const k = M.length; for (let a = 0; a < k; a++) M[a][a] += n * 2e-5;
  for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) if (b !== a) { const f = M[b][a] / M[a][a]; for (let c = a; c <= k; c++) M[b][c] -= f * M[a][c]; }
  for (let a = 0; a < k; a++) vers[a] = Math.max(-0.6, Math.min(1.8, M[a][k] / M[a][a]));
}
const PLACES = [0.5, 0.15, 0.85, 0.32, 0.68, 0.03, 0.97, 0.42];
/** Relief estimé d'une vignette. */
function estimerToile(v, s, hud) { const [l, h] = tailleEstimee(v.width, v.height), c = new OffscreenCanvas(l, h), x = c.getContext('2d'); x.drawImage(v, 0, 0, l, h); const d = x.getImageData(0, 0, l, h).data; c.width = 1; return estimer(d, l, h, s, hud ?? null); }
/** Une image du clip avec son style appris, à la taille où elle est montrée. Renvoie null si rien n'a pu être appris. */
export function styleVif(mo, nom, img, clip, m, agrandi, s) {
  if (!m) return null; const z = zoneA(clip, m, s); let x = modele(clip, m, z); if (!x.v && z) { const y = modele(clip, m, null); if (y.v) x = y; } // passage à peine analysé : la table du clip en attendant, plutôt qu'un calcul en pleine lecture
  if (!x.v) { regarder(mo, clip, m, z, garderDans([[clip.de, clip.a]], clip, m, z).concat([[s, s + 0.01]])); if (!x.v) return null; } else if (x.attend) resoudre(x);
  const gl = mo.gl; mo.vifs ??= new Map(); let t = mo.vifs.get(x.k);
  if (t?.v !== x.v) {
    if (!t) { if (mo.vifs.size > 12) { const [k, y] = mo.vifs.entries().next().value; gl.deleteTexture(y.tex); mo.vifs.delete(k); } mo.vifs.set(x.k, t = { tex: gl.createTexture() }); }
    t.v = x.v; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t.tex); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, N, N, N * x.B, 0, gl.RGBA, gl.UNSIGNED_BYTE, x.table);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, f, gl.LINEAR); for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, f, gl.CLAMP_TO_EDGE);
  }
  const k = Math.min(img.basse ? 4 : 1, agrandi, 1920 / Math.max(img.l, img.h)), l = Math.max(2, Math.round((img.l * k) / 2) * 2), h = Math.max(2, Math.round((img.h * k) / 2) * 2), vives = !img.basse && mo.direct && veutRelief(clip.rendu) && vivesPretes(mo, clip.rendu) ? suivreMatieres(mo, nom, img, clip.media, s, clip.rendu, m.affichage ?? null, l) : null, c = mo.cible(nom, l, h), cle = img.version && `${clip.id}|${img.version}|${x.k}|${x.v}|${vives?.uMatiere}`;
  if (!cle || c.cle !== cle) { mo.meler(false); mo.passe(vives ? VIVE : VIF, c, { ...vives, ...(vives && { uTraits: clip.rendu.contours ?? 0 }), uTex: img, uPetit: reduite(mo, `${nom}-p`, img), uTable: t.tex, uBandes: x.B, uLum: img.basse ? [0, ...x.lum.slice(1)] : x.lum, uCoul: img.basse ? [0, ...x.coul.slice(1)] : x.coul, uDoux: img.basse ? 1 : 0 }); c.cle = cle; }
  return { tex: c.tex, l, h, masque: img.masque, version: img.version };
}
