// Les matières pendant la lecture : herbe, feuilles, bois, roche et tissu se posent sur chaque image sans refaire le rendu complet, trop lourd pour un téléphone.
// Trois idées : le mouvement se mesure sur une image minuscule ; les matières se déplacent avec lui, comme collées aux choses ; et le relief, estimé deux fois par seconde à côté de la page, suit le même mouvement.
import { REDUIRE, FLUX } from './shaders.js';
import { TETE, COULEURS, GRAIN, SENS, MOYENNE, ALLIER, poserMatieres } from './realisme.js';
import { matieres, chargerMatieres } from './matieres.js';
import { Arret } from './parcours.js';
import { carteVive } from './relief-vite.js';

const COTE = 256, CYCLE = 0.7, RELIEF = 0.45, SAUT = 0.3; // petite image suivie ; secondes avant qu'un jeu de matières reparte de zéro ; secondes entre deux reliefs ; écart au-delà duquel on recommence tout
/** Affine le mouvement à une fraction de point près (Lucas-Kanade) ; là où rien n'accroche, il garde celui d'à côté. uA : image courante, uB : image d'avant. */
const AFFINER = `${TETE}uniform sampler2D uA,uB,uAvant; uniform vec2 uPas; uniform float uNiveau; float L(sampler2D t,vec2 p){ return dot(textureLod(t,p,uNiveau).rgb,vec3(.3,.45,.25)); }
void main(){ vec2 z=1./vec2(textureSize(uAvant,0)), v=texture(uAvant,uv).xy*.4; for(int i=0;i<4;i++) v+=texture(uAvant,uv+vec2(i<2?-1:1,i%2==0?-1:1)*z).xy*.15; vec3 ici=textureLod(uA,uv,uNiveau).rgb; float xx=0., xy=0., yy=0.; vec2 e=vec2(0);
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 p=uv+vec2(i,j)*uPas*1.25; vec3 q=textureLod(uA,p,uNiveau).rgb-ici; float w=exp(-float(i*i+j*j)*.16-dot(q,q)*14.), gx=(L(uA,p+vec2(uPas.x,0))-L(uA,p-vec2(uPas.x,0)))*.5, gy=(L(uA,p+vec2(0,uPas.y))-L(uA,p-vec2(0,uPas.y)))*.5, d=L(uA,p)-L(uB,p+v); d*=1./(1.+d*d*90.); xx+=w*gx*gx; xy+=w*gx*gy; yy+=w*gy*gy; e+=w*d*vec2(gx,gy); }
  xx+=.00025; yy+=.00025; vec2 k=vec2(yy*e.x-xy*e.y,xx*e.y-xy*e.x)/(xx*yy-xy*xy); float sur=(xx*yy-xy*xy)/(xx+yy); sortie=vec4(v+clamp(k,-1.5,1.5)*uPas,sur,1); }`;
