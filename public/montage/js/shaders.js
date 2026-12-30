// Programmes graphiques. Convention : v = 0 en haut de l'image dans toutes les textures intermédiaires,
// couleurs prémultipliées par l'alpha.

export const SOMMETS = `#version 300 es
out vec2 uv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = p; gl_Position = vec4(p*2.-1.,0,1); }`;

const TETE = `#version 300 es
precision highp float; precision highp int;
in vec2 uv; out vec4 sortie;
float alea(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float bruit(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(alea(i),alea(i+vec2(1,0)),f.x),mix(alea(i+vec2(0,1)),alea(i+vec2(1,1)),f.x),f.y); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
`;

export const COPIE = `${TETE}
uniform sampler2D uTex; uniform int uRot; uniform vec4 uRect;
void main(){ vec2 p = uRect.xy + uv*uRect.zw;
  if(uRot==90) p = vec2(p.y,1.-p.x); else if(uRot==180) p = 1.-p; else if(uRot==270) p = vec2(1.-p.y,p.x);
  sortie = texture(uTex,p); }`;

export const FLOU = `${TETE}
uniform sampler2D uTex; uniform vec2 uPas;
void main(){ vec4 s=vec4(0); float n=0.;
  for(int i=-8;i<=8;i++){ float w=exp(-float(i*i)/28.); s+=textureLod(uTex,uv+uPas*float(i),0.)*w; n+=w; }
  sortie=s/n; }`;

// Effets proposés : [identifiant, nom, numéro dans le shader]
export const EFFETS = [
  ['secousse', 'Secousse', 1], ['pulse', 'Zoom rythmé', 2], ['glitch', 'Glitch', 3], ['rvb', 'Décalage RVB', 4],
  ['vhs', 'VHS', 5], ['pixels', 'Pixels', 6], ['miroir', 'Miroir', 7], ['kaleido', 'Kaléidoscope', 8],
  ['onde', 'Ondulation', 9], ['oeil', 'Grand angle', 10], ['flash', 'Flash', 11], ['strobe', 'Stroboscope', 12],
  ['vieux', 'Vieux film', 13], ['neon', 'Contours néon', 14], ['bd', 'Bande dessinée', 15], ['lueur', 'Lueur', 16],
  ['radial', 'Flou de vitesse', 17], ['fuite', 'Fuite de lumière', 18], ['neige', 'Neige', 19], ['etincelles', 'Étincelles', 20],
  ['cinema', 'Bandes cinéma', 21], ['negatif', 'Négatif', 22], ['quatre', 'Écran en quatre', 23], ['pluie', 'Pluie', 24],
];

// Filtres : simples recettes de couleur. o = teinte des ombres, l = teinte des lumières.
export const FILTRES = {
  soleil: { nom: 'Plein soleil', temp: 0.22, sat: 0.15, lum: 0.06, l: [0.06, 0.03, -0.04] },
  miel: { nom: 'Miel', temp: 0.35, sat: 0.05, contraste: 0.05, o: [0.05, 0.02, -0.03], l: [0.06, 0.03, -0.06] },
  cinema: { nom: 'Cinéma', contraste: 0.15, sat: 0.05, o: [-0.05, 0.02, 0.07], l: [0.07, 0.02, -0.06] },
  nuit: { nom: 'Nuit bleue', temp: -0.3, contraste: 0.12, lum: -0.08, o: [-0.02, 0, 0.08] },
  argentique: { nom: 'Argentique', delave: 0.12, sat: -0.12, temp: 0.1, grain: 0.35, o: [0, 0.03, 0.03] },
  annees90: { nom: 'Années 90', delave: 0.08, sat: 0.2, contraste: 0.1, o: [0.05, -0.02, 0.05], grain: 0.2 },
  pastel: { nom: 'Pastel', delave: 0.15, sat: -0.15, lum: 0.1, l: [0.04, 0, 0.04] },
  vif: { nom: 'Vif', sat: 0.45, contraste: 0.12 },
  net: { nom: 'Net et clair', contraste: 0.1, lum: 0.07, sat: 0.08, nettete: 0.5 },
  noirblanc: { nom: 'Noir et blanc', sat: -1, contraste: 0.15 },
  noir: { nom: 'Film noir', sat: -1, contraste: 0.45, vignette: 0.6, grain: 0.3 },
  sepia: { nom: 'Sépia', sat: -0.8, temp: 0.5, o: [0.08, 0.02, -0.05], l: [0.1, 0.03, -0.12] },
  foret: { nom: 'Forêt', temp: -0.05, sat: -0.05, o: [-0.03, 0.05, 0], l: [0.03, 0.03, -0.04], contraste: 0.08 },
  rose: { nom: 'Rose', o: [0.05, -0.01, 0.05], l: [0.06, -0.01, 0.03], lum: 0.03 },
  cyber: { nom: 'Cyber', sat: 0.3, contraste: 0.2, o: [0.02, -0.04, 0.14], l: [0.1, -0.04, 0.08] },
  desert: { nom: 'Désert', temp: 0.3, sat: -0.15, contraste: 0.15, delave: 0.04, l: [0.05, 0.02, -0.03] },
  glace: { nom: 'Glace', temp: -0.25, sat: -0.2, lum: 0.08, contraste: 0.08 },
  plat: { nom: 'Gris doux', sat: -0.4, delave: 0.1, contraste: -0.1 },
};

