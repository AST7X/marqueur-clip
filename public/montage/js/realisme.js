// Rendu « Ultra réaliste » : la lumière, les ombres, la brume et les matières suivent le relief mesuré par relief.js.
import { accroche } from './sol.js';
const TETE = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; out vec4 sortie; float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
/** Relief recalé sur l'image affichée, à partir des deux mesures qui l'entourent, avec la luminosité pour l'affiner ensuite. */
const RECALER = `${TETE}uniform sampler2D uTex,uD0,uD1,uF0,uF1; uniform vec3 uN0,uN1; uniform float uU; uniform vec2 uPas;
void main(){ float y=0.; for(int j=-1;j<=1;j+=2) for(int i=-1;i<=1;i+=2) y+=lum(texture(uTex,uv+vec2(i,j)*uPas*.25).rgb)*.25;
  vec3 a=texture(uF0,uv).xyz, b=texture(uF1,uv).xyz; float p=(1.-uU)*(1.-smoothstep(.06,.18,a.z)+.04), q=uU*(1.-smoothstep(.06,.18,b.z)+.04);
  float d0=(texture(uD0,uv+a.xy).r*uN0.x-uN0.y)*uN0.z, d1=(texture(uD1,uv+b.xy).r*uN1.x-uN1.y)*uN1.z, d=clamp((d0*p+d1*q)/(p+q),0.,1.2); sortie=vec4(y,d,y*y,y*d); }`;
const MOYENNE = `${TETE}uniform sampler2D uTex; uniform vec2 uPas; void main(){ vec4 s=vec4(0); float n=0.; for(int i=-6;i<=6;i++){ float w=exp(-float(i*i)/14.); s+=textureLod(uTex,uv+uPas*float(i),0.)*w; n+=w; } sortie=s/n; }`;
/** Filtre guidé : le relief prend les contours nets de l'image. */
const COEFS = `${TETE}uniform sampler2D uM; void main(){ vec4 m=textureLod(uM,uv,0.); float a=(m.w-m.x*m.y)/(max(0.,m.z-m.x*m.x)+.002); sortie=vec4(a,m.y-a*m.x,0,1); }`;
const LOIN = `${TETE}uniform sampler2D uTex,uAB; uniform vec2 uPas; void main(){ float y=0.; for(int j=-1;j<=1;j+=2) for(int i=-1;i<=1;i+=2) y+=lum(texture(uTex,uv+vec2(i,j)*uPas*.25).rgb)*.25; vec2 k=texture(uAB,uv).xy; float d=clamp(k.x*y+k.y,0.,1.2); sortie=vec4(-log(d+.07),d,0,1); }`;
/** Pente de la surface, creux (occlusion) et ciel. */
const FORME = `${TETE}uniform sampler2D uL0,uL1,uL2,uL3,uTex; uniform vec2 uPas; uniform float uAsp;
vec3 pt(vec2 p){ float z=1./(texture(uL1,p).y+.07); return vec3((p.x-.5)/.9*z,(p.y-.5)/.9/uAsp*z,z); }
void main(){ vec3 x=pt(uv+vec2(uPas.x,0))-pt(uv-vec2(uPas.x,0)), y=pt(uv+vec2(0,uPas.y))-pt(uv-vec2(0,uPas.y)), n=normalize(cross(y,x)+vec3(0,0,-1e-7)); if(dot(n,pt(uv))>0.) n=-n;
  vec4 a=texture(uL0,uv), b=texture(uL1,uv), c=texture(uL2,uv), e=texture(uL3,uv); vec3 t=texture(uTex,uv).rgb; float bleu=smoothstep(.0,.09,t.b-t.g)*smoothstep(.3,.5,t.b), ciel=max(1.-smoothstep(.015,.045,b.y),(1.-smoothstep(.2,.42,b.y))*bleu*smoothstep(.75,.35,uv.y)), creux=clamp((a.x-b.x)*3.6,0.,1.)*.3+clamp((a.x-c.x)*3.6,0.,1.)*.35+clamp((a.x-e.x)*3.6,0.,1.)*.35;
  n=normalize(mix(n,vec3(0,0,-1),ciel)); sortie=vec4(n.xy,min(creux,.6)*smoothstep(.03,.12,a.y)*(1.-ciel),ciel); }`;
