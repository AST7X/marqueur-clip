// Nettoyage d'une vidéo trop compressée, avant « Ultra réaliste » : un clip de jeu rapide est plein de carrés de 16 points, et un style qui renforce les détails renforcerait aussi les carrés.
// Trois idées : mesurer les carrés là où ils se voient (un clip propre ne change pas) ; lisser le long des lignes du dessin, jamais en travers ; puis resserrer les bords sans halo.
import { REDUIRE } from './shaders.js';
import { TETE, SENS, MOYENNE } from './realisme.js';
import { hudDe } from './matieres-vives.js';

/** Un point par carré de 16 : le saut d'une image est-il plus fort pile sur la grille de la compression qu'à côté ? r : les carrés, g : le saut lui-même. */
const GRILLE = `${TETE}uniform sampler2D uTex; vec3 L(ivec2 p){ return texelFetch(uTex,clamp(p,ivec2(0),textureSize(uTex,0)-1),0).rgb; }
float saut(ivec2 p,ivec2 d){ vec3 a=L(p-2*d), b=L(p-d), c=L(p), e=L(p+d); return min(.10,max(0.,dot(abs(b-c)-.5*(abs(a-b)+abs(c-e)),vec3(.4)))); }
void main(){ ivec2 o=ivec2(gl_FragCoord.xy)*16; float s=0., n=0., q=0.; for(int i=0;i<6;i++){ int k=1+i*3; s+=saut(o+ivec2(0,k),ivec2(1,0))+saut(o+ivec2(k,0),ivec2(0,1)); q+=saut(o+ivec2(8,k),ivec2(1,0))+saut(o+ivec2(k,8),ivec2(0,1)); n+=.5*(saut(o+ivec2(5,k),ivec2(1,0))+saut(o+ivec2(11,k),ivec2(1,0))+saut(o+ivec2(k,5),ivec2(0,1))+saut(o+ivec2(k,11),ivec2(0,1))); } s/=12.; q/=12.; n/=12.; sortie=vec4((max(0.,s-n)+.6*max(0.,q-n))*20.,s*10.,0,1); }`;
/** Dose de nettoyage : l'image entière compte autant que l'endroit, sinon deux morceaux voisins n'auraient pas la même matière. */
const DOSE = `uniform sampler2D uHud; float dose(){ float ici=texture(uGrille,uv).r*.35+textureLod(uGrille,uv,2.).r*.65, tout=textureLod(uGrille,vec2(.5),12.).r; return clamp(ici*.55+tout*1.1-.035,0.,.5)*2.*(1.-.9*smoothstep(.1,.5,texture(uHud,uv).r)); }`; // les textes et les barres du jeu restent lisibles
/** Sens des lignes du dessin : t le long, n en travers, droit : à quel point il y en a un. Plus l'image est abîmée, plus on le cherche de loin : sinon il suivrait le bord des carrés. poids : à quel point deux couleurs sont de la même matière. */
const OUTILS = `vec2 t,n; float droit; void sens(float k){ vec3 S=textureLod(uSens,uv,2.4*smoothstep(.25,.85,k)).xyz; vec2 d=vec2(S.x-S.y,2.*S.z); float l=length(d); d/=l+1e-9; n=vec2(sqrt(max(0.,.5+.5*d.x)),(d.y<0.?-1.:1.)*sqrt(max(0.,.5-.5*d.x))); t=vec2(-n.y,n.x); droit=smoothstep(.25,.65,l/(S.x+S.y+4e-4)); }
float poids(vec3 d,float r){ float x=max(0.,1.-dot(d,d)*r*.25); x*=x; return x*x; }`;
/** Lisse le long des lignes, et tout autour dans ce qui est uni. vif : deux fois moins de points, pour la lecture. */
const lisser = (vif) => `${TETE}uniform sampler2D uTex,uPetit,uSens,uGrille; uniform vec2 uPas,uCarre; uniform float uNiveau,uBloc; ${DOSE} ${OUTILS} float niveau=0.; vec4 lire(vec2 p){ return textureLod(uTex,p,niveau); }
void main(){ float k=dose(); niveau=max(uNiveau,1.3*smoothstep(.5,.95,k)); vec3 c=lire(uv).rgb; if(k<.02){ sortie=vec4(c,1); return; } sens(k); // très abîmée : on part de l'image moitié plus petite, sinon les bords gardent leurs marches d'escalier
  // Couleur de départ : la moyenne des quatre voisins de la même matière, pour qu'un point abîmé ne décide pas seul
  vec3 m=c*2.; float w=2., r=mix(90.,26.,k); for(int i=0;i<4;i++){ vec3 q=lire(uv+(i<2?t:n)*(i%2==0?4.5:-4.5)*uPas).rgb; float v=poids(q-c,r*1.4)*(i<2?1.:.7*(1.-droit)); m+=q*v; w+=v; } m/=w;
  vec3 s=m*.8; w=.8; float pas1=mix(1.6,3.1,k)*${vif ? '2.' : '1.'}, lg=mix(.55,1.,droit)*${vif ? '2.' : '1.'}; for(int i=1;i<=${vif ? 3 : 6};i++) for(int j=-1;j<=1;j+=2){ float x=float(i*j)*${vif ? '2.' : '1.'}; vec3 q=lire(uv+t*float(i*j)*pas1*uPas).rgb; float v=max(0.,1.-x*x*.024)*poids(q-m,r)*lg; s+=q*v; w+=v; }
  float h=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*1.2; vec2 o=vec2(cos(h),sin(h)); for(int i=0;i<${vif ? 6 : 12};i++){ float R=sqrt((float(i)+.6)/${vif ? '6.' : '12.'})*mix(7.,15.,k); vec3 q=lire(uv+(t*o.x+n*o.y*mix(1.,.28,droit))*R*uPas).rgb; float v=poids(q-m,r)*${vif ? '1.5' : '.75'}; s+=q*v; w+=v; o=mat2(-.73737,.67549,-.67549,-.73737)*o; }
  // Dans ce qui est uni (ciel, sol), chaque carré a gardé une teinte un peu à lui : on la fond dans celle des carrés voisins
  float large=k*(1.-.9*droit)*3.; if(large>.05) for(int i=0;i<5;i++){ vec3 q=textureLod(uPetit,uv+(i==4?vec2(0):vec2(i%2==0?.8:-.8,i<2?.8:-.8))*uCarre,uBloc).rgb; float v=poids(q-m,r*1.5)*large; s+=q*v; w+=v; }
  sortie=vec4(mix(c,s/w,min(1.,k*1.5)),1); }`;