/** Mouvement de chaque point, pesé par sa certitude ; puis là où rien n'accroche (herbe lisse, ciel), la moyenne de ce qui bouge sûrement autour. */
const PESER = `${TETE}uniform sampler2D uTex; void main(){ vec4 a=texture(uTex,uv); float w=smoothstep(.0002,.002,a.z)+.0006; sortie=vec4(a.xy*w,w,1); }`;
const COMBLER = `${TETE}uniform sampler2D uTex; void main(){ vec3 s=vec3(0); float k=1.; for(int n=1;n<7;n++){ vec2 d=exp2(float(n))*.5/vec2(textureSize(uTex,0)); vec3 t=vec3(0); for(int i=0;i<4;i++) t+=textureLod(uTex,uv+vec2(i<2?-d.x:d.x,i%2==0?-d.y:d.y),float(n)).xyz*.25; s+=t*k; k*=.45; } sortie=vec4(s.xy/max(s.z,1e-5),0,1); }`;
/** Déplace les repères des matières : ce que chaque point portait à l'image d'avant, retrouvé par le mouvement. Un repère = écart avec sa place de départ. */
const AVANCER = `${TETE}uniform sampler2D uFlux,uAvant; uniform vec4 uGarde; uniform float uPrendre; void main(){ vec2 f=texture(uFlux,uv).xy, z=1.5/vec2(textureSize(uAvant,0)); vec4 a=texture(uAvant,uv+f)*.6; for(int i=0;i<4;i++) a+=texture(uAvant,uv+f+vec2(i<2?-z.x:z.x,i%2==0?-z.y:z.y))*.1; if(uPrendre>.5) a.xy=a.zw; sortie=(a+f.xyxy)*uGarde; }`;
/** Force de chaque jeu de matières : à tour de rôle, et rien là où le mouvement l'a trop étiré ; l'autre, plus neuf, prend alors toute la place dès qu'il peut. uVite : mouvement par image, ramené à 60 images par seconde. */
const JUGER = `${TETE}uniform sampler2D uReperes,uFlux; uniform vec2 uTour; uniform float uAsp,uVite; float net(vec2 x,vec2 y){ float s=dot(x,x)+dot(y,y), d=abs(x.x*y.y-x.y*y.x); return (1.-smoothstep(1.2,1.9,s/max(2.*d,1e-3)))*(1.-smoothstep(1.5,2.4,d))*smoothstep(.38,.66,d); }
void main(){ vec2 z=1./vec2(textureSize(uReperes,0)), k=vec2(1.,1./uAsp); vec4 X=(texture(uReperes,uv+vec2(z.x,0))-texture(uReperes,uv-vec2(z.x,0)))/(2.*z.x), Y=(texture(uReperes,uv+vec2(0,z.y))-texture(uReperes,uv-vec2(0,z.y)))/(2.*z.y)*uAsp;
  vec2 q=vec2(net(vec2(1,0)+X.xy*k,vec2(0,1)+Y.xy*k),net(vec2(1,0)+X.zw*k,vec2(0,1)+Y.zw*k)), w=uTour*q, e=q*smoothstep(0.,.14,uTour); float v=length(texture(uFlux,uv).xy*k)*uVite; sortie=vec4(w/max(length(w),1e-3)*max(e.x,e.y)*(1.-smoothstep(.012,.036,v)),max(q.x,q.y),v); }`;
