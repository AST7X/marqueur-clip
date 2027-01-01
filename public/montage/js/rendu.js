// Rendu IA, dans l'esprit du DLSS 5 : un réseau de neurones reconstruit les détails quand l'image est agrandie,
// puis une passe refait la lumière et les matières. Tout se calcule sur la puce graphique, image par image.

import { realiser } from './realisme.js';
import { matieres } from './matieres.js';
import { ambiancer } from './ambiance.js';
import { fideliser } from './fidele.js';

const SANS_REEL = { hdr: 0, reel: 0, photo: 0, matiere: 0, brume: 0, ambiance: 0, fidele: 0 }, SANS_STYLE = { peinture: 0, couleurs: 0, eclat: 0, contours: 0, ...SANS_REEL };
export const RENDUS = {
  ultra: { nom: 'Ultra réaliste', details: 0.75, lumiere: 0, peinture: 0, couleurs: 0, eclat: 0, contours: 1, hdr: 0, reel: 0.9, photo: 0.5, matiere: 1, brume: 0, ambiance: 0, fidele: 1 },
  soir: { nom: 'Coucher de soleil', details: 0.75, lumiere: 0, peinture: 0, couleurs: 0, eclat: 0, contours: 1, hdr: 0.15, reel: 0.9, photo: 0.8, matiere: 1, brume: 0.3, ambiance: 1, fidele: 0 },
  soleil: { nom: 'Plein soleil', details: 0.75, lumiere: 0, peinture: 0, couleurs: 0, eclat: 0, contours: 1, hdr: 0.35, reel: 0.9, photo: 0.8, matiere: 1, brume: 0.3, ambiance: 0, fidele: 0 },
  hdr: { nom: '4K HDR', details: 0, lumiere: 0, peinture: 0.6, couleurs: 0, eclat: 0, contours: 1, hdr: 1, reel: 0.5, photo: 0, matiere: 1, brume: 0.3, ambiance: 0, fidele: 0 },
  dlss5: { nom: 'Lumineux', details: 0.8, lumiere: 0.8, peinture: 0.8, couleurs: 1, eclat: 1, contours: 1, ...SANS_REEL },
  naturel: { nom: 'Naturel', details: 0.35, lumiere: 0.3, ...SANS_STYLE }, realiste: { nom: 'Réaliste', details: 0.6, lumiere: 0.65, ...SANS_STYLE },
  jeu: { nom: 'Jeu vidéo', details: 0.75, lumiere: 0.5, ...SANS_STYLE }, extreme: { nom: 'Extrême', details: 1, lumiere: 1, ...SANS_STYLE },
};
/** Réglages d'un rendu tout prêt, sans son nom. */
export const reglagesRendu = (nom) => { const { nom: _, ...r } = RENDUS[nom]; return r; };
// Réglages des styles tels qu'ils étaient dans les versions d'avant : un clip fait à ce moment-là passe tout seul au style d'aujourd'hui
const ANCIENS = [[{ details: 0.6, lumiere: 0.65 }, 'ultra', true], [{ details: 0.35, contours: 1, reel: 1, photo: 1, matiere: 0.8, brume: 0.5 }, 'ultra'], [{ details: 0.35, contours: 1, hdr: 0.2, reel: 0.9, photo: 0.8, matiere: 1, brume: 0.4 }, 'ultra'], [{ details: 0.75, contours: 1, hdr: 0.35, reel: 0.9, photo: 0.8, matiere: 1, brume: 0.3 }, 'ultra'], [{ details: 0.75, contours: 1, hdr: 0.15, reel: 0.9, photo: 0.8, matiere: 1, brume: 0.3, ambiance: 1 }, 'ultra']], NOMS = ['details', 'lumiere', 'peinture', 'couleurs', 'eclat', 'contours', 'hdr', 'reel', 'photo', 'matiere', 'brume'];
/** Remet un rendu au goût du jour s'il n'a pas été réglé à la main. Renvoie vrai s'il a changé. */
export function rajeunirRendu(r) {
  if (!r || r.fidele !== undefined) return false; const a = ANCIENS.find(([v, , sansReel]) => r.ambiance === v.ambiance && NOMS.every((k) => (r[k] ?? 0) === (v[k] ?? 0)) && (!sansReel || r.reel === undefined)); if (!a) return false;
  Object.assign(r, reglagesRendu(a[1])); return true;
}
export const RENDU_NEUTRE = () => ({ ...reglagesRendu('ultra'), agrandir: true, cadres: true });

// ---------- Réseau de reconstruction (×2) ----------
// Architecture Anime4K CNN, poids WebSR (licence MIT). C = nombre de textures de 4 canaux par couche.
const C = 2, COUCHES = 7, TUILE = 480, MARGE = 9;
let chargement, poids;
export function chargerReseau() {
  return chargement ??= (async () => {
    const r = await fetch(new URL('../vendor/reconstruction/x2.bin', import.meta.url)); if (!r.ok) throw new Error(`Réseau de reconstruction : ${r.status}`);
    poids = lirePoids(await r.arrayBuffer()); globalThis.dispatchEvent?.(new Event('reseau'));
  })().catch((e) => { chargement = null; throw e; });
}
/** Lit un fichier de poids A4K : { nomDeCouche: { poids, biais } }. */
export function lirePoids(tampon) {
  const v = new DataView(tampon); if (tampon.byteLength < 12 || v.getUint32(0, true) !== 0x4b3441) throw new Error('Fichier de poids illisible');
  const r = {}; let o = 12;
  for (let i = v.getUint32(8, true); i > 0; i--) {
    const n = v.getUint32(o, true), nom = new TextDecoder().decode(new Uint8Array(tampon, o + 4, n)); o += 4 + n;
    const p = v.getUint32(o, true), b = v.getUint32(o + 4, true); o += 8;
    const lire = (k) => { const t = new Float32Array(tampon.slice(o, o + 4 * k)); o += 4 * k; return t; }; r[nom] = { poids: lire(p), biais: lire(b) };
  }
  return r;
}
const suite = (n, f, sep = '') => Array.from({ length: n }, (_, i) => f(i)).join(sep), suffixe = (i) => (i ? String(i) : '');
const TETE = `#version 300 es
precision highp float; precision highp int;
in vec2 uv;
`;
const sorties = (n) => suite(n, (i) => `layout(location=${i}) out vec4 s${i};\n`);
/** Première couche : lit l'image d'origine, à partir du coin uCoin. */
const ENTREE = `${TETE}${sorties(C)}uniform sampler2D uTex; uniform vec2 uCoin; uniform vec2 uTaille; uniform mat4 uK[${9 * C}]; uniform vec4 uB[${C}];
void main(){ vec2 c=uCoin+floor(gl_FragCoord.xy); ${suite(C, (o) => `s${o}=uB[${o}];`)}
  for(int i=0;i<9;i++){ vec2 q=clamp(c+vec2(i/3-1,i%3-1),vec2(0),uTaille-1.); vec4 p=vec4(textureLod(uTex,(q+.5)/uTaille,0.).rgb,1);
    ${suite(C, (o) => `s${o}+=uK[${9 * o}+i]*p;`)} } }`;