/** Couleurs, effets, fond vert et détourage d'un clip. */
export const EFFET = `${TETE}
uniform sampler2D uTex, uMasque; uniform vec2 uTaille; uniform float uTemps;
uniform int uType[4]; uniform float uForce[4]; uniform bool uOpaque;
uniform float uExpo,uContraste,uSat,uTemp,uTeinte,uLumieres,uOmbres,uNettete,uDelave,uVignette,uGrain,uPeau;
uniform vec3 uTO,uTL; uniform bool uAMasque, uCle; uniform vec3 uCouleurCle; uniform vec2 uTolCle;
vec4 lire(vec2 p){ vec4 c=texture(uTex,p); return c.a>0. ? vec4(c.rgb/c.a,c.a) : c; }
vec2 coord(vec2 p){
  float asp=uTaille.x/uTaille.y, t=uTemps;
  for(int i=0;i<4;i++){ float f=uForce[i]; int k=uType[i]; if(k==0) continue; vec2 c=p-.5;
    if(k==1){ float s=floor(t*24.); p=.5+c*(1.-.06*f)+(vec2(alea(vec2(s,1)),alea(vec2(s,7)))-.5)*.055*f; }
    else if(k==2){ p=.5+c*(1.-.22*f*pow(1.-fract(t*2.),3.)); }
    else if(k==3){ float s=floor(t*14.); float b=floor(p.y*(8.+16.*alea(vec2(s,3)))); float on=step(1.-.45*f,alea(vec2(b,s))); p.x+=on*(alea(vec2(b,s+9.))-.5)*.28*f*step(.35,alea(vec2(floor(t*5.),2))); }
    else if(k==5){ p.x+=(bruit(vec2(p.y*90.,t*22.))-.5)*.012*f + smoothstep(.93,1.,p.y)*(alea(vec2(floor(p.y*220.),t))-.5)*.12*f; }
    else if(k==6){ float n=mix(260.,18.,f); vec2 g=asp>1.?vec2(n,n/asp):vec2(n*asp,n); p=(floor(p*g)+.5)/g; }
    else if(k==7){ if(p.x>.5) p.x=1.-p.x; }
    else if(k==8){ vec2 q=c*vec2(asp,1); float n=6.2832/(4.+floor(f*4.)*2.), a=atan(q.y,q.x)+t*.25; a=abs(mod(a,n)-n*.5); q=vec2(cos(a),sin(a))*length(q); p=.5+q/vec2(asp,1); p=abs(mod(p+1.,2.)-1.); }
    else if(k==9){ p+=vec2(sin(p.y*18.+t*4.),cos(p.x*14.+t*3.))*.014*f; }
    else if(k==10){ float r=length(c*vec2(asp,1)); p=.5+c*(1.+f*(r*r*1.1-.28)); }
    else if(k==13){ p+=vec2(alea(vec2(floor(t*12.),1))-.5,alea(vec2(floor(t*12.),4))-.5)*.008*f; }
    else if(k==23){ p=fract(p*2.); }
  }
  return p; }
bool a(int k,out float f){ f=0.; for(int i=0;i<4;i++) if(uType[i]==k) f=uForce[i]; return f>0.; }
float points(vec2 p,float n,float v,float taille,float t){ float s=0.; for(int j=0;j<3;j++){ float e=float(j+1); vec2 q=p*n*e*.6; q.y-=t*v*e*.6; q.x+=sin(t*.6+e+floor(q.y))*.25; vec2 g=floor(q); vec2 o=vec2(alea(g+e),alea(g+e+7.)); s+=smoothstep(taille,0.,length(fract(q)-.2-.6*o))*step(.55,alea(g+e*3.)); } return s; }
void main(){
  vec2 p=coord(uv), px=1./uTaille; float f, asp=uTaille.x/uTaille.y, t=uTemps;
  vec4 c=lire(p);
  if(a(3,f)){ float s=(alea(vec2(floor(t*14.),5))-.3)*.02*f; c.r=lire(p+vec2(s,0)).r; c.b=lire(p-vec2(s,0)).b; }
  if(a(4,f)){ vec2 d=vec2(.014*f*(1.+.4*sin(t*9.)),0); c.r=lire(p+d).r; c.b=lire(p-d).b; }
  if(a(5,f)){ vec2 d=vec2(.006*f,0); c.r=lire(p+d).r; c.b=lire(p-d*1.5).b; }
  if(a(17,f)){ vec4 s=c; for(int i=1;i<14;i++) s+=lire(p+(.5-p)*float(i)/14.*.32*f); c=s/14.; }
  if(a(16,f)){ vec3 s=vec3(0); for(int i=0;i<24;i++){ float n=float(i), r=sqrt(n+.5)*.011; vec3 q=lire(p+vec2(cos(n*2.4),sin(n*2.4)*asp)*r).rgb; s+=q*smoothstep(.45,1.,lum(q)); } c.rgb=1.-(1.-c.rgb)*(1.-s/24.*1.5*f); }
  if(uPeau>0.){ vec3 s=vec3(0); float n=0.; for(int i=0;i<28;i++){ float k=float(i); vec2 o=vec2(cos(k*2.4),sin(k*2.4)*asp)*sqrt(k+.5)*.0016; vec3 q=lire(p+o).rgb; float w=exp(-dot(q-c.rgb,q-c.rgb)*90.); s+=q*w; n+=w; }
    float cb=-.169*c.r-.331*c.g+.5*c.b, cr=.5*c.r-.419*c.g-.081*c.b; float peau=smoothstep(.0,.05,cr)*smoothstep(.02,-.04,cb)*smoothstep(.36,.26,cr); c.rgb=mix(c.rgb,s/n,peau*uPeau*.9); }
  if(uNettete>0.){ vec3 m=(lire(p+vec2(px.x,0)).rgb+lire(p-vec2(px.x,0)).rgb+lire(p+vec2(0,px.y)).rgb+lire(p-vec2(0,px.y)).rgb)*.25; c.rgb+=(c.rgb-m)*uNettete*1.6; }
  if(uCle){ vec3 k=uCouleurCle; vec2 A=vec2(-.169*c.r-.331*c.g+.5*c.b,.5*c.r-.419*c.g-.081*c.b), B=vec2(-.169*k.r-.331*k.g+.5*k.b,.5*k.r-.419*k.g-.081*k.b);
    float d=distance(A,B); c.a*=smoothstep(uTolCle.x*.45,uTolCle.x*.45+.01+uTolCle.y*.25,d);
    if(k.g>k.r&&k.g>k.b) c.g=min(c.g,max(c.r,c.b)*1.04); else if(k.b>k.r) c.b=min(c.b,max(c.r,c.g)*1.06); }
  if(uAMasque) c.a*=smoothstep(.35,.75,texture(uMasque,p).r);
  vec3 x=c.rgb;
  x*=exp2(uExpo*1.5); x=mix(x,(x-.5)*(1.+uContraste)+.5,1.);
  float L=lum(clamp(x,0.,1.)); x+=uLumieres*.45*smoothstep(.4,1.,L)*(1.-L*.5)+uOmbres*.45*(1.-smoothstep(0.,.6,L))*(.25+L);
  x+=vec3(uTemp*.16,uTemp*.03-uTeinte*.1,-uTemp*.16+uTeinte*.04);
  x+=uTO*(1.-smoothstep(0.,.65,L))+uTL*smoothstep(.35,1.,L);
  x=mix(vec3(lum(x)),x,1.+uSat); x=x*(1.-uDelave)+uDelave*vec3(.62);
  if(a(15,f)){ float gx=lum(lire(p+px*vec2(1.5,0)).rgb)-lum(lire(p-px*vec2(1.5,0)).rgb), gy=lum(lire(p+px*vec2(0,1.5)).rgb)-lum(lire(p-px*vec2(0,1.5)).rgb); vec3 q=floor(x*5.+.5)/5.; q*=1.-smoothstep(.08,.22,length(vec2(gx,gy))); x=mix(x,q,f); }
  if(a(14,f)){ vec2 e=uTaille.y/540.*px; vec3 gx=lire(p+vec2(e.x,0)).rgb-lire(p-vec2(e.x,0)).rgb, gy=lire(p+vec2(0,e.y)).rgb-lire(p-vec2(0,e.y)).rgb; float g=length(gx)+length(gy); x=mix(x,x*.12+g*1.8*(.5+.5*cos(6.28*(p.x*.6+p.y*.4+t*.15+vec3(0,.33,.67)))),f); }
  if(a(22,f)) x=mix(x,1.-x,f);
  if(a(5,f)){ x*=1.-.16*f*step(.5,fract(uv.y*240.)); x+=(alea(uv*uTaille*.5+fract(t)*50.)-.5)*.14*f; }
  if(a(13,f)){ x=mix(x,lum(x)*vec3(1.08,.98,.8),f*.8); x*=1.-.12*f*alea(vec2(floor(t*12.),8)); float r=step(.997,alea(vec2(floor(uv.x*400.),floor(t*8.)))); x+=r*.25*f; x+=(alea(uv*700.+fract(t)*9.)-.5)*.16*f; }
  if(a(11,f)) x+=f*pow(1.-fract(t*1.5),5.);
  if(a(12,f)) x=mix(x,vec3(step(.5,fract(t*4.))),.75*f*step(.5,fract(t*8.)));
  if(a(18,f)){ float n=bruit(vec2(uv.x*1.6+t*.35,uv.y*1.2-t*.2)); x=1.-(1.-clamp(x,0.,1.))*(1.-vec3(1.,.45,.12)*smoothstep(.3,.85,n)*f); }
  if(a(19,f)) x+=points(vec2(uv.x*asp,uv.y),12.,.5,.14,t)*f;
  if(a(20,f)) x+=vec3(1.,.62,.2)*points(vec2(uv.x*asp,uv.y),16.,-.7,.11,t)*f*1.4;
  if(a(24,f)){ vec2 q=vec2(uv.x*asp*70.+uv.y*6.,uv.y*3.-t*7.); vec2 g=floor(q); q.y+=alea(vec2(g.x,1))*9.; x+=.32*f*step(.82,alea(floor(q)))*smoothstep(.5,.0,abs(fract(q.x)-.5))*smoothstep(1.,.3,fract(q.y)); }
  if(uVignette!=0.){ float v=smoothstep(.35,.95,length((uv-.5)*vec2(1.,1.)*1.35)); x*=1.-uVignette*v; }
  if(uGrain>0.) x+=(alea(floor(uv*uTaille*min(1.,1080./uTaille.y))+fract(t*7.)*91.)-.5)*.2*uGrain;
  if(a(21,f)){ float b=.13*f; if(uv.y<b||uv.y>1.-b) x=vec3(0); }
  bool dehors=!uOpaque&&(p.x<0.||p.x>1.||p.y<0.||p.y>1.); if(dehors) c.a=0.;
  x=clamp(x,0.,1.); sortie=vec4(x*c.a,c.a);
}`;

