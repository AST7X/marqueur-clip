// Ambiance de cinéma du style « Ultra réaliste » : lumière basse de fin de journée, verts profonds, ciel mauve, liseré de lumière sur les silhouettes et lueur douce.
// Se pose après realisme.js, dont elle reprend le relief : elle sait où sont le ciel, le lointain, le personnage et l'affichage du jeu.
import { TETE, COULEURS } from './realisme.js';

const AMBIANCE = `${TETE}${COULEURS}uniform sampler2D uTex,uOrig,uF0,uF1,uF2,uF3,uForme,uAB,uPerso,uHud; uniform vec2 uPas; uniform sampler2D uJour; uniform vec4 uHeure; uniform float uForce,uRelief,uCadres,uAsp;
float prof(vec2 p){ vec2 k=texture(uAB,p).xy; return clamp(k.x*lum(texture(uF0,p).rgb)+k.y,0.,1.2); }
vec3 borne(vec3 w){ float g=dot(w,vec3(.2126,.7152,.0722)), bas=min(w.r,min(w.g,w.b)), tot=max(w.r,max(w.g,w.b)), f=1.; if(bas<0.) f=min(f,g/max(g-bas,1e-4)); if(tot>1.) f=min(f,max(0.,1.-g)/max(tot-g,1e-4)); return vec3(g)+(w-g)*f; }
float pres(vec2 p){ float m=texture(uForme,p).w; for(int i=0;i<12;i++){ float a=float(i)*.5236, r=i%2==0?.007:.016; m=max(m,texture(uForme,p+vec2(cos(a),sin(a)*uAsp)*r).w); } return smoothstep(.12,.45,m); }
float azur(vec3 c,float n){ return smoothstep(.0,.05,c.b-c.g)*smoothstep(-.02,.06,c.b-c.r+.06)*smoothstep(.34*n,.46*n,lum(c)); }
vec3 source(vec3 c){ c=lin(c); return c*(1.-.85*smoothstep(.0,.10,c.g-max(c.r,c.b))); } // l'herbe au soleil n'éclaire pas ce qui l'entoure
void main(){ vec4 s=texture(uTex,uv); if(s.a<.004){ sortie=s; return; } vec3 c=s.rgb/s.a, q=lab(lin(c)), c0=texture(uF0,uv).rgb, f0=lab(lin(c0)), f1=lab(lin(texture(uF1,uv).rgb)), f2=lab(lin(texture(uF2,uv).rgb)), f3=lab(lin(texture(uF3,uv).rgb));
  vec4 g=texture(uForme,uv)*uRelief; vec2 pe=texture(uPerso,uv).xy*uRelief; float C=length(q.yz), P=smoothstep(.3,.7,pe.x), ecran=max(texture(uHud,uv).r,smoothstep(.15,.6,pe.y))*uCadres, d=uRelief>0.?prof(uv):.4, A=uForce*(1.-ecran*smoothstep(.17,.21,C));
  float h=degrees(atan(q.z,q.y)); h=mod(h+360.,360.); float vif=smoothstep(.02,.06,C), vert=smoothstep(86.,106.,h)*(1.-smoothstep(158.,182.,h))*vif, bleu=smoothstep(205.,232.,h)*(1.-smoothstep(318.,338.,h))*vif, cyan=smoothstep(168.,186.,h)*(1.-smoothstep(222.,240.,h))*vif, chaud=(1.-smoothstep(72.,92.,h)+smoothstep(338.,352.,h))*vif;
  // Tirs, boucliers, explosions : reconnus sur l'image d'origine, ils gardent leur couleur, brillent et éclairent autour d'eux
  // La couleur est lue sur un petit voisinage : dans un clip compressé elle avance par carrés de 16 pixels, qui se verraient au bord des effets
  vec3 w0=lab(lin(texture(uOrig,uv).rgb)), wm=vec3(0.); float Cv=length(w0.yz); for(int i=0;i<8;i++){ float a=float(i)*.7854; wm+=texture(uOrig,uv+vec2(cos(a),sin(a)*uAsp)*(i%2==0?.0022:.0042)).rgb; } float hv0=mod(degrees(atan(w0.z,w0.y))+360.,360.); w0.yz=lab(lin(wm/8.)).yz; float C0=length(w0.yz), h0=mod(degrees(atan(w0.z,w0.y))+360.,360.), eclat=(1.-ecran)*max(smoothstep(.755,.83,w0.x)*smoothstep(.04,.07,C0)*smoothstep(155.,170.,h0)*(1.-smoothstep(200.,214.,h0)),smoothstep(.71,.79,w0.x)*smoothstep(mix(.09,.045,smoothstep(.80,.87,w0.x)),mix(.12,.075,smoothstep(.80,.87,w0.x)),C0)*smoothstep(25.,40.,h0)*(1.-smoothstep(mix(97.,108.,smoothstep(.78,.86,w0.x)),mix(106.,120.,smoothstep(.78,.86,w0.x)),h0))*(1.-P)); float hc=smoothstep(146.,164.,h0)*(1.-smoothstep(200.,226.,h0)), lueur=(1.-ecran)*hc*smoothstep(118.,150.,hv0)*(1.-smoothstep(222.,256.,hv0))*smoothstep(.015,.055,C0)*mix(smoothstep(.58,.76,w0.x),smoothstep(.72,.85,w0.x),uRelief*(1.-smoothstep(.08,.26,d)))*smoothstep(.02,.06,distance(w0.yz,f3.yz)); eclat=max(eclat,lueur); vert*=1.-eclat;
  // Cheveux, chapeau ou manche claire qui dépassent du personnage devant le ciel : ils ne sont ni ciel ni nuage
  float blanc=uRelief*smoothstep(.72,.82,w0.x)*(1.-smoothstep(.014,.032,Cv))*(1.-ecran)*(1.-P), tout=0.; if(blanc>.01){ for(int i=0;i<24;i++){ float a=float(i)*.2618; tout=max(tout,smoothstep(.4,.7,texture(uPerso,uv+vec2(cos(a),sin(a)*uAsp)*(i%3==0?.020:i%3==1?.042:.066)).r)); } P=max(P,blanc*tout); }
  vec3 heure=uHeure.w>.5?uHeure.xyz:texture(uJour,vec2(.5)).rgb; float az=heure.z, jour=heure.x, nuit=mix(.55,1.,jour), la=pres(uv), ciel=uRelief*la*max(azur(c,nuit),azur(c0,nuit)*(1.-vert)*smoothstep(.3*nuit,.42*nuit,lum(c)))*(1.-P)*max(smoothstep(.040,.060,C0/nuit),1.-smoothstep(.02,.05,length(f3.yz))); ciel=heure.y*(1.-eclat)*max(ciel,(1.-P)*(1.-ecran)*smoothstep(198.,226.,h0)*(1.-smoothstep(318.,338.,h0))*smoothstep(.05,.075,C0/nuit)*smoothstep(mix(.30,.42,jour),mix(.46,.64,jour),w0.x)*(1.-smoothstep(.03,.09,abs(q.x-f2.x)))*(1.-uRelief*smoothstep(.06,.16,d))); // sans relief sûr, ce qui est bleu et lisse compte comme du ciel
  // Clarté : les grandes zones descendent, le détail reste. Les noirs ne se bouchent pas et les blancs ne brûlent pas
  float base=mix(f1.x,f2.x,.45), fin=q.x-f0.x, moyen=f0.x-base, n=clamp(base,0.,1.); n-=.17*smoothstep(.74,1.,n); float  L=pow(n,mix(1.05,1.55-.28*P*az,jour))+moyen*mix(1.05+.9*smoothstep(.72,.95,base)+.25*az,.85,P)+fin*mix(fin>0.?1.45:1.05,.80,P)+(f2.x-f3.x)*.12;
  float cote=uRelief*clamp(dot(g.xy,vec2(-.55,-.83)),-1.,1.); L*=1.+.16*cote*(1.-ciel)*(1.-.4*P); L*=1.-.25*g.z; // la lumière vient de derrière, en haut à gauche
  L=.145+.855*L; L+=.02*P*smoothstep(.35,.7,L); L=L<.74?L:.74+(1.-exp(-(L-.74)*2.6))*.235;
  float t=smoothstep(-.20,.22,(q.x-base)*.75+(base-.68)*1.5+.05*cote); // 0 : à l'ombre, 1 : en pleine lumière
  vec2 ab=q.yz; float k=clamp(C/mix(.075,.12,jour),0.,1.2);
  float or_=smoothstep(.02,.16,fin+moyen*.8)*smoothstep(.35,.6,L), hv=radians(mix(mix(158.,120.,t),102.,or_*.8)); vec2 v=vec2(cos(hv),sin(hv))*(mix(.058,.093,t)+.028*or_)*k; v*=max(1.,(1.-jour)*.85*C/max(length(v),.001)); ab=mix(ab,v,vert*.95); L=mix(L,.145+.37*n+moyen*1.35+fin*(fin>0.?1.5:1.)+.10*or_,vert*.85*jour);
  vec2 r=mix(q.yz*mix(.82,.95,t)+vec2(.014,-.014)*(1.-t),q.yz*mix(.88,1.06,t)+vec2(.004,-.004)*(1.-t),az); ab=mix(ab,r,chaud);
  ab=mix(ab,mix(q.yz*.8+vec2(.012,.002),q.yz,az),bleu*(1.-ciel)); float h3=mod(degrees(atan(f3.z,f3.y))+360.,360.), h2=mod(degrees(atan(f2.z,f2.y))+360.,360.), lointain=heure.y*(1.-az)*(1.-eclat)*max(max(uRelief*max(1.-smoothstep(.10,.32,d),la),smoothstep(.035,.07,length(f3.yz))*smoothstep(168.,185.,h3)*(1.-smoothstep(300.,330.,h3))),smoothstep(.56,.64,w0.x)*smoothstep(.03,.05,length(f2.yz))*smoothstep(160.,176.,h2)*(1.-smoothstep(300.,330.,h2))*(1.-smoothstep(.62,.85,uv.y)))*(1.-P);
  // L'eau et les arbres bleutés du fond rejoignent le ciel
  ab=mix(ab,mix(q.yz*.95,vec2(.040,-.048),lointain),cyan); L-=cyan*lointain*.06;
  ab+=(1.-ciel)*(1.-.75*vert)*mix(mix(vec2(.008,-.021),vec2(.024,.000),smoothstep(.3,.75,L)),mix(vec2(-.001,-.018),vec2(.007,.020),smoothstep(.35,.85,L)),az);
  ab=mix(ab,ab*mix(.55,.7,az)+vec2(.004*(1.-az),-.010),(1.-smoothstep(.22,.42,L))*.8); // les ombres tirent vers le violet
  // Ciel de fin de journée : bleu nuit en haut, mauve, puis rose au ras de l'horizon ; les nuages gardent leur dessin
  if(ciel>.01){ float y=uv.y/.58, nuage=clamp((f1.x-f3.x)*.7,-.06,.14), trait=max(0.,q.x-f1.x), texte=smoothstep(.02,.07,trait)*smoothstep(.84,.93,q.x)*(1.-smoothstep(.035,.065,C)); vec3 haut=vec3(.39,-.006,-.100), mil=vec3(.55,.052,-.084), bas=vec3(.77,.088,-.004), S=mix(mix(haut,mil,smoothstep(.0,.6,y)),bas,smoothstep(.25,1.1,y)*(1.-.75*smoothstep(1.1,1.5,y))); S.x=S.x*mix(.74,1.,jour)+nuage+texte*trait*1.2; S.yz=(S.yz+(f2.yz-vec2(.02,-.085))*.45)*(1.-.6*texte)+nuage*vec2(.14,.06);
    // Grand ciel bleu : il reste bleu, plus profond en haut ; le soleil dore le haut des nuages et leur ombre bleuit
    if(az>.01){ vec3 m=mix(q,f0,1.-smoothstep(.01,.04,abs(q.x-f1.x))); float blanc=1.-smoothstep(.04,.10,length(m.yz)); vec3 J=vec3(pow(m.x,1.35)*mix(.84,1.04,smoothstep(.0,.7,uv.y))+(f1.x-f3.x)*.30*blanc,m.yz*.98+blanc*mix(vec2(.002,-.026),vec2(.014,.024),smoothstep(.66,.90,m.x))); S=mix(S,J,az); }
    L=mix(L,S.x,ciel); ab=mix(ab,S.yz,ciel); }
  // Air : le lointain se voile de mauve
  float loin=mix(.35,1.,heure.y)*uRelief*(1.-ciel)*(1.-P)*(1.-smoothstep(.02,.24,d))*(1.-.72*vert)*(1.-eclat)*(1.-.75*az); L=mix(L,.63*mix(.74,1.,jour)+(L-.5)*.5,loin*.5); ab=mix(ab,mix(vec2(.046,-.028),vec2(.0,-.035),az),loin*.55);
  vec2 e0=w0.yz*1.18; float braise=smoothstep(100.,80.,h0)*smoothstep(25.,40.,h0)*eclat; e0=mix(e0,length(e0)*vec2(.36,.93),braise*.8); L=mix(L,w0.x+mix(.02,-.045,braise),eclat); ab=mix(ab,e0,eclat);
  vec3 o=max(borne(rgb(vec3(clamp(L,0.,1.),ab))),0.);
  // Liseré : ce qui est juste devant un fond plus lointain, du côté de la lumière, accroche un trait de soleil
  if(uRelief>0.){ float l0=0.; for(int i=0;i<5;i++){ float a=radians(-165.+float(i)*33.); vec2 dir=vec2(cos(a),sin(a)*uAsp); float e=0.; for(int j=1;j<=2;j++){ vec2 p=uv+dir*(.0014*float(j)); e=max(e,max(smoothstep(.05,.16,d-prof(p)),P*(1.-smoothstep(.3,.7,texture(uPerso,p).r)))); } l0+=e*(i<3?.26:.14); } l0*=(1.-ciel)*(1.-ecran); o+=l0*(.5+.5*t)*(o*mix(vec3(1.3,1.05,.55),vec3(.62,.44,.50),P)+mix(vec3(.02,.014,.004),vec3(.05,.036,.042),P)); }
  // Lueur : ce qui est clair ou très coloré déborde autour, comme à travers un filtre de cinéma
  vec3 b1=source(texture(uF1,uv).rgb), b2=source(texture(uF2,uv).rgb), b3=source(texture(uF3,uv).rgb); float m1=max(b1.r,max(b1.g,b1.b)), m2=max(b2.r,max(b2.g,b2.b)), m3=max(b3.r,max(b3.g,b3.b)); vec3 l0_=lin(c0)*.55, halo=max(b1-l0_,0.)*smoothstep(.40,1.,m1)*.22+max(b2-l0_,0.)*smoothstep(.34,1.,m2)*.24+max(b3-l0_,0.)*smoothstep(.25,.9,m3)*.17; o+=halo*mix(vec3(1.16,.80,1.02),vec3(1.10,.96,.80),az)*(1.-.5*az)*(1.-vert*.25)*(1.-clamp(o,0.,1.))*(1.-.6*ciel);
  float c1=length(f1.yz), c2=length(f2.yz), h1=mod(degrees(atan(f1.z,f1.y))+360.,360.), feu=(1.-smoothstep(85.,100.,h1)*(1.-smoothstep(160.,178.,h1)))*(1.-ecran)*(1.-ciel*smoothstep(225.,245.,h1)), froid=smoothstep(140.,160.,h1)*(1.-smoothstep(300.,330.,h1)); o+=eclat*lin(texture(uOrig,uv).rgb)*.12*(1.-clamp(o,0.,1.)); vec3 e1=lin(texture(uF1,uv).rgb), e2=lin(texture(uF2,uv).rgb); e1.g=min(e1.g,max(e1.r*.52,e1.b)); e2.g=min(e2.g,max(e2.r*.52,e2.b)); feu*=1.-.85*eclat; o+=feu*e1*smoothstep(.085,.16,c1)*smoothstep(mix(.62,.76,froid),mix(.84,.90,froid),f1.x)*.55*(1.-clamp(o,0.,1.)); o+=feu*e2*smoothstep(.07,.14,c2)*smoothstep(mix(.58,.74,froid),mix(.80,.88,froid),f2.x)*.30*(1.-clamp(o,0.,1.));
  o=mix(o,lin(texture(uOrig,uv).rgb)*1.06,lueur*.8); // un effet se fond dans la scène, sans bord découpé
  vec3 z=gam(clamp(o,0.,1.)); vec2 w=uv-.5; z*=1.-.34*(w.x*w.x+w.y*w.y*.8); z=mix(c,z,A); sortie=vec4(clamp(z,0.,1.)*s.a,s.a); }`;

