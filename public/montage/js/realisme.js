// Rendu « Ultra réaliste » : la lumière, les ombres, la brume et les matières suivent le relief mesuré par relief.js.
import { accroche } from './sol.js';
import { personnageA, solA, echelle } from './personnage.js';
import { affichageA } from './affichage.js';
import { cielA, cielVu, COLS } from './ciel.js';
import { matieres, chargerMatieres } from './matieres.js';
export const TETE = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; out vec4 sortie; float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;
/** Relief recalé sur l'image affichée, à partir des deux mesures qui l'entourent, avec la luminosité pour l'affiner ensuite. */
const RECALER = `${TETE}uniform sampler2D uTex,uD0,uD1,uF0,uF1; uniform vec3 uN0,uN1; uniform float uU; uniform vec2 uPas;
void main(){ float y=0.; for(int j=-1;j<=1;j+=2) for(int i=-1;i<=1;i+=2) y+=lum(texture(uTex,uv+vec2(i,j)*uPas*.25).rgb)*.25;
  vec3 a=texture(uF0,uv).xyz, b=texture(uF1,uv).xyz; float p=(1.-uU)*(1.-smoothstep(.06,.18,a.z)+.04), q=uU*(1.-smoothstep(.06,.18,b.z)+.04);
  float d0=(texture(uD0,uv+a.xy).r*uN0.x-uN0.y)*uN0.z, d1=(texture(uD1,uv+b.xy).r*uN1.x-uN1.y)*uN1.z, d=clamp((d0*p+d1*q)/(p+q),0.,1.2); sortie=vec4(y,d,y*y,y*d); }`;
export const MOYENNE = `${TETE}uniform sampler2D uTex; uniform vec2 uPas; void main(){ vec4 s=vec4(0); float n=0.; for(int i=-6;i<=6;i++){ float w=exp(-float(i*i)/14.); s+=textureLod(uTex,uv+uPas*float(i),0.)*w; n+=w; } sortie=s/n; }`;
/** Filtre guidé : le relief prend les contours nets de l'image. */
const COEFS = `${TETE}uniform sampler2D uM; void main(){ vec4 m=textureLod(uM,uv,0.); float a=(m.w-m.x*m.y)/(max(0.,m.z-m.x*m.x)+.002); sortie=vec4(a,m.y-a*m.x,0,1); }`;
const LOIN = `${TETE}uniform sampler2D uTex,uAB; uniform vec2 uPas; void main(){ float y=0.; for(int j=-1;j<=1;j+=2) for(int i=-1;i<=1;i+=2) y+=lum(texture(uTex,uv+vec2(i,j)*uPas*.25).rgb)*.25; vec2 k=texture(uAB,uv).xy; float d=clamp(k.x*y+k.y,0.,1.2); sortie=vec4(-log(d+.07),d,0,1); }`;
/** Pente de la surface, creux (occlusion) et ciel : au-dessus de l'horizon trouvé par ciel.js, et seulement s'il en est sûr. */
const FORME = `${TETE}uniform sampler2D uL0,uL1,uL2,uL3,uTex,uC0,uC1; uniform vec2 uPas; uniform vec3 uSur; uniform float uAsp,uFond,uVu;
vec3 pt(vec2 p){ float z=1./(texture(uL1,p).y+.07); return vec3((p.x-.5)/.9*z,(p.y-.5)/.9/uAsp*z,z); }
void main(){ vec2 m=clamp(uv,vec2(.012,.02),vec2(.988,.97)); vec3 x=pt(m+vec2(uPas.x,0))-pt(m-vec2(uPas.x,0)), y=pt(m+vec2(0,uPas.y))-pt(m-vec2(0,uPas.y)), n=normalize(cross(y,x)+vec3(0,0,-1e-7)); if(dot(n,pt(m))>0.) n=-n;
  vec4 a=texture(uL0,uv), b=texture(uL1,uv), c=texture(uL2,uv), e=texture(uL3,uv); vec3 t=texture(uTex,uv).rgb; float bleu=smoothstep(.0,.09,t.b-t.g)*smoothstep(.3,.5,t.b), bas=(texture(uC0,vec2(uv.x,.5)).r*uSur.x*(1.-uSur.z)+texture(uC1,vec2(uv.x,.5)).r*uSur.y*uSur.z)/max(mix(uSur.x,uSur.y,uSur.z),1e-3), ciel=mix(uSur.x,uSur.y,uSur.z)*max(1.-smoothstep(bas+.02,bas+.09,uv.y),1.-smoothstep(.004,.012,b.y*(1.-uFond)+uFond))*max(1.-smoothstep(.015,.045,b.y),(1.-smoothstep(.2,.3,b.y))*bleu*smoothstep(.75,.35,uv.y)*(1.-uVu)), creux=clamp((a.x-b.x)*3.6,0.,1.)*.3+clamp((a.x-c.x)*3.6,0.,1.)*.35+clamp((a.x-e.x)*3.6,0.,1.)*.35;
  n=normalize(mix(n,vec3(0,0,-1),ciel)); sortie=vec4(n.xy,min(creux,.6)*smoothstep(.03,.12,a.y)*(1.-ciel),ciel); }`;