/** Pose un clip sur la scène : position, rotation, recadrage, masque, fusion. */
export const CALQUE = `${TETE}
uniform sampler2D uTex,uFond; uniform vec2 uTexTaille,uScene,uCentre,uTailleQ; uniform float uRot,uOpacite; uniform vec2 uMiroir; uniform vec4 uCadre;
uniform int uFusion,uForme; uniform vec4 uMasqueP; uniform vec3 uMasqueQ; uniform bool uFin;
vec4 cubique(vec2 p){ // Catmull-Rom en 9 lectures : agrandissement net, sans crénelage
  vec2 s=p*uTexTaille, t1=floor(s-.5)+.5, f=s-t1;
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2;
  vec2 a=(t1-1.)/uTexTaille, d=(t1+2.)/uTexTaille, m=(t1+w2/w12)/uTexTaille;
  vec4 r=textureLod(uTex,vec2(a.x,a.y),0.)*w0.x*w0.y+textureLod(uTex,vec2(m.x,a.y),0.)*w12.x*w0.y+textureLod(uTex,vec2(d.x,a.y),0.)*w3.x*w0.y
   +textureLod(uTex,vec2(a.x,m.y),0.)*w0.x*w12.y+textureLod(uTex,m,0.)*w12.x*w12.y+textureLod(uTex,vec2(d.x,m.y),0.)*w3.x*w12.y
   +textureLod(uTex,vec2(a.x,d.y),0.)*w0.x*w3.y+textureLod(uTex,vec2(m.x,d.y),0.)*w12.x*w3.y+textureLod(uTex,d,0.)*w3.x*w3.y;
  return clamp(r,0.,1.); }
vec3 fusion(vec3 b,vec3 s){
  if(uFusion==1) return b*s; if(uFusion==2) return 1.-(1.-b)*(1.-s); if(uFusion==3) return min(b+s,1.);
  if(uFusion==4) return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,b)); if(uFusion==5) return min(b,s); if(uFusion==6) return max(b,s);
  if(uFusion==7) return abs(b-s); if(uFusion==8) return (1.-2.*s)*b*b+2.*s*b; return s; }
void main(){
  vec2 q=uv*uScene-uCentre; float c=cos(uRot), s=sin(uRot); q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);
  vec2 n=q/uTailleQ+.5; vec2 e=max(fwidth(n),1e-6);
  vec2 bord=smoothstep(vec2(0),e,n)*smoothstep(vec2(0),e,1.-n);
  if(uRot==0.) bord=step(vec2(0),n)*step(n,vec2(1));
  float al=bord.x*bord.y*uOpacite; if(al<=0.) { if(uFusion>0) sortie=texelFetch(uFond,ivec2(gl_FragCoord.xy),0); else sortie=vec4(0); return; }
  if(uForme>0){ vec2 m=(n-.5-uMasqueP.xy)*uTailleQ; float cm=cos(uMasqueQ.x), sm=sin(uMasqueQ.x); m=vec2(cm*m.x+sm*m.y,-sm*m.x+cm*m.y);
    vec2 r=uMasqueP.zw*min(uTailleQ.x,uTailleQ.y); float d, k=min(r.x,r.y);
    if(uForme==1) d=(length(m/r)-1.)*k; else if(uForme==2){ vec2 z=abs(m)-r; d=length(max(z,0.))+min(max(z.x,z.y),0.); }
    else if(uForme==3) d=m.y; else if(uForme==4) d=abs(m.y)-r.y;
    else if(uForme==5){ vec2 z=m/r; z.y=-z.y+.15; z.x=abs(z.x); float h=z.x*z.x+z.y*z.y-.62; d=(h*h*h-z.x*z.x*z.y*z.y*z.y)>0.?k*.05:-k*.05; if(uMasqueQ.y>0.) d*=4.; }
    else { float an=atan(m.x,-m.y), l=length(m)/k; float z=mod(an+.6283,1.2566)-.6283; d=(l*cos(z)-.42-.58*pow(1.-abs(z)/.6283,1.6)*.72)*k; }
    float ad=1.+uMasqueQ.y*k; float g=1.-smoothstep(-ad*.5,ad*.5,d); al*=uMasqueQ.z>0.?1.-g:g; }
  n=mix(n,1.-n,uMiroir); vec2 p=uCadre.xy+n*uCadre.zw;
  vec4 t=(uFin?cubique(p):texture(uTex,p))*al;
  if(uFusion==0){ sortie=t; return; }
  vec4 b=texelFetch(uFond,ivec2(gl_FragCoord.xy),0); vec3 cs=t.a>0.?t.rgb/t.a:vec3(0);
  sortie=vec4(mix(b.rgb,fusion(b.rgb,cs),t.a),max(b.a,t.a)); }`;