/** Couches du milieu : les poids viennent de blocs (trop nombreux pour des uniformes simples sur téléphone). */
const M = 18 * C, B = Math.ceil(C / 2), MILIEU = `${TETE}${sorties(C)}${suite(C, (i) => `uniform sampler2D uE${i};\n`)}${suite(B, (b) => `layout(std140) uniform Poids${b} { mat4 k${b}[${2 * M}]; };\n`)}uniform vec4 uB[${C}];
void main(){ ivec2 c=ivec2(gl_FragCoord.xy), m=textureSize(uE0,0)-1; ${suite(C, (o) => `vec4 r${o}=uB[${o}];`)}
  for(int i=0;i<9;i++){ ivec2 q=clamp(c+ivec2(i/3-1,i%3-1),ivec2(0),m);
    ${suite(C, (e) => `vec4 p${e}=texelFetch(uE${e},q,0), n${e}=max(-p${e},0.); p${e}=max(p${e},0.);\n    `)}${suite(C, (o) => `r${o}+=${suite(C, (e) => `k${o >> 1}[${(o & 1) * M + 9 * e}+i]*p${e}+k${o >> 1}[${(o & 1) * M + 9 * (C + e)}+i]*n${e}`, '+')};\n    `)}}
  ${suite(C, (o) => `s${o}=r${o};`)} }`;
/** Dernière couche, étalée sur toutes les autres : chaque couche ajoute sa part (mélange additif). */
const BILAN = `${TETE}${sorties(3)}${suite(C, (i) => `uniform sampler2D uE${i};\n`)}uniform mat4 uK[${6 * C}];
void main(){ ivec2 c=ivec2(gl_FragCoord.xy); ${suite(C, (e) => `vec4 p${e}=texelFetch(uE${e},c,0), n${e}=max(-p${e},0.); p${e}=max(p${e},0.);`)}
  ${suite(3, (o) => `s${o}=${suite(C, (e) => `uK[${2 * C * o + e}]*p${e}+uK[${2 * C * o + C + e}]*n${e}`, '+')};`)} }`;
/** Range les 4 valeurs de chaque point en carré de 2×2 et les ajoute à l'image agrandie. */
const ASSEMBLER = `${TETE}out vec4 sortie; uniform sampler2D uTex,uR,uV,uBl; uniform vec2 uCoin,uTaille,uMarge,uOrigine; uniform vec4 uB[3];
vec4 cub(float t){ float a=t*t,b=a*t; return vec4(-.5*b+a-.5*t,1.5*b-2.5*a+1.,-1.5*b+2.*a+.5*t,.5*b-.5*a); }
void main(){ ivec2 f=ivec2(gl_FragCoord.xy-uOrigine), c=f/2+ivec2(uMarge); int k=(f.x&1)+(f.y&1)*2;
  vec2 p=uCoin+uMarge+(vec2(f)+.5)*.5-.5, b=floor(p); vec4 x=cub(p.x-b.x), y=cub(p.y-b.y), s=vec4(0);
  for(int j=0;j<4;j++) for(int i=0;i<4;i++) s+=textureLod(uTex,(b+vec2(i-1,j-1)+.5)/uTaille,0.)*x[i]*y[j];
  vec3 d=vec3((texelFetch(uR,c,0)+uB[0])[k],(texelFetch(uV,c,0)+uB[1])[k],(texelFetch(uBl,c,0)+uB[2])[k]);
  float a=clamp(s.a,0.,1.); sortie=vec4(clamp(s.rgb+d*a,0.,a),a); }`;