/** Rouge : personnage, recalé sur l'image affichée à partir des deux mesures qui l'entourent. Vert : affichage du jeu, qui lui ne bouge pas. */
const RECALER_PERSO = `${TETE}uniform sampler2D uP0,uP1,uF0,uF1,uA0,uA1; uniform float uU; void main(){ sortie=vec4(mix(texture(uP0,uv+texture(uF0,uv).xy).r,texture(uP1,uv+texture(uF1,uv).xy).r,uU),0,0,1); sortie.g=mix(texture(uA0,uv).r,texture(uA1,uv).r,uU)*(1.-smoothstep(.2,.6,sortie.r)); }`;
/** Sens des traits (mèches, plis), adouci ensuite. */
export const SENS = `${TETE}uniform sampler2D uTex; uniform vec2 uPas; float L(float x,float y){ return lum(texture(uTex,uv+vec2(x,y)*uPas).rgb); }
void main(){ vec2 v=vec2(L(1.,-1.)+2.*L(1.,0.)+L(1.,1.)-L(-1.,-1.)-2.*L(-1.,0.)-L(-1.,1.),L(-1.,1.)+2.*L(0.,1.)+L(1.,1.)-L(-1.,-1.)-2.*L(0.,-1.)-L(1.,-1.)); sortie=vec4(v.x*v.x,v.y*v.y,v.x*v.y,1); }`;
export const ALLIER = `${TETE}uniform sampler2D uTex,uLarge; void main(){ vec3 a=texture(uTex,uv).xyz, b=texture(uLarge,uv).xyz; float e=length(vec2(b.x-b.y,2.*b.z))/(b.x+b.y+2e-4); sortie=vec4(a*smoothstep(.002,.03,a.x+a.y)+b*.6,e*smoothstep(.003,.014,b.x+b.y)); }`; // w : à quel point tout va dans le même sens (planches)
export const COULEURS = `vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); } vec3 gam(vec3 c){ c=max(c,0.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
vec3 lab(vec3 c){ vec3 q=pow(max(vec3(dot(c,vec3(.4122214708,.5363325363,.0514459929)),dot(c,vec3(.2119034982,.6806995451,.1073969566)),dot(c,vec3(.0883024619,.2817188376,.6299787005))),0.),vec3(1./3.)); return vec3(dot(q,vec3(.2104542553,.793617785,-.0040720468)),dot(q,vec3(1.9779984951,-2.428592205,.4505937099)),dot(q,vec3(.0259040371,.7827717662,-.808675766))); }
vec3 rgb(vec3 c){ vec3 q=vec3(c.x+.3963377774*c.y+.2158037573*c.z,c.x-.1055613458*c.y-.0638541728*c.z,c.x-.0894841775*c.y-1.291485548*c.z); q=q*q*q; return vec3(dot(q,vec3(4.0767416621,-3.3077115913,.2309699292)),dot(q,vec3(-1.2684380046,2.6097574011,-.3413193965)),dot(q,vec3(-.0041960863,-.7034186147,1.707614701))); }
float bosse(float h,float c,float l){ float d=mod(h-c+540.,360.)-180.; return exp(-d*d/(2.*l*l)); }
float feuillage(vec3 q){ float h=degrees(atan(q.z,q.y)); h=mod(h+360.,360.); return smoothstep(72.,98.,h)*(1.-smoothstep(170.,190.,h))*smoothstep(.02,.05,length(q.yz)); }
`;
const DANSOL = `uniform vec3 uPlan; float dansol(vec2 p,float n,float d){ float a0=dot(uPlan,vec3(p-.5,1.)), a=max(0.,a0); return smoothstep(.25,.7,-n)*smoothstep(-.03,.015,a0)*(1.-smoothstep(.18,.42,(d-a)/(d+.02))*(1.-smoothstep(.82,.96,-n))); }
`;
/** Où sont les arbres et les buissons, et à quelle distance. Lissé ensuite : la taille des feuilles ne change pas d'un point à l'autre. */
const ARBRES = `${TETE}${COULEURS}${DANSOL}uniform sampler2D uTex,uAB,uForme,uPerso; void main(){ vec3 c=texture(uTex,uv).rgb; vec2 k=texture(uAB,uv).xy; float d=clamp(k.x*lum(c)+k.y,0.,1.2), p=1.-texture(uPerso,uv).r, v=feuillage(lab(lin(c)))*p, proche=d; for(int i=0;i<12;i++){ float t=float(i)*.5236; vec2 o=uv+vec2(cos(t),sin(t)*1.78)*(i%2==0?.012:.027); vec2 j=texture(uAB,o).xy; proche=min(proche,j.x*lum(texture(uTex,o).rgb)+j.y); } // Au sol, la distance change régulièrement de haut en bas ; sur un arbre elle reste la même, et à son bord elle saute
  float g=1., n=1e-3, vu=0.; for(int i=-2;i<=3;i++){ if(i==0) continue; vec2 o=uv+vec2(0.,float(i)*.03); vec3 e=texture(uTex,o).rgb; vec2 j=texture(uAB,o).xy; float w=feuillage(lab(lin(e)))*(1.-texture(uPerso,o).r)*step(abs(o.y-.5),.5), q=(j.x*lum(e)+j.y-d)*sign(float(i))/max(uPlan.y*abs(o.y-uv.y),.004); vu+=w*smoothstep(.12,.4,q)*(1.-smoothstep(2.2,3.6,q)); n+=w; } g=mix(1.,smoothstep(.2,.45,vu/n),smoothstep(.5,1.5,n)*step(.01,uPlan.y));
  proche=mix(d,proche,smoothstep(.4,.7,proche/max(dot(uPlan,vec3(uv-.5,1.)),.03))); // Sous un feuillage on voit plus loin ; sous un point du sol, jamais
  float vide=0., avant=d, haut=d, suite=1.; for(int i=1;i<=10;i++){ vec2 o=uv+vec2(0.,float(i)*.036); if(o.y>.97) break; vec2 j=texture(uAB,o).xy; float e=max(0.,j.x*lum(texture(uTex,o).rgb)+j.y); if(e-avant>.05) suite=0.; if(suite>.5) haut=max(haut,e); if(i>1) vide=max(vide,(suite>.5?haut:d)-max(e,avant)); avant=e; }
  float pendu=smoothstep(.03,.06,vide)*smoothstep(.18,.36,vide/(max(d,haut*suite)+.03));
  float a=v*(1.-g*(1.-pendu)*dansol(uv,texture(uForme,uv).y,max(0.,proche))); sortie=vec4(texture(uForme,uv).w,a*d,a,v); }`;