/** Ce que dit la lumière d'un clip : est-ce le plein jour, voit-on assez pour reconnaître le ciel, et y a-t-il un grand ciel bleu ou des constructions bleues (0 à 1) ? */
const marche = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const heure = ([c, a]) => [marche(0.34, 0.58, c), marche(0.34, 0.42, c), marche(0.05, 0.14, a)];
/** Clarté de l'image seule, tant que celle du clip n'est pas connue. */
const JOUR = `${TETE}${COULEURS}uniform sampler2D uTex; void main(){ float s=0., a=0.; for(int j=0;j<8;j++) for(int i=0;i<12;i++){ vec3 q=lab(lin(texture(uTex,(vec2(i,j)+.5)/vec2(12.,8.)).rgb)); float h=mod(degrees(atan(q.z,q.y))+360.,360.); s+=q.x/96.; a+=smoothstep(.085,.12,length(q.yz))*smoothstep(236.,246.,h)*(1.-smoothstep(272.,282.,h))*smoothstep(.3,.4,q.x)/96.; } sortie=vec4(smoothstep(.34,.58,s),smoothstep(.34,.42,s),smoothstep(.05,.14,a),1); }`;
const droit = (u) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4), courbe = (u) => (u <= 0.0031308 ? u * 12.92 : 1.055 * u ** (1 / 2.4) - 0.055);
/** Couleur vers clarté et teinte (OKLab), et retour. Les valeurs vont de 0 à 1. */
const versLab = (c) => { const [r, g, b] = c.map(droit), l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const deLab = ([L, a, b]) => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => courbe(Math.min(1, Math.max(0, v)))); };
/** Ce que devient l'eau ou un arbre bleuté du fond, pour la table de couleurs de la lecture : ces couleurs sont trop rares dans les vignettes pour qu'elle les apprenne. Renvoie null pour les autres couleurs. */
export function auLoin(c) { const [L, a, b] = versLab(c), C = Math.hypot(a, b), h = (Math.atan2(b, a) * 180) / Math.PI + 360; return L > 0.54 && L < 0.77 && C > 0.045 && h % 360 > 170 && h % 360 < 214 ? deLab([0.105 + 0.855 * L ** 1.55, 0.042, -0.042]) : null; }
const clartes = new WeakMap();
/** Clarté moyenne d'un clip et part de bleu vif (0 à 1), lues une fois sur ses vignettes : le ciel garde la même heure du début à la fin, même quand l'image s'assombrit un instant. Renvoie null tant que les vignettes ne sont pas toutes là. */
export function lumiereDe(m) {
  const v = m?.vignettes; if (!v?.liste?.length || (m.genre === 'video' && !m.apercusFaits)) return null; if (clartes.has(v)) return clartes.get(v);
  const L = 16, H = 9, n = Math.min(24, v.liste.length), x = new OffscreenCanvas(L * n, H).getContext('2d', { willReadFrequently: true }); let pris = 0;
  for (let i = 0; i < n; i++) { const c = v.liste[Math.floor(((i + 0.5) * v.liste.length) / n)]; if (c) { x.drawImage(c, pris * L, 0, L, H); pris++; } } if (!pris) return null;
  const d = x.getImageData(0, 0, L * pris, H).data; let s = 0, z = 0;
  for (let i = 0; i < d.length; i += 4) { const [l, a, b] = versLab([d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]), t = (Math.atan2(b, a) * 180) / Math.PI + 360; s += l; z += marche(0.085, 0.12, Math.hypot(a, b)) * marche(236, 246, t % 360) * (1 - marche(272, 282, t % 360)) * marche(0.3, 0.4, l); }
  const c = [s, z].map((x) => Math.round((x / (d.length / 4)) * 100) / 100); clartes.set(v, c); return c;
}