/** Texture multiple : n textures de 4 canaux écrites en une passe. */
function lot(mo, nom, n, l, h) {
  const gl = mo.gl; let c = mo.lots.get(nom); if (c?.l === l && c.h === h) return c;
  if (c) { c.t.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(c.fbo); }
  c = { l, h, fbo: gl.createFramebuffer(), t: Array.from({ length: n }, () => mo.creerTexture(l, h, null, 'RGBA16F')) };
  gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo); c.t.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(c.t.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  mo.lots.set(nom, c); return c;
}
/** Poids d'un réseau prêts pour la puce. */
function preparerReseau(mo) {
  if (mo.reseau) return mo.reseau; const w = poids; if (!w) return null;
  const gl = mo.gl, colle = (l) => { const t = new Float32Array(l.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of l) { t.set(x, o); o += x.length; } return t; }, noms = (k) => Array.from({ length: C }, (_, i) => (k ? `conv2d_${k}_tf${suffixe(i)}` : `conv2d_tf${suffixe(i)}`));
  const r = { entree: { uK: colle(noms(0).map((n) => w[n].poids)), uB: colle(noms(0).map((n) => w[n].biais)) }, milieu: [], bilan: [], biais: colle([0, 1, 2].map((i) => w[`conv2d_last_tf${suffixe(i)}`].biais)) };
  for (let k = 1; k < COUCHES; k++) {
    const l = noms(k), blocs = [];
    for (let b = 0; b < C; b += 2) { const t = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, t); gl.bufferData(gl.UNIFORM_BUFFER, colle([w[l[b]].poids, w[l[b + 1]].poids]), gl.STATIC_DRAW); blocs.push(t); }
    r.milieu.push({ blocs, uB: colle(l.map((n) => w[n].biais)) });
  }
  for (let k = 0; k < COUCHES; k++) r.bilan.push(colle([0, 1, 2].map((i) => w[`conv2d_last_tf${suffixe(i)}`].poids.subarray(32 * C * k, 32 * C * (k + 1)))));
  const p = mo.prog(MILIEU); for (let b = 0; b < B; b++) gl.uniformBlockBinding(p.id, gl.getUniformBlockIndex(p.id, `Poids${b}`), b);
  return mo.reseau = r;
}
/** Double la définition d'une image. Renvoie null tant que le réseau n'est pas chargé. */
export function reconstruire(mo, cle, img, zone = null) { // zone : [x, y, l, h], seule partie de l'image à refaire
  if (!mo.flottant) return null; const r = preparerReseau(mo); if (!r) { chargerReseau().catch((e) => console.warn(e)); return null; }
  const gl = mo.gl, sortie = mo.cible(cle, img.l * 2, img.h * 2, 'RGBA8', true), taille = [img.l, img.h], [zx, zy, zl, zh] = zone ?? [0, 0, img.l, img.h], nx = Math.ceil(zl / TUILE), ny = Math.ceil(zh / TUILE), tl = Math.ceil(zl / nx), th = Math.ceil(zh / ny), L = tl + 2 * MARGE, H = th + 2 * MARGE;
  const A = lot(mo, 'ia-a', C, L, H), Z = lot(mo, 'ia-b', C, L, H), S = lot(mo, 'ia-s', 3, L, H), entrees = (x) => Object.fromEntries(x.t.map((t, i) => [`uE${i}`, t]));
  mo.meler(false);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const X = zx + x * tl, Y = zy + y * th, coin = [X - MARGE, Y - MARGE]; let a = A, b = Z;
    mo.passe(ENTREE, a, { uTex: img, uCoin: coin, uTaille: taille, ...r.entree }); mo.vider(S);
    for (let k = 0; k < COUCHES; k++) {
      if (k) { const m = r.milieu[k - 1]; m.blocs.forEach((t, i) => gl.bindBufferBase(gl.UNIFORM_BUFFER, i, t)); mo.passe(MILIEU, b, { ...entrees(a), uB: m.uB }); [a, b] = [b, a]; }
      mo.meler(true, gl.ONE, gl.ONE); mo.passe(BILAN, S, { ...entrees(a), uK: r.bilan[k] }); mo.meler(false);
    }
    const l = Math.min(tl, zx + zl - X), h = Math.min(th, zy + zh - Y);
    mo.passe(ASSEMBLER, sortie, { uTex: img, uR: S.t[0], uV: S.t[1], uBl: S.t[2], uCoin: coin, uTaille: taille, uMarge: [MARGE, MARGE], uOrigine: [2 * X, 2 * Y], uB: r.biais }, [2 * X, 2 * Y, 2 * l, 2 * h]);
  }
  mo.mip(sortie.tex); return sortie;
}