/** Parmi les points qui pourraient être du ciel, ceux qui en ont la couleur. Un mur clair n'en a que quelques-uns, le ciel presque tous. */
const AZUR = `${TETE}${COULEURS}uniform sampler2D uTex,uForme; void main(){ float m=0., v=0.; for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 o=uv+(vec2(i,j)-.5)*.004; float w=texture(uForme,o).w; m+=w; v+=w*smoothstep(.028,.05,length(lab(lin(texture(uTex,o).rgb)).yz)); } sortie=vec4(v,m,0,1)*.25; }`;
/** Grain des matières à une distance donnée, et fibres du bois. Sert au rendu complet et à la lecture (matieres-vives.js). Demande uBruit, uMat, uHerbe, uSens, uPas, uPoids et uAsp. */
export const GRAIN = `vec4 bruit(vec2 p,float t){ return textureLod(uBruit,p/(512.*t),max(0.,log2(uPas.x*1920./t)))*7.-3.5; }
vec4 photo(vec2 p,float t){ float l=max(0.,log2(uPas.x*1920./t)-.3), w=smoothstep(-.7,.7,bruit(p+50.,t*16.).y); vec4 a=textureLod(uMat,p/(1024.*t),l), b=textureLod(uMat,p/(1024.*t)+vec2(.371,.613),l); return (mix(a,b,w)*7.-3.5)/sqrt(w*w+(1.-w)*(1.-w)); }
float brins(vec2 p,float t){ float l=max(0.,log2(uPas.x*1920./t)-.4), w=smoothstep(-.7,.7,bruit(p+50.,t*22.).y); return (mix(textureLod(uHerbe,p/(1024.*t),l).r,textureLod(uHerbe,p/(1024.*t)+vec2(.437,.271),l).r,w)*7.-3.5)/sqrt(w*w+(1.-w)*(1.-w)); }
float herbe(vec2 p,float n){ float k=floor(n), f=n-k; return mix(brins(p+k*37.,pow(1.65,k)*.135),brins(p+k*37.+37.,pow(1.65,k+1.)*.135),f)/sqrt(f*f+(1.-f)*(1.-f)); }
vec4 taille(vec2 p,float n){ float k=floor(n), f=n-k; return mix(photo(p+k*37.,pow(1.65,k)*.15),photo(p+k*37.+37.,pow(1.65,k+1.)*.15),f)/sqrt(f*f+(1.-f)*(1.-f)); }
float taches(vec2 p,float n,float m){ float k=floor(n), f=n-k; return mix(bruit(p+k*37.,m*pow(1.65,k)*.15).y,bruit(p+k*37.+37.,m*pow(1.65,k+1.)*.15).y,f)/sqrt(f*f+(1.-f)*(1.-f)); }
vec2 sens(vec2 p){ vec3 J=texture(uSens,p).xyz; float a=.5*atan(2.*J.z,J.x-J.y)+1.5708; return vec2(cos(a),sin(a)); }
/** Fibres : du grain étiré dans le sens des planches, accroché à elles. x : fines, y : larges veines. */
vec2 fibres(vec2 q,vec2 a,vec2 b,float t,vec2 T){ vec2 s=vec2(0); for(int c=-1;c<=1;c+=2){ vec2 p=q, v0=sens(q)*float(c); for(int i=0;i<7;i++){ vec2 v=sens(p); if(dot(v,v0)<0.) v=-v; v0=v; p+=v*3.2*t/1920.*vec2(1.,uAsp); vec2 o=(p-q)*T; s.x+=bruit(a+o,t).z*uPoids.x+bruit(b+o,t).z*uPoids.y; if(i%2==0) s.y+=bruit(a+o+211.,t*1.1).y*uPoids.x+bruit(b+o+211.,t*1.1).y*uPoids.y; } } return s*vec2(.267,.17); }
`;
const REEL = `${TETE}${COULEURS}${DANSOL}uniform sampler2D uTex,uFlou,uHalo,uAB,uForme,uBruit,uHud,uMat,uHerbe,uPerso,uSens,uArbres,uBosquet,uAzur; uniform mat4 uSolA,uSolB,uLoinA,uLoinB,uPresA,uPresB; uniform vec4 uForce,uCorps,uTete; uniform vec3 uSoleil; uniform vec2 uPas,uPoids; uniform float uAsp,uCadres,uGraine,uCiel,uFond,uVu,uAmb;
vec2 suivi(mat4 m,vec2 p){ vec4 q=m*vec4(p-.5,1,0); return q.xy/q.z; }
float alea(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+uGraine); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
${GRAIN}float ciel(vec2 p,vec3 c,float b){ float m=0.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) m=max(m,texture(uForme,p+vec2(i,j)*vec2(1.,uAsp)*.0055).w); float f=.2*smoothstep(.06,.2,c.b-c.g); return smoothstep(.1,.45,m)*mix(smoothstep(.0,.055,c.b-c.g)*smoothstep(.45-f,.58-f,lum(c)),smoothstep(-.11,-.04,c.b-c.g)*smoothstep(.36,.48,lum(c)),b); }
float perso(vec2 p,vec3 c){ float m=0., n=1e-4; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o=p+vec2(i,j)*vec2(1.,uAsp)*.003; vec3 e=texture(uFlou,o).rgb-c; float w=exp(-dot(e,e)*45.); m+=w*texture(uPerso,o).r; n+=w; } return smoothstep(.3,.7,m/n); }
float loindu(vec2 p,float y){ vec2 ab=texture(uAB,p).xy; return clamp(ab.x*y+ab.y,0.,1.2); }
float decor(vec2 p){ return 1.-max(texture(uHud,p).r,smoothstep(.15,.6,texture(uPerso,p).g))*uCadres; }
float autour(vec2 p){ float m=0.; for(int i=0;i<12;i++){ float a=float(i)*.5236, r=i%2==0?.011:.022; m=max(m,texture(uPerso,p+vec2(cos(a),sin(a)*uAsp)*r).r); } return smoothstep(.2,.6,m); }
void main(){ vec4 s=texture(uTex,uv); if(s.a<.004){ sortie=s; return; } vec3 c=s.rgb/s.a; vec2 q=uv, T=vec2(1920.,1920./uAsp); float jeu=decor(uv), P=perso(uv,c)*jeu, M=uForce.z;
  float d=loindu(uv,lum(c)); vec4 bois=texture(uArbres,uv); vec4 bosquet=texture(uBosquet,uv); float da=mix(d,bosquet.y/max(bosquet.z,1e-3),smoothstep(.004,.02,bosquet.z)), pr=clamp(da/.35,0.,2.); vec2 lA=mix(suivi(uLoinA,uv),suivi(uPresA,uv),pr)*T+1024., lB=mix(suivi(uLoinB,uv),suivi(uPresB,uv),pr)*T+1235.; float nv=clamp(log2(max(da,.001)/.06)*1.38+.4,1.1,6.), tf=.15*pow(1.65,nv);
  // Silhouette des arbres : le bord ondule comme des feuilles au lieu d'être lisse
  if(M>0.){ vec2 o=(vec2(taches(lA,nv,1.6),taches(lA+300.,nv,1.6))*uPoids.x+vec2(taches(lB,nv,1.6),taches(lB+300.,nv,1.6))*uPoids.y)*uPas*min(7.,1.+8.*tf)*M;
    q=uv+o*smoothstep(.06,.3,bois.z)*smoothstep(.02,.12,bois.x)*(1.-smoothstep(.45,.6,d))*(1.-max(P,autour(uv)))*min(min(decor(uv+vec2(.007,0.)),decor(uv-vec2(.007,0.))),min(decor(uv+vec2(0.,.012)),decor(uv-vec2(0.,.012)))); c=texture(uTex,q).rgb; }
  float y=lum(c); vec4 g=texture(uForme,q); d=loindu(q,y); float z=1./(d*(1.-uFond)+uFond+.07), lisiere=smoothstep(.02,.12,bois.z), cl=ciel(q,mix(texture(uFlou,q).rgb,c,lisiere),lisiere)*(1.-P), pres=autour(q)*(1.-P), voute=max(cl,smoothstep(.35,.8,g.w)*uVu*(1.-P)*(1.-lisiere)), terre=(1.-voute)*jeu;
  float loin=smoothstep(4.,11.,z)*terre*.55*uForce.x; vec3 F=texture(uFlou,q).rgb, cf=mix(c,F,loin);
  vec2 azur=texture(uAzur,q).xy; cl*=max(lisiere,smoothstep(.028,.044,length(lab(lin(F)).yz))*mix(1.,smoothstep(.55,.8,azur.x/max(azur.y,.01)),smoothstep(.05,.12,d))); // un mur blanc ou un nuage garde sa couleur
  { vec3 k=lab(lin(c)); cl*=mix(1.,smoothstep(.02,.045,length(k.yz))*smoothstep(.5,.62,k.x),1.-jeu); } // sous les textes du jeu, seul le ciel lui-même change
  float ds=mix(d,clamp(dot(uPlan,vec3(q-.5,1.)),.02,1.2),pres); vec3 b=lab(lin(cf)), b0=b; float C=length(b.yz), h=degrees(atan(b.z,b.y)), sol=max(dansol(q,g.y,d)*(1.-smoothstep(.3,.6,bois.z/max(bois.w,.02))*smoothstep(.02,.1,bois.w)),pres)*(1.-P), arbre=feuillage(lab(lin(F)))*smoothstep(.3,.6,bois.z/max(bois.w,.02))*jeu*(1.-cl)*(1.-P)*(1.-pres)*M;
  cf=mix(cf,F,arbre*.8); float pre=sol*bosse(h,130.,32.)*smoothstep(.03,.07,C)*jeu*M*(1.-pres); vec3 net=textureLod(uTex,q,4.).rgb; cf=mix(cf,max(mix(cf,F,.6),mix(net,F,.25)),pre*(1.-smoothstep(.0,.12,lum(F)-lum(net)))); vec3 I=lin(cf); // herbe : les traits noirs du dessin s'effacent
  // Surface : pente du relief, plus les petits creux et bosses visibles dans l'image
  vec3 n=vec3(g.xy,-sqrt(max(0.,1.-dot(g.xy,g.xy)))); vec2 e=vec2(lum(texture(uTex,q+vec2(1.2,0.)*uPas).rgb)-lum(texture(uTex,q-vec2(1.2,0.)*uPas).rgb),lum(texture(uTex,q+vec2(0.,1.2)*uPas).rgb)-lum(texture(uTex,q-vec2(0.,1.2)*uPas).rgb)); e*=1.-smoothstep(.12,.4,length(e)); n=normalize(vec3(n.xy*(1.-.3*P)-e*(1.5-1.1*P)*terre*(1.-arbre),n.z));
  float jour=max(0.,dot(n,uSoleil)), haut=.5-.5*n.y;
  // Personnage : le blanc lavande redevient neutre et garde de la place pour la lumière
  if(P>.01){ float pale=(1.-smoothstep(.08,.15,C))*bosse(h,300.,55.); vec3 k=lab(I); k.yz*=1.-.08*pale*P*M; k.x=mix(k.x,k.x-.10*smoothstep(.45,1.,k.x)-.125*smoothstep(.86,.55,k.x)*smoothstep(.2,.5,k.x),P*M); I=max(rgb(k),0.); }
  vec3 lum1=(.06+(1.78+.62*P)*jour)*vec3(1.16,1.,.80)*.72+(.30+.5*haut)*vec3(.74,.92,1.22)*(.66-.24*P); float k=.85*uForce.x*smoothstep(.03,.2,d)*terre*(1.-.42*P); vec3 o=I*mix(vec3(1),lum1,min(k,1.))*(1.-g.z*uForce.x*jeu*vec3(1,.97,.9)*(1.+.2*P-.55*pres));
  // Couleurs d'une photo : verts un peu moins fluo, violet calmé. La couleur et la clarté sont rendues plus bas
  b=lab(o); C=length(b.yz); h=degrees(atan(b.z,b.y)); float vert=bosse(h,135.,30.), viol=bosse(h,305.,30.), cyan=bosse(h,215.,30.), brun=bosse(h,52.,24.)*smoothstep(.02,.05,C);
  float D=uForce.y; h+=D*(-6.*vert-10.*viol+6.*cyan); float C2=C*(1.-D*(.06*vert+.04*viol)); C2=mix(C2,C2/(1.+C2*mix(.3,.6,vert)),D); b.x*=1.-D*.03*vert;
  float hv=max(arbre,vert*sol*M*jeu); h+=hv*clamp(127.-h,-26.,26.)*.55; C2*=1.-.05*hv; b.x*=1.-.12*hv;
  o=max(rgb(vec3(b.x,C2*vec2(cos(radians(h)),sin(radians(h))))),0.);
  // Matières, à la taille que donne la distance. Un détail déjà présent dans l'image passe avant.
  float plat=1.-smoothstep(.06,.24,length(c-(texture(uTex,q+vec2(3.,0.)*uPas).rgb+texture(uTex,q-vec2(3.,0.)*uPas).rgb+texture(uTex,q+vec2(0.,3.)*uPas).rgb+texture(uTex,q-vec2(0.,3.)*uPas).rgb)*.25)*1.7), reste=(1.-P)*(1.-cl)*M*terre;
  if(reste>.01){
    vec2 sA=suivi(uSolA,q)*T+1024., sB=suivi(uSolB,q)*T+1235.; float nf=clamp(log2(max(ds,.001)/.06)*1.38,0.,5.6);
    float mh=(vert+brun*.2*(1.-smoothstep(.46,.58,b0.x)))*(1.-smoothstep(.15,.18,length(b0.yz))*step(q.x,.3)*step(.84,q.y))*sol*smoothstep(.02,.06,C)*max(plat,pre)*reste*smoothstep(.0,.04,ds); if(mh>.01){ float t=herbe(sA,nf)*uPoids.x+herbe(sB,nf)*uPoids.y; o*=exp(mh*mix(clamp(.50*t,-1.4,.8)-.22,.62*t/(1.+.45*abs(t))-.10,uAmb)); o=mix(o,o*vec3(1.06,1.02,.80),clamp(mh*t*.25,0.,.5)*(1.-uAmb)); }
    if(arbre>.01){ // feuilles photographiées, regroupées en touffes que le soleil éclaire d'en haut à gauche
      float t=taille(lA,nv).r*uPoids.x+taille(lB,nv).r*uPoids.y; vec2 v=vec2(20.,20.)*tf; float a0=taches(lA,nv,6.)*uPoids.x+taches(lB,nv,6.)*uPoids.y, a1=taches(lA-v,nv,6.)*uPoids.x+taches(lB-v,nv,6.)*uPoids.y, touffe=clamp(a0-a1,-1.6,1.6)*.6+a0*.35;
      o*=exp(arbre*(clamp(.52*t,-1.5,.72)+.32*touffe-.10)); o=mix(o,o*vec3(1.13,1.04,.62),arbre*clamp(t*.22+touffe*.12,0.,.55)); o=mix(o,o*vec3(.86,.98,1.02),arbre*clamp(-t*.25,0.,.5)); }
    float droit=texture(uSens,q).w, planche=smoothstep(.25,.6,droit)*(1.-arbre)*reste*(1.-smoothstep(.2,.7,sol)), mw=brun*smoothstep(42.,54.,h)*planche*smoothstep(.05,.11,d), mv=bosse(h,272.,34.)*smoothstep(.02,.05,C)*planche*(1.-voute)*smoothstep(.05,.11,d); // bois scié, puis constructions bleues encore transparentes
    if(mw+mv>.02){ vec2 f=fibres(q,suivi(uSolA,q)*T+1024.,suivi(uSolB,q)*T+1235.,clamp(d*2.4,.55,1.5),T); o*=exp(mw*(.30*f.x+.20*f.y-.05)+mv*(.10*f.x+.10*f.y)); o=mix(o,o*vec3(1.10,.98,.78),mw*clamp(.35-f.y*.3,0.,.6)); }
    float mb=brun*plat*(1.-arbre)*reste*(1.-.8*planche), tronc=(1.-smoothstep(.28,.42,d))*(1.-dansol(q,g.y,d))*smoothstep(.01,.06,bosquet.z); if(mb>.01){ float nb=clamp(log2(max(d,.001)/.06)*1.38+(tronc>.5?.67:-.5),0.,tronc>.5?6.:4.); float sable=smoothstep(.46,.58,b0.x)*(1.-tronc), t=tronc>.5?taille(lA,nb).g*uPoids.x+taille(lB,nb).g*uPoids.y:mix(taille(sA,nb).a*uPoids.x+taille(sB,nb).a*uPoids.y,(bruit(sA,.5+.4*ds).z*uPoids.x+bruit(sB,.5+.4*ds).z*uPoids.y)*.55,sable); o*=exp(mb*mix(.14,.42,tronc)*t); } // le sable et la terre claire n'ont que du grain, sans fissures
    float mg=(1.-smoothstep(.014,.03,C))*(1.-smoothstep(.72,.86,b0.x))*plat*(1.-arbre)*reste*smoothstep(.05,.2,d); if(mg>.01){ float nb=clamp(log2(max(d,.001)/.06)*1.38-.5,0.,4.); o*=exp(.10*mg*(taille(sA,nb).a*uPoids.x+taille(sB,nb).a*uPoids.y)); }
  }
  if(uAmb*sol*reste>.01){ vec2 sA=suivi(uSolA,q)*T+1024., sB=suivi(uSolB,q)*T+1235.; float nf=clamp(log2(max(ds,.001)/.06)*1.38,0.,5.6), p=taches(sA+900.,nf,13.)*uPoids.x+taches(sB+900.,nf,13.)*uPoids.y; o*=mix(vec3(1),mix(vec3(.58,.64,.80),vec3(1.28,1.12,.98),smoothstep(-1.1,1.3,p)),uAmb*sol*reste*smoothstep(.02,.12,ds)); } // le soleil passe entre les arbres : flaques de lumière au sol
  if(P*M>.01){ // tissu, cuir usé et mèches de cheveux, accrochés au personnage
    float K=uCorps.z*.9, m=P*M; vec2 pc=(q-uCorps.xy)*T+vec2(900.,700.), te=(q-uTete.xy)/(uTete.zw*vec2(1.35,1.25)); float tete=smoothstep(1.1,.7,length(te))*(1.-.35*bosse(h,55.,22.)*smoothstep(.05,.09,C));
    vec4 fin=photo(pc,.62*K), gros=photo(pc+400.,1.7*K); o*=exp(m*(1.-tete)*((.062*fin.b+.018*gros.b)*mix(.5,1.,plat)));
    if(tete>.01){ vec2 p=q; float t=0.; for(int s0=-1;s0<=1;s0+=2){ p=q; vec2 v0=vec2(0.,float(s0)); for(int i=0;i<8;i++){ vec3 J=texture(uSens,p).xyz+vec3(.07,0.,0.); float an=.5*atan(2.*J.z,J.x-J.y)+1.5708; vec2 v=vec2(cos(an),sin(an)); if(dot(v,v0)<0.) v=-v; v0=v; p+=v*uPas*2.4; t+=bruit((p-uCorps.xy)*T+500.,.85).z; } } o*=exp(m*tete*(.045*t-.01)); }
    // Reflets : arête plus claire sur les bords, éclat du soleil sur les parties dures
    float rasant=pow(1.-min(1.,abs(n.z)),3.), nh=max(0.,dot(normalize(vec3(n.xy+vec2(fin.b,-fin.b)*.012*(1.-tete),n.z)),normalize(uSoleil+vec3(0,0,-1)))); o+=m*uForce.x*(.15+.85*smoothstep(.02,.16,lum(I)))*(rasant*vec3(.13,.17,.23)*haut+(1.-tete*.7)*(pow(nh,70.)*.30+pow(nh,14.)*.10)*vec3(1.,.95,.86)); }
  // Air : le lointain se fond dans la lumière du ciel
  float voile=(1.-exp(-max(z-2.2,0.)*.05))*.75*uForce.w*(1.-max(cl,voute))*jeu*(1.-P)*(1.-.6*arbre); o=mix(o,vec3(.50,.58,.69),voile);
  vec3 ha=lin(texture(uHalo,q).rgb); o+=ha*ha*.13*uForce.x*(1.-.6*P);
  o*=.79; o=mix(vec3(lum(o)),o,1.06); vec3 film=clamp(1.15*o*(2.51*o+.03)/(o*(2.43*o+.59)+.14),0.,1.); vec3 r=gam(film); r=mix(r,r*r*(3.-2.*r),.22*(1.-uAmb)); r=mix(c,r,max(uForce.x,uForce.y));
  // Ciel : un vrai bleu, plus profond en haut, et des nuages clairs ; les taches de la compression disparaissent. Un ciel déjà bleu garde le sien, avec ses nuages
  if(cl*uCiel>.01){ vec3 w=texture(uHalo,q).rgb; float L0=lab(lin(w)).x, L1=lab(lin(F)).x, Lc=lab(lin(c)).x, nuage=smoothstep(.84,.96,L0); L1=mix(L0,L1,smoothstep(.018,.05,abs(L1-L0))); float det=(Lc-L1)*(1.-lisiere)*(1.-pres); L1=mix(L1,.76,max(lisiere,pres)); float Y=mix(.61,.77,smoothstep(.0,.62,uv.y))+(L1-.76)*.5+nuage*.10+det*smoothstep(.02,.06,abs(det)), Cc=mix(.145,.10,smoothstep(0.,.62,uv.y))*(1.-.7*nuage); r=mix(r,clamp(gam(max(rgb(vec3(Y,Cc*vec2(cos(radians(246.)),sin(radians(246.))))),0.)),0.,1.),cl*uCiel); }
  // Couleurs en valeur : les tons moyens reprennent de la clarté, les couleurs de la force ; le noir et le blanc ne bougent pas, et une couleur déjà vive ne déborde pas
  if(D*(1.-uAmb)>.01){ D*=1.-uAmb; vec3 k=lab(lin(clamp(r,0.,1.))); float a=k.x, H=degrees(atan(k.z,k.y)), v0=bosse(H,120.,24.), K0=length(k.yz), e=min(1.,a+D*(1.15-.35*v0)*(1.-.5*bosse(H,248.,26.))*mix(.45,1.,smoothstep(.015,.07,K0))*a*a*pow(max(0.,1.-a),1.5)), s=e/max(a,.02)*(1.+D*.34*(1.-.55*v0-1.35*bosse(H,52.,22.))*(1.-.6*P)*smoothstep(.012,.05,K0)*(1.-smoothstep(.13,.25,K0))), t0=radians(D*9.*bosse(H,114.,16.)); k.yz=mat2(cos(t0),sin(t0),-sin(t0),cos(t0))*k.yz; vec3 w=rgb(vec3(e,k.yz*s)); float g=dot(w,vec3(.2126,.7152,.0722)), bas=min(w.r,min(w.g,w.b)), tot=max(w.r,max(w.g,w.b)), f=1.; if(bas<0.) f=min(f,g/max(g-bas,1e-4)); if(tot>1.) f=min(f,(1.-g)/max(tot-g,1e-4)); r=gam(clamp(vec3(g)+(w-g)*clamp(f,0.,1.),0.,1.)); }
  vec2 v=uv-.5; r*=1.-uForce.x*.36*(1.-uAmb)*(v.x*v.x+v.y*v.y*.6);
  r+=(alea(gl_FragCoord.xy)+alea(gl_FragCoord.yx+17.)-1.)*.016*uForce.x*(1.-r);
  sortie=vec4(clamp(r,0.,1.)*s.a,s.a); }`;