export const TRANSITIONS = [
  ['fondu', 'Fondu', 0], ['noir', 'Fondu au noir', 1], ['blanc', 'Flash blanc', 2], ['glisseG', 'Glisse à gauche', 3], ['glisseD', 'Glisse à droite', 4],
  ['glisseH', 'Glisse vers le haut', 5], ['volet', 'Volet', 6], ['cercle', 'Cercle', 7], ['zoom', 'Zoom avant', 8], ['zoomA', 'Zoom arrière', 9],
  ['tourne', 'Tourbillon', 10], ['glitch', 'Glitch', 11], ['pixels', 'Pixels', 12], ['flou', 'Flou', 13], ['fouette', 'Fouetté', 14],
  ['stores', 'Stores', 15], ['encre', 'Encre', 16], ['brulure', 'Pellicule brûlée', 17], ['horloge', 'Horloge', 18], ['cube', 'Portes', 19],
];
export const TRANSITION = `${TETE}
uniform sampler2D uA,uB; uniform float uU,uAsp; uniform int uNom;
vec4 A(vec2 p){ return texture(uA,p); } vec4 B(vec2 p){ return texture(uB,p); }
vec4 AB(vec2 p,float k){ return mix(A(p),B(p),k); }
void main(){ float u=uU, e=u*u*(3.-2.*u); vec2 p=uv, c=p-.5; float demi=smoothstep(.4,.6,u), b=1.-abs(2.*u-1.);
  if(uNom==0) sortie=AB(p,u);
  else if(uNom==1) sortie=vec4((u<.5?A(p):B(p)).rgb*abs(2.*u-1.),1);
  else if(uNom==2) sortie=mix(AB(p,step(.5,u)),vec4(1),pow(b,2.));
  else if(uNom==3) sortie=p.x+e<1.?A(p+vec2(e,0)):B(p+vec2(e-1.,0));
  else if(uNom==4) sortie=p.x-e>0.?A(p-vec2(e,0)):B(p-vec2(e-1.,0));
  else if(uNom==5) sortie=p.y+e<1.?A(p+vec2(0,e)):B(p+vec2(0,e-1.));
  else if(uNom==6) sortie=AB(p,1.-smoothstep(e*1.04-.04,e*1.04,p.x));
  else if(uNom==7){ float r=length(c*vec2(uAsp,1.)), m=length(vec2(uAsp,1.))*.5; sortie=AB(p,1.-smoothstep(e*m*1.03-.02*m,e*m*1.03,r)*step(u,.999)); }
  else if(uNom==8||uNom==9){ vec4 s=vec4(0); float sg=uNom==8?1.:-1.; for(int i=0;i<10;i++){ float v=clamp(u+(float(i)/10.-.5)*.09*b,0.,1.), w=v*v*(3.-2.*v); float za=uNom==8?1./(1.+3.*w):1.+w*1.; float zb=uNom==8?1.+(1.-w)*1.:1./(1.+3.*(1.-w)); vec2 pa=.5+c*za, pb=.5+c*zb; pa=abs(mod(pa+1.,2.)-1.); pb=abs(mod(pb+1.,2.)-1.); s+=mix(A(pa),B(pb),demi);} sortie=s/10.; }
  else if(uNom==10){ vec2 q=c*vec2(uAsp,1.); float r=length(q), an=b*b*5.*(1.-smoothstep(0.,1.,r)); q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; p=.5+q/vec2(uAsp,1.); p=abs(mod(p+1.,2.)-1.); sortie=AB(p,demi); }
  else if(uNom==11){ float t=floor(u*14.), l=floor(p.y*22.); float d=(alea(vec2(l,t))-.5)*.35*b*step(.4,alea(vec2(l,t+3.))); float k=step(alea(vec2(l,t+5.))*.6+.2,u); vec2 q=vec2(fract(p.x+d),p.y); vec2 z=vec2(.025*b,0); sortie=vec4(AB(q+z,k).r,AB(q,k).g,AB(q-z,k).b,1); }
  else if(uNom==12){ float n=mix(400.,14.,pow(b,.35)); vec2 g=vec2(n*uAsp,n); vec2 q=b>.001?(floor(p*g)+.5)/g:p; sortie=AB(q,demi); }
  else if(uNom==13){ vec4 s=vec4(0); for(int i=0;i<32;i++){ float n=float(i); s+=AB(p+vec2(cos(n*2.4)/uAsp,sin(n*2.4))*sqrt(n)*.014*b,demi);} sortie=s/32.; }
  else if(uNom==14){ vec4 s=vec4(0); for(int i=0;i<16;i++){ float v=clamp(u+(float(i)/16.-.5)*.13*b,0.,1.); float x=p.x+v*v*(3.-2.*v)*3.; float k=floor(x); vec2 q=vec2(mod(k,2.)<1.?x-k:1.-x+k,p.y); s+=k<1.5?A(q):B(vec2(x-k<0.?0.:(k<2.5?1.-(x-k):x-k),p.y)); } sortie=s/16.; }
  else if(uNom==15) sortie=AB(p,step(fract(p.x*8.),e));
  else if(uNom==16){ float n=bruit(p*vec2(uAsp,1)*5.)*.6+bruit(p*vec2(uAsp,1)*14.)*.3+length(c)*.35; sortie=AB(p,1.-smoothstep(u*1.35-.08,u*1.35,n)); }
  else if(uNom==17){ float n=bruit(p*vec2(uAsp,1)*4.+u)*.7+.3*p.x; float k=1.-smoothstep(u*1.15-.1,u*1.15,n); vec4 s=AB(p,k); float f=smoothstep(u*1.15+.16,u*1.15,n)*smoothstep(u*1.15-.24,u*1.15,n)*b*2.; sortie=vec4(1.-(1.-s.rgb)*(1.-clamp(vec3(1.,.5,.15)*f*1.6,0.,1.)),1); }
  else if(uNom==18){ float an=atan(c.x*uAsp,-c.y)/6.28318; an=fract(an+1.); sortie=AB(p,step(an,u)); }
  else { float x=abs(c.x); float o=e*.5; if(x<o) { float z=mix(1.25,1.,e); sortie=B(.5+c/z); } else sortie=A(vec2(.5+sign(c.x)*(x-o),p.y)); }
  sortie.a=1.; }`;