// ---------- Lumière et matières ----------
const COMMUN = `${TETE}out vec4 sortie; float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
/** Luminosité et son carré, en petit : sert à séparer les grandes zones de lumière des matières. */
const MESURE = `${COMMUN}uniform sampler2D uTex; uniform vec2 uPas;
void main(){ float a=0.,b=0.; for(int j=-1;j<=1;j+=2) for(int i=-1;i<=1;i+=2){ float l=lum(textureLod(uTex,uv+vec2(i,j)*uPas*.25,0.).rgb); a+=l; b+=l*l; } sortie=vec4(a*.25,b*.25,0,1); }`;
const MOYENNE = `${COMMUN}uniform sampler2D uTex; uniform vec2 uPas;
void main(){ vec4 s=vec4(0); float n=0.; for(int i=-6;i<=6;i++){ float w=exp(-float(i*i)/14.); s+=textureLod(uTex,uv+uPas*float(i),0.)*w; n+=w; } sortie=s/n; }`;
/** Filtre guidé : lisse sans baver par-dessus les contours, donc sans halo. */
const COEFS = `${COMMUN}uniform sampler2D uM1,uM2; uniform vec2 uSeuil;
void main(){ vec2 m=textureLod(uM1,uv,0.).xy, n=textureLod(uM2,uv,0.).xy; float v=max(0.,m.y-m.x*m.x), w=max(0.,n.y-n.x*n.x), a=v/(v+uSeuil.x), b=w/(w+uSeuil.y); sortie=vec4(a,m.x*(1.-a),b,n.x*(1.-b)); }`;
const ECLAIRER = `${COMMUN}uniform sampler2D uTex,uCoefs,uLarge,uHalo; uniform vec2 uPas,uForce,uJour,uPas2;
float socle(vec2 p){ vec4 k=texture(uCoefs,p); return k.z*lum(texture(uTex,p).rgb)+k.w; }
void main(){ vec4 s=texture(uTex,uv); if(s.a<.004){ sortie=s; return; } vec3 c=s.rgb/s.a; float l=lum(c); vec4 k=texture(uCoefs,uv);
  vec4 q=texture(uLarge,uv); float fin=k.x*l+k.y, base=k.z*l+k.w, large=q.z*base+q.w, D=uForce.x, L=uForce.y;
  // Matières : relief moyen et grain fin, en laissant tranquille le bruit des aplats et les contours déjà francs
  vec3 v=(texture(uTex,uv+vec2(uPas.x,0)).rgb+texture(uTex,uv-vec2(uPas.x,0)).rgb+texture(uTex,uv+vec2(0,uPas.y)).rgb+texture(uTex,uv-vec2(0,uPas.y)).rgb)*.25;
  float net=l-lum(v), moyen=fin-base, grain=l-fin, matiere=smoothstep(.004,.03,abs(moyen)+abs(grain));
  float d=net*(.35+.65*matiere)*1.5/(1.+abs(net)*9.)+grain*matiere*1.1/(1.+abs(grain)*8.)+moyen*1.5/(1.+abs(moyen)*5.);
  float y=l+d*D;
  // Lumière : creux assombris (occlusion), zones claires qui rayonnent, relief donné par le sens du jour
  float g=socle(uv+uJour*uPas2)-socle(uv-uJour*uPas2);
  float creux=max(0.,large-base), saillie=max(0.,base-large), relief=g*.9*exp(-g*g*60.);
  float ton=clamp(y,0.,1.); ton=mix(ton,ton*ton*(3.-2.*ton),.42*L);                      // contraste filmique
  ton*=1.-L*.55*creux/(creux+.22)*(1.-.5*ton); ton+=L*(.38*saillie*(1.-ton)+relief*(1.-abs(2.*ton-1.)));
  ton+=L*.05*(1.-smoothstep(0.,.35,y))*smoothstep(.01,.12,y);                // les noirs gardent leurs détails
  float brille=smoothstep(.62,1.,base)*smoothstep(0.,.12,grain+moyen); ton+=L*.22*brille*(1.-ton);
  ton=clamp(ton,0.,1.15); float r=(ton+.012)/(max(l,0.)+.012); r=clamp(r,.25,3.);
  vec3 o=c*r; float m=lum(o), ch=max(o.r,max(o.g,o.b))-min(o.r,min(o.g,o.b)), peau=smoothstep(.02,.12,o.r-o.g)*smoothstep(0.,.1,o.g-o.b)*(1.-smoothstep(.45,.7,ch));
  o=m+(o-m)*(1.+L*.3*(1.-smoothstep(.15,.75,ch))*(1.-.6*peau));
  vec3 h=texture(uHalo,uv).rgb; o+=(1.-clamp(o,0.,1.))*h*h*L*.32;             // la lumière diffuse autour des sources
  o+=L*(vec3(.018,.006,-.016)*smoothstep(.5,1.,m)+vec3(-.010,.0,.016)*(1.-smoothstep(0.,.4,m))*smoothstep(.02,.1,m));
  float x=max(o.r,max(o.g,o.b)); if(x>1.) o=mix(o/x,vec3(1),clamp((x-1.)*.6,0.,.5));  // haute lumière sans changer de teinte
  sortie=vec4(clamp(o,0.,1.)*s.a,s.a); }`;
/** Refait la lumière et les matières d'une image. */
export function eclairer(mo, cle, img, { details = 0, lumiere = 0 }) {
  if (!mo.flottant || !(details > 0 || lumiere > 0)) return img;
  const k = Math.min(1, 480 / Math.max(img.l, img.h)), l = Math.max(8, Math.round(img.l * k)), h = Math.max(8, Math.round(img.h * k)), pas = [1 / l, 1 / h], F = 'RGBA16F';
  const a = mo.cible('ec-a', l, h, F), t = mo.cible('ec-t', l, h, F), petit = mo.cible('ec-1', l, h, F), grand = mo.cible('ec-2', l, h, F), coefs = mo.cible('ec-c', l, h, F);
  const flou = (de, vers, r) => { mo.passe(MOYENNE, t, { uTex: de, uPas: [pas[0] * r, 0] }); mo.passe(MOYENNE, vers, { uTex: t, uPas: [0, pas[1] * r] }); };
  mo.passe(MESURE, a, { uTex: img, uPas: pas }); flou(a, petit, 0.6); flou(a, grand, 3);
  mo.passe(COEFS, coefs, { uM1: petit, uM2: grand, uSeuil: [0.0012, 0.012] }); flou(coefs, coefs, 0.7);
  // Même filtre, bien plus large, sur une image quatre fois plus petite
  const L = Math.max(8, l >> 2), H = Math.max(8, h >> 2), g0 = mo.cible('ec-g0', L, H, F), g1 = mo.cible('ec-g1', L, H, F), g2 = mo.cible('ec-g2', L, H, F), g3 = mo.cible('ec-g3', L, H, F);
  const flouL = (de, vers, r) => { mo.passe(MOYENNE, g1, { uTex: de, uPas: [r / L, 0] }); mo.passe(MOYENNE, vers, { uTex: g1, uPas: [0, r / L * (img.l / img.h)] }); };
  mo.passe(MOYENNE, g0, { uTex: a, uPas: [1 / L / 6, 0] }); flouL(g0, g2, 2.2); mo.passe(COEFS, g3, { uM1: g2, uM2: g2, uSeuil: [0.03, 0.03] }); flouL(g3, g0, 1.2);
  const halo = mo.flouter('ec-h', img, 0.05);
  const r = mo.cible(cle, img.l, img.h, 'RGBA8', true);
  mo.passe(ECLAIRER, r, { uTex: img, uCoefs: coefs, uLarge: g0, uHalo: halo, uPas: [1 / img.l, 1 / img.h], uPas2: [3.5 / l, 3.5 / h], uForce: [details, lumiere], uJour: [-0.25, -1] }); mo.mip(r.tex);
  return r;
}

// ---------- Style lumineux : textures peintes, couleurs et éclat ----------
/** Direction des traits de l'image (tenseur de structure), en réduit. */
const TRAITS = `${COMMUN}uniform sampler2D uTex; uniform vec2 uPas; float L(float x,float y){ return lum(textureLod(uTex,uv+vec2(x,y)*uPas,0.).rgb); }
void main(){ float a=L(-1.,-1.),b=L(0.,-1.),c=L(1.,-1.),d=L(-1.,0.),e=L(1.,0.),f=L(-1.,1.),g=L(0.,1.),h=L(1.,1.); vec2 v=vec2(c+2.*e+h-a-2.*d-f,f+2.*g+h-a-2.*b-c)*.25; sortie=vec4(v.x*v.x,v.y*v.y,v.x*v.y,1); }`;
/** Efface les fins contours noirs des jeux au style dessin animé : agrandit les couleurs claires, puis les ramène à leur place. */
const GOMME = `${COMMUN}uniform sampler2D uTex; uniform vec2 uPas; uniform float uSigne; void main(){ vec4 m=textureLod(uTex,uv,0.)*uSigne; for(int i=1;i<=3;i++) m=max(m,max(textureLod(uTex,uv+uPas*float(i),0.)*uSigne,textureLod(uTex,uv-uPas*float(i),0.)*uSigne)); sortie=m*uSigne; }`;
/** N'efface qu'un vrai trait de dessin : fin dans au moins une direction. Le creux sombre entre deux poutres, plus large, reste sombre. */
const GOMMER = `${COMMUN}uniform sampler2D uTex,uNet; uniform float uForce; uniform vec2 uPas; void main(){ vec4 c=textureLod(uTex,uv,0.), n=textureLod(uNet,uv,0.); float l=lum(c.rgb), d=lum(n.rgb)-l, blanc=min(n.r,min(n.g,n.b)), w=smoothstep(.03,.1,d)*(1.-smoothstep(.34,.46,l))*(1.-smoothstep(.62,.8,l/max(lum(n.rgb),.01)))*(1.-smoothstep(.5,.64,blanc));
  if(w>.01){ float fin=0.; for(int i=0;i<4;i++){ float a=float(i)*.7854; vec2 o=vec2(cos(a),sin(a))*uPas; fin=max(fin,min(lum(textureLod(uTex,uv+o,0.).rgb),lum(textureLod(uTex,uv-o,0.).rgb))-l); } w*=smoothstep(.55,.9,fin/max(d,.01)); } sortie=vec4(mix(c.rgb,n.rgb,uForce*w),c.a); }`;
/** Lisse le long des traits, comme un coup de pinceau : le bruit part, les formes restent. */
const PINCEAU = `${COMMUN}uniform sampler2D uTex,uTraits; uniform vec2 uPas; uniform float uForce;
vec2 sens(vec2 p){ vec3 t=textureLod(uTraits,p,0.).xyz; float d=t.x-t.y, r=sqrt(d*d+4.*t.z*t.z); vec2 v=vec2(d-r,2.*t.z); if(dot(v,v)<1e-12) v=t.x>t.y?vec2(0,1):vec2(1,0); return normalize(v); }
void main(){ vec4 c=textureLod(uTex,uv,0.); if(c.a<.004){ sortie=c; return; } vec4 s=c; float n=1.; vec2 d0=sens(uv);
  for(int k=-1;k<=1;k+=2){ vec2 p=uv, d=d0*float(k); for(int i=1;i<=6;i++){ p+=d*uPas; vec4 q=textureLod(uTex,p,0.); vec3 e=q.rgb-c.rgb; float w=exp(-float(i*i)/22.-dot(e,e)*90.); s+=q*w; n+=w; vec2 v=sens(p); d=dot(v,d)<0.?-v:v; } }
  s/=n; vec3 e=c.rgb-s.rgb; float g=smoothstep(.02,.07,length(e)); sortie=vec4(mix(c.rgb,s.rgb+e*g*.8,uForce),c.a); }`;
/** Creuse les traits en travers : bords nets et volumes sculptés, sans dépasser les couleurs voisines. */
const CISEAU = `${COMMUN}uniform sampler2D uTex,uTraits; uniform vec2 uPas; uniform float uForce;
void main(){ vec4 c=textureLod(uTex,uv,0.); if(c.a<.004){ sortie=c; return; } vec3 t=textureLod(uTraits,uv,0.).xyz; float d=t.x-t.y, r=sqrt(d*d+4.*t.z*t.z); vec2 v=vec2(d+r,2.*t.z); if(dot(v,v)<1e-12) v=t.x>t.y?vec2(1,0):vec2(0,1); v=normalize(v)*uPas;
  vec3 a=textureLod(uTex,uv+v,0.).rgb, b=textureLod(uTex,uv-v,0.).rgb, e=textureLod(uTex,uv+v*2.3,0.).rgb, f=textureLod(uTex,uv-v*2.3,0.).rgb, m=(a+b)*.3+(e+f)*.2, bas=min(c.rgb,min(min(a,b),min(e,f))), haut=max(c.rgb,max(max(a,b),max(e,f)));
  float ani=r/(t.x+t.y+1e-4), g=smoothstep(.00004,.0012,t.x+t.y); vec3 o=c.rgb+(c.rgb-m)*uForce*1.5*g*(.45+.55*ani), jeu=(haut-bas)*.06*g; sortie=vec4(clamp(clamp(o,bas-jeu,haut+jeu),0.,c.a),c.a); }`;
/** Couleurs : ombres bleu-violet, verts vers l'émeraude, jaunes vers l'or, image un peu plus dense pour laisser briller la lumière. */
const TEINTES = `${COMMUN}uniform sampler2D uTex; uniform vec2 uForce;
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); } vec3 gam(vec3 c){ c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
vec3 lab(vec3 c){ vec3 q=pow(max(vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005))),0.),vec3(1./3.)); return vec3(dot(q,vec3(.2104542553,.793617785,-.0040720468)),dot(q,vec3(1.9779984951,-2.428592205,.4505937099)),dot(q,vec3(.0259040371,.7827717662,-.808675766))); }
vec3 rgb(vec3 c){ vec3 q=vec3(c.x+.3963377774*c.y+.2158037573*c.z,c.x-.1055613458*c.y-.0638541728*c.z,c.x-.0894841775*c.y-1.291485548*c.z); q=q*q*q; return vec3(dot(q,vec3(4.0767416621,-3.3077115913,.2309699292)),dot(q,vec3(-1.2684380046,2.6097574011,-.3413193965)),dot(q,vec3(-.0041960863,-.7034186147,1.707614701))); }
float bosse(float h,float c,float l){ float d=mod(h-c+540.,360.)-180.; return exp(-d*d/(l*l)); }
void main(){ vec4 s=textureLod(uTex,uv,0.); if(s.a<.004){ sortie=s; return; } vec3 q=lab(lin(s.rgb/s.a)); float K=uForce.x, E=uForce.y, L=q.x, C=length(q.yz), h=degrees(atan(q.z,q.y));
  float ombre=1.-smoothstep(.42,.74,L); h+=K*(bosse(h,126.,22.)*mix(9.,32.,ombre)+10.*bosse(h,155.,20.)-9.*bosse(h,98.,12.)-8.*bosse(h,285.,16.)); C*=1.+K*(.22*(1.-smoothstep(.1,.24,C))+.12*bosse(h,215.,40.)-.26*bosse(h,125.,32.)-.12*bosse(h,35.,30.));
  C=mix(C,C/(1.+max(0.,C-.07)*2.6),K); float n=clamp((L-.2)/.8,0.,1.); L=mix(L,.2+.73*pow(n,1.5),step(.2,L)*E); L=mix(L,L+(L-.55)*.14*(1.-smoothstep(.75,.95,L)),E);
  vec2 ab=C*vec2(cos(radians(h)),sin(radians(h))); float o=1.-smoothstep(.3,.72,L), chaud=smoothstep(.02,.1,q.z);
  ab+=K*(vec2(.010,-.055)*o*smoothstep(.05,.25,L)*(1.-.55*chaud)+vec2(.006,-.014)*smoothstep(.45,.75,L)*(1.-smoothstep(.88,.98,L))*(1.-chaud));
  vec3 r=rgb(vec3(L,ab)); float m=dot(r,vec3(.2126,.7152,.0722)), x=max(r.r,max(r.g,r.b)), y=min(r.r,min(r.g,r.b)); if(x>1.) r=m+(r-m)*max(0.,(1.-m)/(x-m)); if(y<0.) r=m+(r-m)*m/(m-y); sortie=vec4(gam(clamp(r,0.,1.))*s.a,s.a); }`;
/** Éclat : la lumière déborde des zones claires, enveloppe les silhouettes et voile un peu les lointains. */
const ECLAT = `${COMMUN}uniform sampler2D uTex,uH0,uH1,uH2,uH3; uniform float uForce;
void main(){ vec4 s=textureLod(uTex,uv,0.); if(s.a<.004){ sortie=s; return; } vec3 c=s.rgb/s.a, a=texture(uH0,uv).rgb, b=texture(uH1,uv).rgb, d=texture(uH2,uv).rgb, e=texture(uH3,uv).rgb; float l=lum(c);
  float clair=smoothstep(.45,.95,l); vec3 o=c+(c-a)*.4*uForce;                              // contours qui claquent
  o=mix(o,b,.12*uForce*(1.-.8*clair));                                                  // voile de diffusion, comme un filtre de cinéma
  vec3 v=b*b*.6+d*d*.55+e*e*.4; float m=lum(v); v=max(vec3(0),m+(v-m)*1.45);             // plus c'est clair, plus ça déborde
  o*=1.+uForce*.55*(lum(e)-.42);                                                         // grandes nappes de lumière et d'ombre
  o+=uForce*(b*max(0.,lum(b)-l)*.62+d*max(0.,lum(d)-l)*.32); o=mix(o,o*o*(3.-2.*o),.22*uForce);                               // lumière qui enveloppe les formes sombres
  o=1.-(1.-clamp(o,0.,1.))*(1.-clamp(v*uForce*.6*(1.-.9*clair),0.,.9)); vec2 z=uv-.5; o*=1.-uForce*.3*smoothstep(.2,.62,dot(z,z)*1.2); o+=uForce*vec3(.020,.026,.050)*(1.-smoothstep(0.,.4,lum(o))); sortie=vec4(clamp(o,0.,1.)*s.a,s.a); }`;
/** 4K HDR : chaque échelle de détail est renforcée, la couleur bien plus que la lumière ; les bords déjà francs le sont peu, donc sans gros halo. Puis tons denses, ciel turquoise et rouges vifs. */
const HDR = `${COMMUN}uniform sampler2D uTex,uH0,uH1,uH2,uH3,uDose; uniform float uForce,uParZone; uniform vec4 uGL,uGC;
float monte(float y,float g,float k,float s){ if(y<0.) k*=2.4; return y*g/(1.+abs(y)*k)*smoothstep(0.,s,abs(y)); }
vec3 teinte(vec3 d,float g,float k,float s){ vec3 c=d-lum(d); float m=length(c); return c*g/(1.+m*k)*smoothstep(0.,s,m); }
float azur(vec3 c){ return smoothstep(.035,.095,length(c-lum(c)))*smoothstep(.02,.1,c.b-c.r)*smoothstep(-.02,.07,c.b-c.g); }
void main(){ vec4 s=textureLod(uTex,uv,0.); if(s.a<.004){ sortie=s; return; } vec3 c=s.rgb/s.a, a=texture(uH0,uv).rgb, b=texture(uH1,uv).rgb, d=texture(uH2,uv).rgb, e=texture(uH3,uv).rgb;
  float F=uForce*mix(1.,texture(uDose,uv).r,uParZone); float vie=abs(lum(c-a))+abs(lum(a-b))+abs(lum(b-d)), plat=1.-smoothstep(.008,.03,vie); c=mix(c,b,plat*.85*F); // aplats et ciel : les carrés de la compression disparaissent
  float l=lum(c), y=l+F*mix(1.,.25+.75*smoothstep(.02,.14,l),uParZone)*(monte(lum(c-a),uGL.x,5.,.006)+monte(lum(a-b),uGL.y,5.,.008)+monte(lum(b-d),uGL.z,4.,.012)+monte(lum(d-e),uGL.w,3.,.016));
  y=clamp(y,0.,1.15); y-=F*.52*y*max(0.,1.-y)*max(0.,1.-y); // tons moyens plus denses, lumières gardées
  vec3 k=(c-l)*mix(1.,clamp((y+.05)/(l+.05),.3,2.2),.75)+F*(teinte(c-a,uGC.x,5.,.007)+teinte(a-b,uGC.y,5.,.006)+teinte(b-d,uGC.z,4.,.01)+teinte(d-e,uGC.w,3.,.014));
  // Ciel et ombres bleues vers l'azur, verts plus profonds, rouges plus vifs
  float bleu=azur(c)*mix(.12,1.,azur(e))*(1.-uParZone), rouge=smoothstep(.1,.35,c.r-max(c.g,c.b)), vert=smoothstep(.02,.12,c.g-max(c.r,c.b)), r=length(k);
  k=mix(k,vec3(-.713,.143,.686)*clamp(r*2.3,.4,max(r,.5)),bleu*.92*F); y*=1.-F*(.09*bleu*smoothstep(.45,.7,l)+.2*vert); k*=1.+F*(.22*rouge-.2*vert); k+=F*vert*vec3(-.022,.004,.012); vec3 o=y+k-lum(k);
  float m=lum(o), x=max(o.r,max(o.g,o.b)), n=min(o.r,min(o.g,o.b)); if(x>1.) o=m+(o-m)*max(.35,(1.-m)/max(x-m,1e-3)); if(n<0.) o=m+(o-m)*max(.35,m/max(m-n,1e-3));
  sortie=vec4(clamp(o,0.,1.)*s.a,s.a); }`;
/** Applique le 4K HDR à une image et le range dans `cle`. */
function pousser(mo, cle, im, force, dose = null) {
  mo.mip(im.tex); const f = [0.0011, 0.0032, 0.009, 0.026].map((r, i) => mo.flouter(`hd-${i}`, im, r)), c = travail(mo, cle, im.l, im.h);
  mo.passe(HDR, c, { uTex: im, uH0: f[0], uH1: f[1], uH2: f[2], uH3: f[3], uForce: force, uDose: dose, uParZone: dose ? 1 : 0, uGL: [1.5, 0.85, 0.6, 0.3], uGC: [3.6, 3.2, 1.9, 0.6] }); mo.mip(c.tex); return c;
}
/** Image de travail avec ses réductions, complète dès sa création : sinon la puce graphique la lit en noir. */
const travail = (mo, cle, l, h) => { const c = mo.cible(cle, l, h, 'RGBA8', true); if (!c.complete) { mo.mip(c.tex); c.complete = true; } return c; };
/** Image sans les contours noirs. */
function gommer(mo, cle, img, force) {
  const e = 0.9 * (0.3 + (0.7 * Math.max(img.l, img.h)) / 1920), a = travail(mo, `${cle}-go`, img.l, img.h), b = mo.cible('st-g', img.l, img.h); let de = img;
  for (const signe of [1, -1]) { mo.passe(GOMME, a, { uTex: de, uPas: [e / img.l, 0], uSigne: signe }); mo.passe(GOMME, b, { uTex: a, uPas: [0, e / img.h], uSigne: signe }); de = b; }
  mo.passe(GOMMER, a, { uTex: img, uNet: b, uForce: force, uPas: [(3.6 * e) / img.l, (3.6 * e) / img.h] }); mo.mip(a.tex); return a;
}
/** Applique le style : { peinture, couleurs, eclat } de 0 à 1. Deux images seulement servent à tour de rôle, car en 4K chacune pèse lourd : avec `reprise`, celle qui arrive est réutilisée. */
export function styliser(mo, cle, img, { peinture = 0, couleurs = 0, eclat = 0 }, reprise = false) {
  if (!mo.flottant || !(peinture > 0 || couleurs > 0 || eclat > 0)) return img;
  const { l: W, h: H } = img, A = travail(mo, 'st-1', W, H), B = reprise ? img : travail(mo, `${cle}-st`, W, H), e = Math.max(0.35, Math.max(W, H) / 1920); let im = img;
  const suite = (prog, val) => { const c = im === A ? B : A; mo.passe(prog, c, { uTex: im, ...val }); im = c; };
  if (peinture > 0) {
    const k = Math.min(1, 960 / Math.max(W, H)), l = Math.max(8, Math.round(W * k)), h = Math.max(8, Math.round(H * k)), a = mo.cible('st-t', l, h, 'RGBA16F'), b = mo.cible('st-u', l, h, 'RGBA16F'), pas = [e / W, e / H];
    mo.passe(TRAITS, a, { uTex: im, uPas: [1 / l, 1 / h] }); mo.passe(MOYENNE, b, { uTex: a, uPas: [0.6 / l, 0] }); mo.passe(MOYENNE, a, { uTex: b, uPas: [0, 0.6 / h] });
    suite(PINCEAU, { uTraits: a, uPas: pas, uForce: peinture }); suite(CISEAU, { uTraits: a, uPas: pas.map((x) => x * 1.2), uForce: peinture });
  }
  if (!(couleurs > 0 || eclat > 0)) { mo.mip(im.tex); return im; }
  suite(TEINTES, { uForce: [couleurs, eclat] }); mo.mip(im.tex);
  const halos = [0.004, 0.014, 0.045, 0.13].map((r, i) => mo.flouter(`st-h${i}`, im, r)); suite(ECLAT, { uH0: halos[0], uH1: halos[1], uH2: halos[2], uH3: halos[3], uForce: eclat });
  mo.mip(im.tex); return im;
}

/** Vrai si ce rendu a besoin du relief du clip. */
export const veutRelief = (r) => !!r && (r.reel > 0 || r.photo > 0 || r.matiere > 0 || r.brume > 0);
/** Rend à une image agrandie les détails de l'original, plus fins que la taille où le style a été calculé. Les traits sombres effacés par « contours » ne reviennent pas. */
const DETAILLER = `${COMMUN}uniform sampler2D uTex,uOrig,uPetit; uniform float uSombre; void main(){ vec4 s=texture(uTex,uv), o=textureLod(uOrig,uv,0.), p=textureLod(uPetit,uv,0.); float a=max(lum(p.rgb),.02), k=clamp(lum(s.rgb)/a,.3,1.6); vec3 d=o.rgb-p.rgb; float l=lum(d); d*=l<0.?uSombre:1.; sortie=vec4(clamp(s.rgb+d*k,0.,s.a),s.a); }`;
/**
 * Rendu complet d'une image de clip, calculé à la taille de `img`. `agrandi` : de combien elle est ensuite agrandie à l'écran. `fixe` : ce qui identifie l'image,
 * pour ne pas la recalculer quand la vidéo n'a pas avancé. `orig` : l'image d'origine, plus grande, si `img` en est une réduction. Renvoie `img` s'il n'y a rien à faire.
 */
export function rendreIA(mo, nom, img, r, agrandi, fixe = null, relief = null, orig = img, clarte = null) {
  const besoin = Math.max(img.l, img.h) * agrandi, plein = mo.finesse >= 1, cle = fixe && `${fixe}|${img.l}|${JSON.stringify(r)}|${plein && agrandi.toFixed(2)}|${mo.zone?.r}|${!!poids}|${!!matieres}|${relief?.z.id}|${clarte}`, garde = mo.rendus.get(nom); if (cle && garde?.cle === cle && garde.tex === img.tex) return { ...garde.r, masque: img.masque };
  let im = r.contours > 0 ? gommer(mo, nom, img, r.contours) : img; im = eclairer(mo, `${nom}-ec`, im, r); im = styliser(mo, nom, im, r, im !== img);
  if (relief && mo.flottant && veutRelief(r)) { im = realiser(mo, nom, im, img, relief, r, mo.cible(`${nom}-re`, im.l, im.h, 'RGBA8', true)); mo.mip(im.tex); }
  if (r.hdr > 0 && mo.flottant) im = pousser(mo, `${nom}-hd`, im, r.hdr, relief && veutRelief(r) ? mo.cibles.get('rl-dose') : null);
  if (r.ambiance > 0 && mo.flottant) { im = ambiancer(mo, im, img, r.ambiance, { relief: relief && veutRelief(r) ? { hud: mo.reel?.etats.get(nom)?.hud } : null, cadres: r.cadres !== false, clarte }, travail(mo, `${nom}-am`, im.l, im.h)); mo.mip(im.tex); }
  if (r.fidele > 0 && mo.flottant) { im = fideliser(mo, im, img, r.fidele, { relief: relief && veutRelief(r) ? { hud: mo.reel?.etats.get(nom)?.hud } : null, cadres: r.cadres !== false, clarte, contours: r.contours ?? 0 }, travail(mo, `${nom}-fi`, im.l, im.h)); mo.mip(im.tex); }
  // Agrandissement : d'abord avec les vrais détails de la vidéo s'il en reste, puis avec le réseau de neurones
  if (plein) {
    const zone = mo.zone, a = (l, h) => { if (!zone) return null; const [x, y, w, H] = zone.r, kx = l / zone.l, ky = h / zone.h, X = Math.floor(x * kx), Y = Math.floor(y * ky); return [X, Y, Math.min(l, Math.ceil((x + w) * kx)) - X, Math.min(h, Math.ceil((y + H) * ky)) - Y]; }; mo.zone = null; const grand = Math.min(Math.max(orig.l, orig.h), Math.ceil(besoin / 64) * 64), cote = () => Math.max(im.l, im.h), plafond = Math.min(3.8e6, (mo.maxTexture / 2) ** 2);
    if (grand > cote() * 1.12) { const k = grand / Math.max(orig.l, orig.h), g = mo.cible(`${nom}-de`, Math.round(orig.l * k), Math.round(orig.h * k), 'RGBA8', true); if (zone) mo.zone = { l: g.l, h: g.h, r: a(g.l, g.h) }; mo.passe(DETAILLER, g, { uTex: im, uOrig: orig, uPetit: img, uSombre: 1 - 0.8 * (r.contours ?? 0) }); mo.zone = null; mo.mip(g.tex); im = g; }
    for (let i = 0; r.agrandir && i < 2 && besoin > cote() * 1.12 && im.l * im.h <= (i ? 2.1e6 : plafond) && cote() * 2 <= mo.maxTexture; i++) { const x = reconstruire(mo, `${nom}-x${i}`, im, a(im.l, im.h)); if (!x) break; im = x; }
    mo.zone = zone;
  }
  if (im === img) return img; const s = { tex: im.tex, l: im.l, h: im.h, version: img.version }; mo.rendus.set(nom, { cle, tex: img.tex, r: s }); return { ...s, masque: img.masque };
}
