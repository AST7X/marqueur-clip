// Finition du style « Ultra réaliste » : le même jeu, à la même heure et dans ses couleurs, en plus net, plus profond et plus vrai.
// L'image d'origine fixe la teinte et la lumière de chaque endroit ; realisme.js n'apporte que ses matières et son modelé. Le décor ne peut donc pas changer.
import { TETE, COULEURS } from './realisme.js';

const FIDELE = `${TETE}${COULEURS}uniform sampler2D uTex,uOrig,uF0,uO0,uO2,uForme,uPerso,uHud,uJour; uniform float uForce,uRelief,uCadres,uAsp,uClarte,uContours;
vec3 borne(vec3 w){ float g=dot(w,vec3(.2126,.7152,.0722)), bas=min(w.r,min(w.g,w.b)), tot=max(w.r,max(w.g,w.b)), f=1.; if(bas<0.) f=min(f,g/max(g-bas,1e-4)); if(tot>1.) f=min(f,max(0.,1.-g)/max(tot-g,1e-4)); return vec3(g)+(w-g)*f; }
// Courbe de lumière d'une belle photo de jeu : noirs profonds, blancs lumineux, autour de la clarté moyenne du clip (m). Un clip délavé se pose un peu, un clip sombre reste comme il est
float pente(float v){ v=clamp(v,.004,.996); return log(v/(1.-v)); }
float courbe(float v,float m){ float j=smoothstep(.38,.58,m), x=pente(v)-pente(m), p=mix(1.12,1.50,j); return 1./(1.+exp(-((x>0.?x*p-(p-.62)*x*x/(x+2.6):x*p)+pente(mix(m-.01,mix(m,.625,.6),j))))); } // les clairs montent de moins en moins : un mur blanc ou une construction bleue ne brûle pas
float doux(float v,float k){ return v/(1.+abs(v)*k); }
void main(){ vec4 s=texture(uTex,uv); if(s.a<.004){ sortie=s; return; } vec3 z=s.rgb/s.a, z0=z, r0=texture(uF0,uv).rgb, jeu=texture(uOrig,uv).rgb; vec2 pe=texture(uPerso,uv).xy*uRelief; float P=smoothstep(.3,.7,pe.x), ecran=max(texture(uHud,uv).r,smoothstep(.15,.6,pe.y))*uCadres;
  // Traits noirs du dessin : plus sombres que ce qu'il y a de chaque côté. Ils prennent la couleur de leurs voisins, comme dans une vraie image, sauf autour d'un texte blanc
  { float y=min(lum(z),lum(r0)), yo=lum(texture(uO0,uv).rgb), k=0., ko=0., blanc=0.; vec3 w=r0, wo=r0; for(int i=0;i<4;i++){ float a=float(i)*.7854; vec2 e=vec2(cos(a),sin(a)*uAsp)*.0044; vec3 p=texture(uF0,uv+e).rgb, m=texture(uF0,uv-e).rgb; float g=min(lum(p),lum(m))-y; for(int j=-2;j<=2;j++) if(j!=0){ vec3 q=texture(uOrig,uv+e*float(j)*.55).rgb; blanc=max(blanc,smoothstep(.80,.90,min(q.r,min(q.g,q.b)))); } if(g>k){ k=g; w=(p+m)*.5; } g=min(lum(texture(uO0,uv+e).rgb),lum(texture(uO0,uv-e).rgb))-yo; if(g>ko){ ko=g; wo=(p+m)*.5; } } if(ko>k) w=wo; k=uContours*(1.-blanc)*max(smoothstep(.07,.17,k),smoothstep(.04,.10,ko))*(1.-.75*P)*(1.-ecran); z=mix(z,w,k); r0=mix(r0,w,k); }
  vec3 mf=r0*.02, mo=texture(uO0,uv).rgb*.02; float n=.02, voute=n*texture(uForme,uv).w;
  // Moyennes autour du point, sans sortir de sa matière : un point de ciel ne se compare qu'à du ciel, une feuille qu'à des feuilles. Les bords restent donc francs, sans halo
  for(int i=0;i<24;i++){ float a=float(i)*.7854+float(i/8)*.26, r=i<8?.009:i<16?.030:.075; vec2 p=uv+vec2(cos(a),sin(a)*uAsp)*r; if(p!=clamp(p,0.,1.)) continue; vec3 f=texture(uF0,p).rgb, o=texture(uO0,p).rgb, e=f-r0, d=o-f; float w=exp(-dot(e,e)*55.)*(1.-smoothstep(.35,.6,length(d)))*(i<8?1.:i<16?.9:.7); mf+=w*f; mo+=w*o; n+=w; voute+=w*texture(uForme,p).w; }
  vec3 c=lab(lin(z)), f0=lab(lin(r0)), B=lab(lin(mo/n)), D=B-lab(lin(mf/n)), o=lab(lin(jeu));
  float Cb=length(B.yz), h=mod(degrees(atan(B.z,B.y))+360.,360.), fantome=(1.-P)*(1.-ecran)*smoothstep(225.,250.,h)*(1.-smoothstep(330.,348.,h))*smoothstep(.022,.045,Cb)*(1.-smoothstep(.15,.20,Cb))*smoothstep(.50,.72,B.x)*(1.-uRelief*smoothstep(.2,.55,voute/n)); // construction encore transparente, d'un bleu lavande pâle
  c=mix(c+D,o,max(ecran,fantome*.75)); // la teinte et la lumière du jeu, avec les matières et le modelé du rendu réaliste ; sous l'affichage et sur une construction transparente, l'image d'origine
  float vif=smoothstep(.02,.05,Cb), vert=smoothstep(92.,110.,h)*(1.-smoothstep(160.,180.,h))*vif, bleu=smoothstep(215.,235.,h)*(1.-smoothstep(312.,332.,h));
  float ciel=uRelief*smoothstep(.2,.55,voute/n)*(1.-P)*bleu*smoothstep(.45,.6,B.x), feu=smoothstep(.72,.84,o.x)*smoothstep(.09,.14,length(o.yz));
  float fin=c.x-clamp(f0.x+D.x,0.,1.), moyen=c.x-fin-B.x, b=clamp(B.x,0.,1.), j=uClarte>=0.?uClarte:texture(uJour,vec2(.5)).r, lb=courbe(b,j);
  float l=mix(courbe(b+doux(moyen,1.2)*mix(1.1,.8,P)+doux(fin,2.5)*mix(1.05,.65,P),j),courbe(o.x,j),ecran); l=mix(l,courbe(b+(o.x-b)*1.25,j),fantome*.75); l=mix(l,max(l,o.x),feu*.8);
  float t=smoothstep(-.14,.16,moyen+fin*.6+.10*(b-.55)); // 0 : à l'ombre, 1 : au soleil
  vec2 ab=mix(B.yz,c.yz,.8); float C=length(ab); ab*=1.+(.46-.18*vert-.18*P)*smoothstep(.006,.035,C)*(1.-smoothstep(.13,.25,C));
  { float a=radians(mix(13.,1.,t)*(1.-.8*smoothstep(128.,150.,h)))*vert, k=cos(a), m=sin(a); ab=mat2(k,m,-m,k)*ab; } // herbe et feuilles : vert profond à l'ombre, plus doré au soleil
  ab+=(1.-ciel)*(1.-feu)*mix(vec2(-.001,-.008),vec2(.003,.007),t)*(1.-.6*P);
  // Les constructions transparentes gardent leur couleur et leur profondeur au lieu de virer au blanc
  l-=fantome*(.03+.07*smoothstep(.72,.95,b)); ab*=1.+.30*fantome;
  // Ciel : sa couleur à lui, plus profonde vers le haut comme sur une photo, avec des nuages mieux dessinés
  if(ciel>.01){ float haut=1.-smoothstep(.0,.6,uv.y), trait=o.x-B.x, texte=smoothstep(.05,.10,abs(trait))*ecran, nu=(1.-smoothstep(.035,.115,Cb))*smoothstep(.66,.84,B.x), a=radians(-24.*smoothstep(268.,300.,h)), k=cos(a), m=sin(a); vec2 w=mat2(k,m,-m,k)*B.yz*(1.+(.48+.12*haut)*(1.-smoothstep(.09,.17,Cb)))*(1.-.45*nu)*(1.-.7*texte); float S=lb-(.085+.075*haut)*smoothstep(.56,.80,b)+.07*nu+doux(c.x-B.x,6.)*.8*smoothstep(.012,.04,abs(c.x-B.x))*(1.-ecran)+trait*texte; l=mix(l,S,ciel); ab=mix(ab,w,ciel); }
  vec3 r=max(borne(rgb(vec3(clamp(l,0.,1.),ab))),0.);
  // Lueur légère autour de ce qui éclaire vraiment
  vec3 b2=lin(texture(uO2,uv).rgb), k2=lab(b2); float m2=max(b2.r,max(b2.g,b2.b)); r+=(1.-ciel)*(1.-ecran)*b2*smoothstep(.55,1.,m2)*smoothstep(.10,.16,length(k2.yz))*.12*(1.-clamp(r,0.,1.));
  vec3 q=gam(clamp(r,0.,1.)); vec2 v=uv-.5; q*=1.-.14*(v.x*v.x+v.y*v.y*.8); q=mix(q,jeu,ecran*smoothstep(.15,.19,length(o.yz)));
  sortie=vec4(clamp(mix(z0,q,uForce),0.,1.)*s.a,s.a); }`;