const REEL = `${TETE}uniform sampler2D uTex,uFlou,uHalo,uAB,uForme,uBruit,uHud; uniform mat4 uSolA,uSolB; uniform vec4 uForce; uniform vec3 uSoleil; uniform vec2 uPas,uPoids; uniform float uAsp,uCadres,uGraine;
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); } vec3 gam(vec3 c){ c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
vec3 lab(vec3 c){ vec3 q=pow(max(vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005))),0.),vec3(1./3.)); return vec3(dot(q,vec3(.2104542553,.793617785,-.0040720468)),dot(q,vec3(1.9779984951,-2.428592205,.4505937099)),dot(q,vec3(.0259040371,.7827717662,-.808675766))); }
vec3 rgb(vec3 c){ vec3 q=vec3(c.x+.3963377774*c.y+.2158037573*c.z,c.x-.1055613458*c.y-.0638541728*c.z,c.x-.0894841775*c.y-1.291485548*c.z); q=q*q*q; return vec3(dot(q,vec3(4.0767416621,-3.3077115913,.2309699292)),dot(q,vec3(-1.2684380046,2.6097574011,-.3413193965)),dot(q,vec3(-.0041960863,-.7034186147,1.707614701))); }
float bosse(float h,float c,float l){ float d=mod(h-c+540.,360.)-180.; return exp(-d*d/(2.*l*l)); }
vec2 suivi(mat4 m,vec2 p){ vec4 q=m*vec4(p-.5,1,0); return q.xy/q.z; }
float alea(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+uGraine); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 L(float x,float y){ return texture(uTex,uv+vec2(x,y)*uPas).rgb; }
vec4 bruit(vec2 p,float t){ return textureLod(uBruit,p/(512.*t),max(0.,log2(uPas.x*1920./t)))*7.-3.5; }
float etage(vec2 p,float n,float sol){ float t=pow(1.65,n)*.34; vec4 b=bruit(p,t), f=bruit(p*1.07+91.,t*.44); return mix(b.z*.62+f.z*.42,b.x*.68+f.x*.55,sol)+b.y*.30; }
float matiere(vec2 p,float n,float sol){ float k=floor(n); return mix(etage(p+k*37.,k,sol),etage(p+k*37.+37.,k+1.,sol),n-k); }
void main(){ vec4 s=texture(uTex,uv); if(s.a<.004){ sortie=s; return; } vec3 c=s.rgb/s.a; float y=lum(c); vec4 g=texture(uForme,uv); vec2 ab=texture(uAB,uv).xy; float jeu=1.-texture(uHud,uv).r*uCadres, d=clamp(ab.x*y+ab.y,0.,1.2), z=1./(d+.07), ciel=g.w, terre=(1.-ciel)*jeu;
  float loin=smoothstep(4.,11.,z)*terre*.55*uForce.x; vec3 cf=mix(c,texture(uFlou,uv).rgb/s.a,loin), I=lin(cf);
  // Surface : pente du relief, plus les petits creux et bosses visibles dans l'image
  vec3 n=vec3(g.xy,-sqrt(max(0.,1.-dot(g.xy,g.xy)))); vec2 e=vec2(lum(L(1.2,0.))-lum(L(-1.2,0.)),lum(L(0.,1.2))-lum(L(0.,-1.2))); e*=1.-smoothstep(.12,.4,length(e)); n=normalize(vec3(n.xy-e*1.5*terre,n.z));
  float sol=smoothstep(.25,.7,-g.y), jour=max(0.,dot(n,uSoleil)), haut=.5-.5*n.y;
  vec3 lum1=(.06+1.78*jour)*vec3(1.16,1.,.80)*.72+(.30+.5*haut)*vec3(.74,.92,1.22)*.66; float k=.85*uForce.x*smoothstep(.03,.2,d)*terre; vec3 o=I*mix(vec3(1),lum1,k)*(1.-g.z*uForce.x*jeu*vec3(1,.97,.9));
  // Couleurs d'une photo : verts moins fluo, ciel moins violet
  vec3 q=lab(o); float C=length(q.yz), h=degrees(atan(q.z,q.y)); float vert=bosse(h,135.,30.), viol=bosse(h,305.,30.), cyan=bosse(h,215.,30.), brun=bosse(h,50.,25.);
  float D=uForce.y; h+=D*(-7.*vert-44.*viol*max(ciel,.35)+20.*cyan); float C2=C*(1.-D*(.10+.16*vert+(.2+.28*ciel)*viol+.22*cyan)); C2=mix(C2,C2/(1.+C2*1.3),D); q.x*=1.+D*(.05*ciel-.09*vert);
  o=max(rgb(vec3(q.x,C2*vec2(cos(radians(h)),sin(radians(h))))),0.);
  // Matières : brins d'herbe, feuillage, terre, à la taille que donne la distance
  float plat=1.-smoothstep(.06,.24,length(c-(L(3.,0.)+L(-3.,0.)+L(0.,3.)+L(0.,-3.))*.25)*1.7), m=(vert+brun*.35)*mix(.55,1.,sol)*smoothstep(.02,.06,C)*plat*max(terre,(1.-ciel)*sol*(1.-smoothstep(.05,.13,length(c-texture(uHalo,uv).rgb))))*smoothstep(.02,.1,d)*uForce.z;
  if(m>.01){ vec2 T=vec2(1920.,1920./uAsp); float nv=clamp(log2(max(d,.001)/.1)*1.38,0.,4.6); float t=matiere(suivi(uSolA,uv)*T+1024.,nv,sol)*uPoids.x+matiere(suivi(uSolB,uv)*T+1235.,nv,sol)*uPoids.y; o*=exp(.40*m*t-.02*m); o=mix(o,o*vec3(1.06,1.02,.82),clamp(m*t*.25,0.,.5)); }
  // Air : le lointain se fond dans la lumière du ciel
  float voile=(1.-exp(-max(z-2.2,0.)*.05))*.75*uForce.w*(1.-.85*ciel)*jeu; o=mix(o,vec3(.50,.58,.69),voile);
  vec3 ha=lin(texture(uHalo,uv).rgb); o+=ha*ha*.16*uForce.x;
  o*=.82; o=mix(vec3(lum(o)),o,1.06); vec3 film=clamp(o*(2.51*o+.03)/(o*(2.43*o+.59)+.14),0.,1.); vec3 r=mix(c,gam(film),max(uForce.x,uForce.y)); vec2 v=uv-.5; r*=1.-uForce.x*.42*(v.x*v.x+v.y*v.y*.6);
  r+=(alea(gl_FragCoord.xy)+alea(gl_FragCoord.yx+17.)-1.)*.016*uForce.x*(1.-r);
  sortie=vec4(clamp(r,0.,1.)*s.a,s.a); }`;