/** En un point : ce que valent encore les repères sur toute l'image, et la vitesse de la caméra. */
const SONDER = `${TETE}uniform sampler2D uTex; void main(){ vec4 a=textureLod(uTex,vec2(.5),12.); sortie=vec4(a.z,a.w*10.,0,1); }`;
/** Morceau ajouté à l'étape unique de la lecture. o : image finie, c : couleur d'origine, uv : place dans l'image. */
export const POSER = `uniform sampler2D uBruit,uMat,uHerbe,uSens,uReperes,uSuivi,uCarte,uHud,uTours,uCle; uniform vec2 uPas; uniform float uAsp,uMatiere; ${COULEURS}vec2 tour;${GRAIN.replaceAll('uPoids.', 'tour.').replace('i<7', 'i<5').replace('v*3.2', 'v*4.3').replace('vec2(.267,.17)', 'vec2(.31,.2)')}
vec3 poser(vec3 o,vec3 c,vec3 flou1,vec3 flou2){ tour=texture(uTours,uv).xy; vec4 rep=texture(uReperes,uv), r; { vec2 p=clamp(uv+texture(uSuivi,uv).xy,0.,1.); r=texture(uCarte,p); r.g*=1.-smoothstep(.07,.16,distance(texture(uCle,p).rgb,flou1)); } float hors=1.-texture(uHud,uv).r, d=r.r, P=smoothstep(.35,.65,r.g); vec3 q=lab(lin(flou1)), q2=lab(lin(flou2)); float C=length(q.yz), h=degrees(atan(q.z,q.y)), decor=(1.-P)*(1.-smoothstep(.3,.7,r.a))*hors*uMatiere;
  vec2 T=vec2(1920.,1920./uAsp), a=(uv+rep.xy)*T+1024., b=(uv+rep.zw)*T+1235.; float V=feuillage(q), A=V*smoothstep(.35,.65,r.b), brun=bosse(h,58.,26.)*smoothstep(.026,.055,C), fin=1.-smoothstep(.05,.2,abs(lum(c)-lum(flou1))*3.), m=0.; vec3 teinte=vec3(1);
  float mh=V*(1.-A)*decor*fin; if(mh>.02){ float n=clamp(log2(max(d,.001)/.06)*1.38-.75,0.,4.6), t=herbe(a,n)*tour.x+herbe(b,n)*tour.y, s=taches(a+900.,n,13.)*tour.x+taches(b+900.,n,13.)*tour.y; m+=mh*(.25*t/(1.+.42*abs(t))+.03*s); teinte*=mix(vec3(1),vec3(1.10,1.03,.86),mh*clamp(t*.35+s*.25,0.,1.)); }
  float ma=A*decor; if(ma>.02){ float n=clamp(log2(max(d,.001)/.06)*1.38+.4,1.1,6.), tf=.15*pow(1.65,n), t=taille(a,n).r*tour.x+taille(b,n).r*tour.y, a0=taches(a,n,6.)*tour.x+taches(b,n,6.)*tour.y, a1=taches(a-20.*tf,n,6.)*tour.x+taches(b-20.*tf,n,6.)*tour.y, touffe=clamp(a0-a1,-1.6,1.6)*.6+a0*.35; m+=ma*(.30*t/(1.+.12*abs(t))+.20*touffe); teinte*=mix(vec3(1),vec3(1.12,1.04,.72),ma*clamp(t*.25+touffe*.2,0.,1.)); }
  float mb=brun*decor*(1.-V); if(mb>.02){ float w=texture(uSens,uv).w, planche=smoothstep(.25,.6,w)*smoothstep(42.,54.,h)*(1.-smoothstep(.05,.064,C)*(1.-smoothstep(.72,.92,w))); if(planche>.05){ vec2 f=fibres(uv,a,b,clamp(d*2.4,.55,1.5),T); m+=mb*planche*(.26*f.x+.17*f.y); teinte*=mix(vec3(1),vec3(1.07,.98,.84),mb*planche*clamp(.4-f.y*.3,0.,1.)); }
    if(planche<.95){ float n=clamp(log2(max(d,.001)/.06)*1.38-.5,0.,4.); m+=mb*(1.-planche)*fin*.13*mix(taille(a,n).a*tour.x+taille(b,n).a*tour.y,(bruit(a,.5+.4*d).z*tour.x+bruit(b,.5+.4*d).z*tour.y)*.55,smoothstep(.46,.58,q.x)); } }
  float mg=(1.-smoothstep(.014,.03,C))*(1.-smoothstep(.72,.86,q.x))*fin*decor*smoothstep(.05,.2,d); if(mg>.02){ float n=clamp(log2(max(d,.001)/.06)*1.38-.5,0.,4.); m+=mg*.09*(taille(a,n).a*tour.x+taille(b,n).a*tour.y); }
  float mp=P*hors*uMatiere; if(mp>.02){ vec4 f=photo(a,.6)*tour.x+photo(b,.6)*tour.y; m+=mp*.075*f.b*mix(.5,1.,fin); }
  float l=lum(o); return clamp(o*exp((m>0.?m/(1.+1.1*m):max(m,-1.1))*(1.-.6*smoothstep(.60,.95,l)))*teinte,0.,1.); }
`;