/** Dernière étape : netteté adaptative et retournement vertical pour l'écran. */
export const FINAL = `${TETE}
uniform sampler2D uTex; uniform float uNet;
void main(){ vec2 p=vec2(uv.x,1.-uv.y); vec3 c=texture(uTex,p).rgb;
  if(uNet>0.){ vec2 d=1./vec2(textureSize(uTex,0)); vec3 h=texture(uTex,p-vec2(0,d.y)).rgb,b=texture(uTex,p+vec2(0,d.y)).rgb,g=texture(uTex,p-vec2(d.x,0)).rgb,r=texture(uTex,p+vec2(d.x,0)).rgb;
    vec3 mi=min(c,min(min(h,b),min(g,r))), ma=max(c,max(max(h,b),max(g,r))); vec3 w=-sqrt(clamp(min(mi,1.-ma)/max(ma,1e-3),0.,1.))*mix(.125,.2,uNet);
    c=clamp((c+(h+b+g+r)*w)/(1.+4.*w),0.,1.); }
  sortie=vec4(c,1); }`;

// ---------- Mouvement fluide : images intermédiaires ----------
// Estimation bilatérale : pour chaque point de l'image à créer, on cherche le déplacement v tel que
// A(x - t·v) ressemble à B(x + (1-t)·v), du plus grossier au plus fin.
export const FLUX = `${TETE}
uniform sampler2D uA,uB,uAvant; uniform float uT,uNiveau; uniform vec2 uPas; uniform bool uPremier; uniform float uRayon;
float cout(vec2 v,vec2 ref){ float s=0.; vec2 pa=uv-uT*v, pb=uv+(1.-uT)*v;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ if(((i+j)&1)!=0) continue; vec2 o=vec2(i,j)*uPas;
    vec3 d=abs(textureLod(uA,pa+o,uNiveau).rgb-textureLod(uB,pb+o,uNiveau).rgb); s+=d.r+d.g+d.b; }
  vec2 k=(v-ref)/uPas; vec2 h=max(max(-pa,pa-1.),max(-pb,pb-1.)); float dehors=max(0.,max(h.x,h.y));
  return s/39.+.0012*min(length(k),24.)+dehors*.5; }
void main(){ vec2 best=vec2(0), ref=vec2(0); float cb;
  if(uPremier){ cb=cout(best,ref); }
  else { ref=texture(uAvant,uv).xy; best=ref; cb=cout(best,ref); vec2 z=1./vec2(textureSize(uAvant,0));
    for(int i=0;i<8;i++){ vec2 o=vec2(i<3?-1:(i<5?0:1),i==0||i==3||i==5?-1:(i==1||i==6?0:1)); vec2 v=texture(uAvant,uv+o*z*1.5).xy; float k=cout(v,ref); if(k<cb){cb=k;best=v;} }
    float k=cout(vec2(0),ref); if(k<cb-.001){cb=k;best=vec2(0);} }
  float r=uRayon; for(int n=0;n<3;n++){ vec2 c0=best; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ if(i==0&&j==0) continue; vec2 v=c0+vec2(i,j)*uPas*r; float k=cout(v,ref); if(k<cb){cb=k;best=v;} } r*=.5; }
  sortie=vec4(best,cb,1); }`;