/** Motif qui se répète sans raccord : brins (rouge), taches douces (vert), grain (bleu). Valeurs centrées sur 0,5. */
function motif() {
  const N = 512, hasard = (g) => () => { g = (g + 0x6d2b79f5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, r = new Uint8Array(N * N * 4).fill(255);
  [[0.7, 2.4], [6, 6], [0.9, 0.9]].forEach(([sx, sy], canal) => {
    const f = hasard(canal * 97 + 5); let a = Float32Array.from({ length: N * N }, () => f() + f() + f() - 1.5);
    for (const [s, dx, dy] of [[sx, 1, 0], [sy, 0, 1]]) { const R = Math.ceil(s * 3), w = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * s * s))), b = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let v = 0; for (let k = -R; k <= R; k++) v += w[k + R] * a[((y + dy * k + N) % N) * N + ((x + dx * k + N) % N)]; b[y * N + x] = v; } a = b; }
    let e = 0; for (const v of a) e += v * v; e = Math.sqrt(e / a.length); for (let i = 0; i < a.length; i++) r[i * 4 + canal] = Math.max(0, Math.min(255, (a[i] / e / 7 + 0.5) * 255));
  }); return { N, r };
}
const pourPuce = (m) => [m[0], m[3], m[6], 0, m[1], m[4], m[7], 0, m[2], m[5], m[8], 0, 0, 0, 0, 1];
let motifFait;
/** Applique le rendu réaliste à im. `orig` : l'image du clip, qui sert à mesurer les mouvements. R : résultat de reliefA. */
export function realiser(mo, nom, im, orig, R, { reel = 1, photo = 1, matiere = 0.8, brume = 0.5, cadres = true }, vers) {
  const gl = mo.gl, { z, k, u } = R, F16 = 'RGBA16F', W = im.l, H = im.h, asp = W / H; mo.reel ??= { motif: null, etats: new Map(), n: 0 };
  if (!mo.reel.motif) { const { N, r } = motifFait ??= motif(), t = mo.reel.motif = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, r); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  let e = mo.reel.etats.get(nom); if (e?.id !== z.id) { if (e) oublierEtat(mo, e); mo.reel.etats.set(nom, e = { id: z.id, cles: new Map(), hud: null }); }
  const cle = (i) => {
    let c = e.cles.get(i); if (c) return c; for (const [j, x] of e.cles) if (Math.abs(j - i) > 1) { gl.deleteTexture(x.d); gl.deleteTexture(x.im.tex); e.cles.delete(j); }
    const d = gl.createTexture(), f = Float32Array.from(z.D[i], (v) => v / 65535); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, z.l, z.h, 0, gl.RED, gl.FLOAT, f); mo.parametres(false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    e.cles.set(i, c = { d, im: { tex: mo.creerTexture(z.rl, z.rh, z.I[i]), l: z.rl, h: z.rh }, n: [z.E[i], z.bas[i], 1 / (z.haut[i] - z.bas[i])] }); return c;
  };
  if (z.hud && !e.hud) { e.hud = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.hud); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, z.hud.l, z.hud.h, 0, gl.RED, gl.UNSIGNED_BYTE, z.hud.d); mo.parametres(false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
  const A = cle(k), Z = u > 0 ? cle(k + 1) : A, n = ++mo.reel.n, cote = Math.min(384, mo.coteFlux), f0 = mo.flux('rl0', orig, A.im, 0, n, cote), f1 = Z === A ? f0 : mo.flux('rl1', orig, Z.im, 0, n, cote);
  const sol = accroche(z.sol, R.s), phase = R.s - Math.floor(R.s), pa = 1 - Math.abs(2 * phase - 1), pb = 1 - pa, pn = Math.hypot(pa, pb);
  const l = Math.min(640, W), h = Math.max(8, Math.round(l / asp)), pas = [1 / l, 1 / h], t = (x) => mo.cible(`rl-${x}`, l, h, F16), flou = (de, a, r, b = a) => { mo.passe(MOYENNE, t('t'), { uTex: de, uPas: [pas[0] * r, 0] }); mo.passe(MOYENNE, b, { uTex: t('t'), uPas: [0, pas[1] * r] }); };
  gl.disable(gl.BLEND); mo.passe(RECALER, t('a'), { uTex: im, uD0: A.d, uD1: Z.d, uF0: f0, uF1: f1, uN0: A.n, uN1: Z.n, uU: u, uPas: pas }); flou(t('a'), t('b'), 1.25); mo.passe(COEFS, t('a'), { uM: t('b') }); flou(t('a'), t('ab'), 1);
  mo.passe(LOIN, t('l0'), { uTex: im, uAB: t('ab'), uPas: pas }); flou(t('l0'), t('l1'), 0.5); flou(t('l1'), t('l2'), 1.5);
  const pl = Math.max(8, l >> 2), ph = Math.max(8, h >> 2), p1 = mo.cible('rl-p1', pl, ph, F16), p2 = mo.cible('rl-p2', pl, ph, F16); mo.passe(MOYENNE, p1, { uTex: t('l2'), uPas: [1.1 / pl, 0] }); mo.passe(MOYENNE, p2, { uTex: p1, uPas: [0, 1.1 / ph] });
  mo.passe(FORME, t('f'), { uL0: t('l0'), uL1: t('l1'), uL2: t('l2'), uL3: p2, uTex: im, uPas: pas, uAsp: asp });
  mo.passe(REEL, vers, { uTex: im, uFlou: mo.flouter('rl-df', im, 0.0035), uHalo: mo.flouter('rl-ha', im, 0.03), uAB: t('ab'), uForme: t('f'), uBruit: mo.reel.motif, uSolA: pourPuce(sol.A), uSolB: pourPuce(sol.B), uHud: e.hud, uForce: [reel, photo, matiere, brume * 1.4], uSoleil: [-0.62, -0.62, -0.48], uPas: [Math.max(1, W / 1920) / W, Math.max(1, W / 1920) / H], uPoids: [pa / pn, pb / pn], uAsp: asp, uCadres: cadres ? 1 : 0, uGraine: (n % 97) / 97 });
  return vers;
}
function oublierEtat(mo, e) { const { gl } = mo; for (const x of e.cles.values()) { gl.deleteTexture(x.d); gl.deleteTexture(x.im.tex); } if (e.hud) gl.deleteTexture(e.hud); }