/** Clarté moyenne de l'image seule, tant que celle du clip n'est pas connue. */
const JOUR = `${TETE}${COULEURS}uniform sampler2D uTex; void main(){ float s=0.; for(int j=0;j<8;j++) for(int i=0;i<12;i++) s+=lab(lin(texture(uTex,(vec2(i,j)+.5)/vec2(12.,8.)).rgb)).x/96.; sortie=vec4(s,0,0,1); }`;
/** Finit l'image im, rendue par realiser(). orig : l'image du clip. relief : { hud } si ses mesures sont à jour, sinon null. */
export function fideliser(mo, im, orig, force, { relief = null, cadres = true, clarte = null, contours = 1 } = {}, vers) {
  let j = null; mo.meler(false); if (clarte === null) mo.passe(JOUR, j = mo.cible('fi-j', 1, 1, 'RGBA16F'), { uTex: orig }); const f0 = mo.flouter('fi-f', im, 0.0018, 960), o0 = mo.flouter('fi-o', orig, 0.0018, 960), c = (n) => (relief ? mo.cibles.get(`rl-${n}`) : null);
  mo.meler(false); mo.passe(FIDELE, vers, { uTex: im, uOrig: orig, uF0: f0, uO0: o0, uO2: mo.flouter('fi-l', o0, 0.02, 320), uForme: c('f'), uPerso: c('p'), uHud: relief?.hud ?? null, uJour: j, uClarte: clarte === null ? -1 : clarte[0], uContours: contours, uForce: force, uRelief: relief ? 1 : 0, uCadres: cadres ? 1 : 0, uAsp: im.l / im.h }); return vers;
}