/** Pose l'ambiance sur im. avecRelief : realiser() vient de passer, ses mesures sont à jour. */
export function ambiancer(mo, im, orig, force, { relief = null, cadres = true, clarte = null } = {}, vers) {
  const f = []; for (const [r, max] of [[0.0018, 960], [0.0058, 640], [0.02, 320], [0.073, 160]]) f.push(mo.flouter(`am-${f.length}`, f.at(-1) ?? im, r, max)); // chaque flou part du précédent, déjà petit : l'ambiance coûte peu, même en 4K
  const c = (n) => (relief ? mo.cibles.get(`rl-${n}`) : null);
  let j = null; mo.meler(false); if (clarte === null) mo.passe(JOUR, j = mo.cible('am-j', 1, 1, 'RGBA16F'), { uTex: orig }); mo.passe(AMBIANCE, vers, { uTex: im, uOrig: orig, uF0: f[0], uF1: f[1], uF2: f[2], uF3: f[3], uForme: c('f'), uAB: c('ab'), uPerso: c('p'), uHud: relief?.hud ?? null, uPas: [1 / im.l, 1 / im.h], uForce: force, uRelief: relief ? 1 : 0, uCadres: cadres ? 1 : 0, uAsp: im.l / im.h, uJour: j, uHeure: clarte === null ? [0, 0, 0, 0] : [...heure(clarte), 1] }); return vers;
}
