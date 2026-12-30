// Rendu IA, dans l'esprit du DLSS 5 : un réseau de neurones reconstruit les détails quand l'image est agrandie,
// puis une passe refait la lumière et les matières. Tout se calcule sur la puce graphique, image par image.

export const RENDU_NEUTRE = () => ({ details: 0.6, lumiere: 0.65, agrandir: true });
export const RENDUS = {
  naturel: { nom: 'Naturel', details: 0.35, lumiere: 0.3 }, realiste: { nom: 'Réaliste', details: 0.6, lumiere: 0.65 },
  jeu: { nom: 'Jeu vidéo', details: 0.75, lumiere: 0.5 }, extreme: { nom: 'Extrême', details: 1, lumiere: 1 },
};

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
export function reconstruire(mo, cle, img) {
  if (!mo.flottant) return null; const r = preparerReseau(mo); if (!r) { chargerReseau().catch((e) => console.warn(e)); return null; }
  const gl = mo.gl, sortie = mo.cible(cle, img.l * 2, img.h * 2, 'RGBA8', true), taille = [img.l, img.h], nx = Math.ceil(img.l / TUILE), ny = Math.ceil(img.h / TUILE), tl = Math.ceil(img.l / nx), th = Math.ceil(img.h / ny), L = tl + 2 * MARGE, H = th + 2 * MARGE;
  const A = lot(mo, 'ia-a', C, L, H), Z = lot(mo, 'ia-b', C, L, H), S = lot(mo, 'ia-s', 3, L, H), entrees = (x) => Object.fromEntries(x.t.map((t, i) => [`uE${i}`, t]));
  gl.disable(gl.BLEND);
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const X = x * tl, Y = y * th, coin = [X - MARGE, Y - MARGE]; let a = A, b = Z;
    mo.passe(ENTREE, a, { uTex: img, uCoin: coin, uTaille: taille, ...r.entree }); mo.vider(S);
    for (let k = 0; k < COUCHES; k++) {
      if (k) { const m = r.milieu[k - 1]; m.blocs.forEach((t, i) => gl.bindBufferBase(gl.UNIFORM_BUFFER, i, t)); mo.passe(MILIEU, b, { ...entrees(a), uB: m.uB }); [a, b] = [b, a]; }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); mo.passe(BILAN, S, { ...entrees(a), uK: r.bilan[k] }); gl.disable(gl.BLEND);
    }
    const l = Math.min(tl, img.l - X), h = Math.min(th, img.h - Y);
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
export function eclairer(mo, cle, img, { details, lumiere }, taille = [img.l, img.h]) {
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
  const r = mo.cible(cle, Math.round(taille[0]), Math.round(taille[1]), 'RGBA8', true);
  mo.passe(ECLAIRER, r, { uTex: img, uCoefs: coefs, uLarge: g0, uHalo: halo, uPas: [1 / img.l, 1 / img.h], uPas2: [3.5 / l, 3.5 / h], uForce: [details, lumiere], uJour: [-0.25, -1] }); mo.mip(r.tex);
  return r;
}

/** Rendu complet d'une image de clip. `agrandi` : de combien elle est agrandie à l'écran. Renvoie l'image d'origine s'il n'y a rien à faire. */
export function rendreIA(mo, nom, img, r, agrandi, fixe = null) {
  const cle = fixe && `${fixe}|${JSON.stringify(r)}|${agrandi.toFixed(2)}|${mo.l}x${mo.h}|${!!poids}`, garde = mo.rendus.get(nom); if (cle && garde?.cle === cle && garde.tex === img.tex) return { ...garde.r, masque: img.masque };
  let im = img; const plafond = Math.min(3.8e6, (mo.maxTexture / 2) ** 2);
  for (let i = 0; r.agrandir && i < 2 && agrandi > 1.12 && im.l * im.h <= (i ? 2.1e6 : plafond) && Math.max(im.l, im.h) * 2 <= mo.maxTexture; i++) { const x = reconstruire(mo, `${nom}-x${i}`, im); if (!x) break; im = x; agrandi /= 2; }
  const q = Math.min(1, (Math.max(mo.l, mo.h) * 1.5) / Math.max(im.l, im.h)); im = eclairer(mo, `${nom}-ec`, im, r, [Math.max(2, im.l * q), Math.max(2, im.h * q)]);
  if (im === img) return img; const s = { tex: im.tex, l: im.l, h: im.h }; mo.rendus.set(nom, { cle, tex: img.tex, r: s }); return { ...s, masque: img.masque };
}