/** Dose de 4K HDR par zone : forte sur le décor, faible sur le personnage, les feuillages et le ciel, où elle abîme plus qu'elle n'aide. */
const DOSE = `${TETE}${COULEURS}uniform sampler2D uTex,uForme,uPerso; uniform vec2 uPas; void main(){ vec4 g=texture(uForme,uv); float p=0.; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++) p+=texture(uPerso,uv+vec2(i,j)*uPas*3.).r/25.; float f=feuillage(lab(lin(texture(uTex,uv).rgb)))*(1.-smoothstep(.25,.7,-g.y)); sortie=vec4(1.-max(max(max(.8*smoothstep(0.,.45,p),texture(uPerso,uv).g),.95*smoothstep(.1,.5,g.w)),.7*f)); }`;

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
/** Envoie une fois les matières à la puce. Renvoie { motif, photos, herbe } ; photos est vide tant qu'elles ne sont pas chargées. */
export function poserMatieres(mo) {
  const { gl } = mo; mo.reel ??= { motif: null, photos: null, etats: new Map(), n: 0 };
  if (!mo.reel.motif) { const { N, r } = motifFait ??= motif(), t = mo.reel.motif = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, r); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); }
  if (!matieres) chargerMatieres().catch((e) => console.warn(e)); else if (!mo.reel.photos) { const poser = (d, dans, f) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, dans, matieres.N, matieres.N, 0, f, gl.UNSIGNED_BYTE, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; }; mo.reel.photos = poser(matieres.r, gl.RGBA8, gl.RGBA); mo.reel.herbe = poser(matieres.herbe, gl.R8, gl.RED); } return mo.reel;
}
/** Applique le rendu réaliste à im. `orig` : l'image du clip, qui sert à mesurer les mouvements. R : résultat de reliefA. */
export function realiser(mo, nom, im, orig, R, { reel = 1, photo = 1, matiere = 0.8, brume = 0.5, hdr = 0, ambiance = 0, fidele = 0, cadres = true }, vers) {
  const gl = mo.gl, { z, k, u } = R, F16 = 'RGBA16F', W = im.l, H = im.h, asp = W / H; poserMatieres(mo);
  let e = mo.reel.etats.get(nom); if (e?.id !== z.id) { if (e) oublierEtat(mo, e); mo.reel.etats.set(nom, e = { id: z.id, cles: new Map(), hud: null }); }
  const cle = (i) => {
    let c = e.cles.get(i); if (c) return c; for (const [j, x] of e.cles) if (Math.abs(j - i) > 1) { gl.deleteTexture(x.d); gl.deleteTexture(x.im.tex); for (const t of [x.p, x.f, x.ci]) if (t) gl.deleteTexture(t); e.cles.delete(j); }
    const [bas, haut] = echelle(z, i), vu = cielVu(z, i), d = gl.createTexture(), v = Float32Array.from(z.D[i], (v, o) => (vu?.[o] ? bas / z.E[i] : v / 65535)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, d); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, z.l, z.h, 0, gl.RED, gl.FLOAT, v); mo.parametres(false); const masque = (m, l, h) => { if (!m) return null; const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, l, h, 0, gl.RED, gl.UNSIGNED_BYTE, m); mo.parametres(false); return t; }, qui = personnageA(z, i), p = masque(qui?.m, z.l, z.h), f = masque(affichageA(z, i), z.rl, z.rh); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    const ici = cielA(z, i), ci = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, ci); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, COLS, 1, 0, gl.RED, gl.FLOAT, ici.bas); mo.parametres(false);
    e.cles.set(i, c = { d, p, f, qui, ci, sur: ici.sur, vu: ici.vu, bleu: ici.bleu, fond: (bas / haut) * (1 - ici.vu), sol: solA(z, i), im: { tex: mo.creerTexture(z.rl, z.rh, z.I[i]), l: z.rl, h: z.rh }, n: [z.E[i], bas, 1 / (haut - bas)] }); return c;
  };
  if (z.hud && !e.hud) { e.hud = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, e.hud); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, z.hud.l, z.hud.h, 0, gl.RED, gl.UNSIGNED_BYTE, z.hud.d); mo.parametres(false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
  const A = cle(k), Z = u > 0 ? cle(k + 1) : A, n = ++mo.reel.n, cote = Math.min(mo.finesse < 1 ? 256 : 384, mo.coteFlux), f0 = mo.flux('rl0', orig, A.im, 0, n, cote), f1 = Z === A ? f0 : mo.flux('rl1', orig, Z.im, 0, n, cote);
  const sol = accroche(z.sol, R.s), fond = accroche(z.sol, R.s, 0), devant = accroche(z.sol, R.s, 0.35), phase = R.s - Math.floor(R.s), pa = 1 - Math.abs(2 * phase - 1), pb = 1 - pa, pn = Math.hypot(pa, pb);
  const loinDe = A.fond + (Z.fond - A.fond) * u; // distance réelle du point le plus loin : 0 à l'infini
  let fin = null; const flouFin = () => (fin ??= mo.flouter('rl-df', im, 0.0035, 960)), vif = mo.finesse < 1, l = Math.min(vif ? 448 : 640, W), h = Math.max(8, Math.round(l / asp)), pas = [1 / l, 1 / h], t = (x) => mo.cible(`rl-${x}`, l, h, F16), flou = (de, a, r, b = a) => { mo.passe(MOYENNE, t('t'), { uTex: de, uPas: [pas[0] * r, 0] }); mo.passe(MOYENNE, b, { uTex: t('t'), uPas: [0, pas[1] * r] }); };
  mo.meler(false); mo.passe(RECALER, t('a'), { uTex: im, uD0: A.d, uD1: Z.d, uF0: f0, uF1: f1, uN0: A.n, uN1: Z.n, uU: u, uPas: pas }); flou(t('a'), t('b'), 1.25); mo.passe(COEFS, t('a'), { uM: t('b') }); flou(t('a'), t('ab'), 1);
  mo.passe(LOIN, t('l0'), { uTex: im, uAB: t('ab'), uPas: pas }); flou(t('l0'), t('l1'), 0.5); flou(t('l1'), t('l2'), 1.5);
  const pl = Math.max(8, l >> 2), ph = Math.max(8, h >> 2), p1 = mo.cible('rl-p1', pl, ph, F16), p2 = mo.cible('rl-p2', pl, ph, F16); mo.passe(MOYENNE, p1, { uTex: t('l2'), uPas: [1.1 / pl, 0] }); mo.passe(MOYENNE, p2, { uTex: p1, uPas: [0, 1.1 / ph] });
  mo.passe(FORME, t('f'), { uL0: t('l0'), uL1: t('l1'), uL2: t('l2'), uL3: p2, uTex: im, uPas: pas, uAsp: asp, uC0: A.ci, uC1: Z.ci, uSur: [A.sur, Z.sur, u], uFond: loinDe, uVu: A.vu + (Z.vu - A.vu) * u });
  const q0 = A.qui ?? Z.qui, q1 = Z.qui ?? A.qui, entre = (a, b) => a + (b - a) * u, corps = q0 ? [entre(q0.x, q1.x), entre(q0.y, q1.y), entre(q0.k, q1.k), 0] : [0.5, 0.5, 1, 0], tete = q0 ? q0.tete.map((v, i) => entre(v, q1.tete[i])) : [-9, -9, 0.1, 0.1], plan = A.sol.map((v, i) => entre(v, Z.sol[i]));
  mo.passe(RECALER_PERSO, t('p'), { uP0: A.p, uP1: Z.p, uF0: f0, uF1: f1, uA0: A.f, uA1: Z.f, uU: u }); mo.passe(SENS, t('s0'), { uTex: im, uPas: pas }); flou(t('s0'), t('s'), 0.55); { const s1 = mo.cible('rl-s1', pl, ph, F16), s2 = mo.cible('rl-s2', pl, ph, F16); mo.passe(MOYENNE, s1, { uTex: t('s0'), uPas: [2.2 / pl, 0] }); mo.passe(MOYENNE, s2, { uTex: s1, uPas: [0, 2.2 / ph] }); mo.passe(ALLIER, t('s0'), { uTex: t('s'), uLarge: s2 }); } // de près, le trait suit le dessin ; au milieu d'une planche unie, ses bords
  if (hdr > 0) mo.passe(DOSE, mo.cible('rl-dose', l, h), { uTex: flouFin(), uForme: t('f'), uPerso: t('p'), uPas: pas });
  mo.passe(ARBRES, t('b0'), { uTex: flouFin(), uAB: t('ab'), uForme: t('f'), uPerso: t('p'), uPlan: plan }); flou(t('b0'), t('b1'), 1.4);
  const b2 = mo.cible('rl-b2', pl, ph, F16), b3 = mo.cible('rl-b3', pl, ph, F16); mo.passe(MOYENNE, b3, { uTex: t('b1'), uPas: [1.6 / pl, 0] }); mo.passe(MOYENNE, b2, { uTex: b3, uPas: [0, 1.6 / ph] });
  const b4 = mo.cible('rl-b4', pl, ph, F16); mo.passe(AZUR, b4, { uTex: flouFin(), uForme: t('f') }); mo.passe(MOYENNE, b3, { uTex: b4, uPas: [1.8 / pl, 0] }); mo.passe(MOYENNE, b4, { uTex: b3, uPas: [0, 1.8 / ph] });
  mo.passe(REEL, vers, { uTex: im, uFlou: flouFin(), uHalo: mo.flouter('rl-ha', im, 0.03), uAB: t('ab'), uForme: t('f'), uBruit: mo.reel.motif, uMat: mo.reel.photos, uHerbe: mo.reel.herbe, uPerso: t('p'), uSens: t('s0'), uArbres: t('b1'), uBosquet: b2, uAzur: b4, uSolA: pourPuce(sol.A), uSolB: pourPuce(sol.B), uLoinA: pourPuce(fond.A), uLoinB: pourPuce(fond.B), uPresA: pourPuce(devant.A), uPresB: pourPuce(devant.B), uHud: A.f || Z.f ? null : e.hud, uForce: [reel, photo, mo.reel.photos ? matiere : 0, brume * 1.4], uAmb: ambiance, uCiel: (1 - Math.max(ambiance, fidele)) * Math.max(photo, Math.min(1, hdr * 1.5)) * (1 - 0.85 * (A.bleu + (Z.bleu - A.bleu) * u)), uCorps: corps, uPlan: plan, uTete: tete, uSoleil: [-0.62, -0.62, -0.48], uPas: [Math.max(1, W / 1920) / W, Math.max(1, W / 1920) / H], uPoids: [pa / pn, pb / pn], uAsp: asp, uCadres: cadres ? 1 : 0, uGraine: (n % 97) / 97, uFond: loinDe, uVu: A.vu + (Z.vu - A.vu) * u });
  return vers;
}
function oublierEtat(mo, e) { const { gl } = mo; for (const x of e.cles.values()) { gl.deleteTexture(x.d); gl.deleteTexture(x.im.tex); for (const t of [x.p, x.f, x.ci]) if (t) gl.deleteTexture(t); } if (e.hud) gl.deleteTexture(e.hud); }