export const FLUX_LISSE = `${TETE}
uniform sampler2D uAvant;
void main(){ vec2 z=1./vec2(textureSize(uAvant,0)); vec3 v[9]; int n=0; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) v[n++]=texture(uAvant,uv+vec2(i,j)*z).xyz;
  float m=1e9; vec3 r=v[4]; for(int i=0;i<9;i++){ float s=0.; for(int j=0;j<9;j++) s+=distance(v[i].xy,v[j].xy)/(.02+v[j].z); if(s<m){m=s;r=v[i];} } sortie=vec4(r.xy,r.z,1); }`;
export const FLUX_RENDU = `${TETE}
uniform sampler2D uA,uB,uFlux; uniform float uT;
void main(){ vec3 f=texture(uFlux,uv).xyz; vec2 pa=uv-uT*f.xy, pb=uv+(1.-uT)*f.xy;
  vec4 a=textureLod(uA,pa,0.), b=textureLod(uB,pb,0.); float ha=float(all(equal(pa,clamp(pa,0.,1.)))), hb=float(all(equal(pb,clamp(pb,0.,1.))));
  float w=uT; if(ha<hb) w=1.; else if(hb<ha) w=0.;
  vec4 m=mix(a,b,w), s=mix(textureLod(uA,uv,0.),textureLod(uB,uv,0.),uT);
  sortie=mix(m,s,smoothstep(.07,.2,f.z)); }`;