const LISSER = lisser(false), VIF = lisser(true);
/** Resserre les bords que la compression a étalés : chaque point va vers le côté dont il est le plus proche, sans jamais dépasser ce qui l'entoure. uNet : l'image lissée, plus petite pendant la lecture. */
const SERRER = `${TETE}uniform sampler2D uTex,uNet,uSens,uGrille; uniform vec2 uPas; ${DOSE} ${OUTILS}
void main(){ float k=dose(); if(k<.02){ sortie=vec4(texture(uTex,uv).rgb,1); return; } sens(k); n*=uPas;
  vec3 c=textureLod(uNet,uv,0.).rgb, p1=textureLod(uNet,uv+n*1.6,0.).rgb, m1=textureLod(uNet,uv-n*1.6,0.).rgb, p2=textureLod(uNet,uv+n*3.4,0.).rgb, m2=textureLod(uNet,uv-n*3.4,0.).rgb, bas=min(c,min(min(p1,m1),min(p2,m2))), haut=max(c,max(max(p1,m1),max(p2,m2)));
  vec3 flou=(c*2.+p1+m1+p2+m2)/6.; c=clamp(c+(c-flou)*1.5*min(1.,k*2.),bas,haut); vec3 o=texture(uTex,uv).rgb; float clair=smoothstep(.55,.8,min(o.r,min(o.g,o.b))), ecrit=clair*smoothstep(.22,.42,length(o-c)); // un trait clair bien plus vif que ce qui l'entoure : un pseudo, un chiffre, jamais un carré
  sortie=vec4(mix(o,c,min(1.,k*2.)*(1.-ecrit)),1); }`;

/** L'image d'une vidéo, débarrassée de ses carrés. Même image, mêmes couleurs ; la place et le mouvement ne changent pas. cote : plus grand côté utile, hud : affichage du jeu s'il est connu. */
export function nettoyer(mo, nom, img, cote = 1920, hud = null) {
  const grand = Math.max(img.l, img.h); if (!mo.flottant || img.basse || grand > 2200) return img; // une 4K garde tous ses points : ses carrés ne se voient pas
  const k = Math.min(1, (Math.ceil(Math.max(480, cote) / 64) * 64) / grand), l = Math.max(2, Math.round((img.l * k) / 2) * 2), h = Math.max(2, Math.round((img.h * k) / 2) * 2), vif = !!mo.direct, r = mo.cible(vif ? `${nom}-vif` : `${nom}-net`, l, h, 'RGBA8', !vif), cle = img.version && `${img.version}|${l}|${!!hud}`, rendre = () => ({ ...img, tex: r.tex, l, h, origine: img });
  if (cle && r.cle === cle) return rendre(); mo.meler(false); const zone = mo.zone; mo.zone = null;
  const g = mo.cible(`${nom}-gr`, Math.max(2, img.l >> 4), Math.max(2, img.h >> 4), 'RGBA16F', true); mo.passe(GRILLE, g, { uTex: img }); mo.mip(g.tex);
  const sl = 480, sh = Math.max(8, Math.round((480 * img.h) / img.l)), p = mo.cible(`${nom}-ps`, sl, sh, 'RGBA8', true), s = (n) => mo.cible(`${nom}-s${n}`, sl, sh, 'RGBA16F', !n), pas = [1 / sl, 1 / sh]; mo.passe(REDUIRE, p, { uTex: img, uPas: pas }); mo.mip(p.tex); mo.passe(SENS, s(0), { uTex: p, uPas: [1.5 * pas[0], 1.5 * pas[1]] }); mo.passe(MOYENNE, s(1), { uTex: s(0), uPas: [0.8 * pas[0], 0] }); mo.passe(MOYENNE, s(0), { uTex: s(1), uPas: [0, 0.8 * pas[1]] }); mo.mip(s(0).tex);
  const dl = vif ? Math.round(l * 0.26) * 2 : l, d = mo.cible(`propre-d${+vif}`, dl, Math.round((h * dl) / l)), uHud = hudDe(mo, hud), q = [1 / 1920, img.l / img.h / 1920]; mo.passe(vif ? VIF : LISSER, d, { uHud, uTex: img, uSens: s(0), uGrille: g, uPas: q, uPetit: p, uCarre: [16 / img.l, 16 / img.h], uBloc: Math.max(0, Math.log2((sl * 16) / img.l)), uNiveau: vif ? 0 : Math.max(0, Math.log2(img.l / dl) - 0.5) }); mo.passe(SERRER, r, { uHud, uTex: img, uNet: d, uSens: s(0), uGrille: g, uPas: q }); if (!vif) mo.mip(r.tex); mo.zone = zone; r.cle = cle; return rendre();
}