// ---------- Relief, à côté de la page ----------
let ouvrier = null, panne = false, compte = 0; const attentes = new Map();
function demanderCarte(px, l, h) {
  if (!ouvrier) {
    ouvrier = new Worker(new URL('./relief-vite-ouvrier.js', import.meta.url), { type: 'module' });
    ouvrier.onmessage = ({ data }) => { const x = attentes.get(data.n); attentes.delete(data.n); if (data.erreur) x?.non(new Error(data.erreur)); else x?.oui(data.r); };
    ouvrier.onerror = (e) => { e.preventDefault?.(); panne = true; for (const x of attentes.values()) x.non(new Arret('Relief')); attentes.clear(); };
  }
  return new Promise((oui, non) => { attentes.set(++compte, { oui, non }); ouvrier.postMessage({ n: compte, px: px.buffer, l, h }, [px.buffer]); });
}
/** Lit la petite image sans faire attendre la puce : on la demande, et on la prend quand elle est là. */
function demanderLecture(mo, c) {
  const { gl } = mo, tampon = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, tampon); gl.bufferData(gl.PIXEL_PACK_BUFFER, c.l * c.h * 4, gl.STREAM_READ); gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo); gl.readPixels(0, 0, c.l, c.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  return { tampon, barriere: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), l: c.l, h: c.h };
}
function prendreLecture(mo, x) {
  const { gl } = mo; if (gl.getSyncParameter(x.barriere, gl.SYNC_STATUS) !== gl.SIGNALED) return null;
  const px = new Uint8Array(x.l * x.h * 4); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, x.tampon); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); jeter(mo, x); return px;
}
function jeter(mo, x) { const { gl } = mo; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(x.tampon); gl.deleteSync(x.barriere); }

/** Vrai si les matières peuvent se poser pendant la lecture. */
export const vivesPretes = (mo, rendu) => { if (!(rendu.reel > 0 && rendu.matiere > 0) || !mo.flottant || panne || mo.vives === false) return false; if (!matieres) { chargerMatieres().catch((e) => console.warn(e)); return false; } return true; };
/** Suit l'image du clip montrée à l'instant s (secondes de la vidéo) et donne ce qu'il faut à POSER. cle : ce qui identifie le clip ; hud : affichage du jeu, s'il est connu. */
export function suivreMatieres(mo, nom, img, cle, s, rendu, hud, large) {
  const { gl } = mo, F16 = 'RGBA16F', k = COTE / Math.max(img.l, img.h), l = Math.max(16, Math.round(img.l * k)), h = Math.max(16, Math.round(img.h * k)), T = poserMatieres(mo); mo.suivis ??= new Map(); let e = mo.suivis.get(nom);
  const ecart = e ? s - e.s : 0, suite = e && e.cle === cle && e.l === l && e.h === h && Math.abs(ecart) < SAUT; if (e && suite && e.version === img.version && img.version !== undefined && Math.abs(ecart) < 1e-6) return valeurs(mo, e, T, img, rendu, large);
  if (!e) mo.suivis.set(nom, e = { n: 0, k: 0, carte: null }); if (!suite) { for (const x of [e.lecture, e.sonde]) if (x) jeter(mo, x); Object.assign(e, { cle, l, h, lecture: null, sonde: null, relance: false, demande: null, age: 0, vu: -1e9, recu: 0, num: (e.num ?? 0) + 1 }); }
  const avant = mo.cible(`vm-i${e.n}`, l, h, 'RGBA8', true); e.n ^= 1; const ici = mo.cible(`vm-i${e.n}`, l, h, 'RGBA8', true), ml = Math.max(8, l >> 2), mh = Math.max(8, h >> 2), A = mo.cible(`vm-r${e.n}`, ml, mh, F16), A0 = mo.cible(`vm-r${e.n ^ 1}`, ml, mh, F16), S = mo.cible(`vm-s${e.n}`, ml, mh, F16), S0 = mo.cible(`vm-s${e.n ^ 1}`, ml, mh, F16);
  mo.meler(false); mo.passe(REDUIRE, ici, { uTex: img, uPas: [1 / l, 1 / h] }); mo.mip(ici.tex);
  const ici0 = performance.now(), depart = ici0 - (mo.vivesLe ?? -1e9) > 400; mo.vivesLe = ici0;
  const cran = (v) => Math.floor(v / CYCLE), phase = e.phase ?? 0, suivante = suite ? phase + Math.min(0.1, Math.abs(ecart)) : 0.25; let naitA = 1, naitB = 1; if (suite) { if (cran(suivante) !== cran(phase)) naitA = 0; if (cran(suivante + CYCLE / 2) !== cran(phase + CYCLE / 2)) naitB = 0; } e.phase = suivante;
  // Un coup de caméra violent abîme les deux jeux à la fois : dès qu'elle se calme, ils repartent ensemble, sans attendre leur tour
  if (suite && e.sonde) { const px = prendreLecture(mo, e.sonde); if (px) { e.sonde = null; e.relance = px[0] < 120 && px[1] < 60; } }
  if (suite && e.relance) { naitA = naitB = 0; e.phase = 0.25; e.age = 0; e.relance = false; if (!e.demande) e.vu = -1e9; }
  let pris = 0; if (e.recu) { if (e.carte) gl.deleteTexture(e.carte); e.carte = mo.creerTexture(l, h, e.recu); e.recu = 0; e.demande = null; e.k ^= 1; pris = 1; }
  if (suite) {
    let f = null; for (const n of [5, 4, 3]) { const d = 2 ** n, L = Math.max(2, Math.round(l / d)), H = Math.max(2, Math.round(h / d)), b = mo.cible(`vm-b${n}`, L, H, F16); mo.passe(FLUX, b, { uA: ici, uB: avant, uAvant: f, uT: 0, uNiveau: n, uPas: [d / l, d / h], uPremier: !f, uRayon: f ? 1 : 2 }); f = b; }
    for (const [n, i] of [[2, 0], [1, 0], [0, 0]]) { const d = 2 ** n, z = Math.max(2, d), c = mo.cible(`vm-f${n}${i}`, Math.max(4, Math.round(l / z)), Math.max(4, Math.round(h / z)), F16); mo.passe(AFFINER, c, { uA: ici, uB: avant, uAvant: f, uNiveau: n, uPas: [d / l, d / h] }); f = c; }
    const pese = mo.cible('vm-p', f.l, f.h, F16, true); mo.passe(PESER, pese, { uTex: f }); mo.mip(pese.tex); mo.passe(COMBLER, f = mo.cible('vm-c', ml, mh, F16), { uTex: pese });
    mo.passe(AVANCER, A, { uFlux: f, uAvant: A0, uGarde: [naitA, naitA, naitB, naitB], uPrendre: 0 }); mo.passe(AVANCER, S, { uFlux: f, uAvant: S0, uGarde: [1, 1, 1, 1], uPrendre: pris });
    e.bouge = true; e.vite = 1 / (60 * Math.max(1 / 120, Math.abs(ecart)));
  } else { e.bouge = false; e.vite = 1; mo.vider(A); mo.vider(S); if (e.carte) { gl.deleteTexture(e.carte); e.carte = null; } }
  // Sens des planches, sur la même petite image, une image sur deux : il change lentement
  e.pair = suite && !e.pair; const t = (x) => mo.cible(`vm-${x}`, l, h, F16), p1 = mo.cible('vm-l1', ml, mh, F16), p2 = mo.cible('vm-l2', ml, mh, F16); if (!e.pair) { mo.passe(SENS, t('t0'), { uTex: ici, uPas: [1 / l, 1 / h] }); mo.passe(MOYENNE, p1, { uTex: t('t0'), uPas: [1.2 / ml, 0] }); mo.passe(MOYENNE, p2, { uTex: p1, uPas: [0, 1.2 / mh] }); mo.passe(ALLIER, t('t1'), { uTex: t('t0'), uLarge: p2 }); }
  // Au premier instant de la lecture, le relief se calcule tout de suite : les matières de l'image arrêtée ne doivent pas disparaître
  if (!suite && depart) { const px = new Uint8Array(l * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, ici.fbo); gl.readPixels(0, 0, l, h, gl.RGBA, gl.UNSIGNED_BYTE, px); e.carte = mo.creerTexture(l, h, carteVive(px, l, h)); mo.passe(COPIER, mo.cible(`vm-k${e.k}`, l, h, 'RGBA8'), { uAvant: ici }); e.age = 1; e.vu = ici0; }
  // Relief : une image demandée, une seule à la fois ; son repère part de zéro à cet instant
  if (e.lecture) { const px = prendreLecture(mo, e.lecture); if (px) { e.lecture = null; const num = e.num; demanderCarte(px, l, h).then((r) => { if (e.num === num) e.recu = r; }).catch((x) => { console.warn('Matières', x); panne = true; }); } }
  else if (!e.demande && !pris && performance.now() - e.vu > RELIEF * 1000) { e.demande = true; e.vu = performance.now(); e.lecture = demanderLecture(mo, ici); mo.passe(COPIER, mo.cible(`vm-k${e.k ^ 1}`, l, h, 'RGBA8'), { uAvant: ici }); mo.passe(REPARTIR, mo.cible('vm-q', ml, mh, F16), { uAvant: S }); mo.passe(COPIER, S, { uAvant: mo.cible('vm-q', ml, mh, F16) }); }
  Object.assign(e, { s, version: img.version, A, S, cle0: mo.cible(`vm-k${e.k}`, l, h, 'RGBA8'), hud: hudDe(mo, hud) }); e.age = !suite ? +!!e.carte : e.carte ? Math.min(1, (e.age ?? 0) + Math.max(0.03, Math.abs(ecart)) / 0.25) : 0; return valeurs(mo, e, T, img, rendu, large);
}
/** Le second repère (relief demandé) repart de zéro ; le premier ne change pas. */
const REPARTIR = `${TETE}uniform sampler2D uAvant; void main(){ sortie=vec4(texture(uAvant,uv).xy,0,0); }`, COPIER = `${TETE}uniform sampler2D uAvant; void main(){ sortie=texture(uAvant,uv); }`;
const huds = new WeakMap();
export function hudDe(mo, hud) { if (!hud) return null; let x = huds.get(mo); if (x?.hud !== hud) { const { gl } = mo; if (x) gl.deleteTexture(x.tex); const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, hud.l, hud.h, 0, gl.RED, gl.UNSIGNED_BYTE, hud.d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); mo.parametres(false); huds.set(mo, x = { hud, tex }); } return x.tex; }
function valeurs(mo, e, T, img, rendu, large) {
  if (!e.carte || !T.photos) return null; const phase = (e.phase / CYCLE) % 1, a = 1 - Math.abs(2 * phase - 1), b = 1 - a, asp = img.l / img.h, J = mo.cible('vm-j', e.A.l, e.A.h, 'RGBA16F', true); mo.passe(JUGER, J, { uReperes: e.A, uFlux: e.bouge ? mo.cibles.get('vm-c') : null, uTour: [a, b], uAsp: asp, uVite: e.vite }); if (e.bouge && !e.sonde) { mo.mip(J.tex); const c = mo.cible('vm-o', 1, 1); mo.passe(SONDER, c, { uTex: J }); e.sonde = demanderLecture(mo, c); }
  return { uBruit: T.motif, uMat: T.photos, uHerbe: T.herbe, uSens: mo.cibles.get('vm-t1'), uReperes: e.A, uSuivi: e.S, uCarte: e.carte, uCle: e.cle0, uHud: rendu.cadres === false ? null : e.hud, uPas: [1 / large, asp / large], uTours: J, uAsp: asp, uMatiere: rendu.matiere * e.age };
}
