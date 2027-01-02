// Programmes graphiques. Convention : v = 0 en haut de l'image dans toutes les textures intermédiaires,
// couleurs prémultipliées par l'alpha.

export const SOMMETS = `#version 300 es
out vec2 uv;
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = p; gl_Position = vec4(p*2.-1.,0,1); }`;

export const TETE = `#version 300 es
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

/** Réduit une image sans crénelage. */
export const REDUIRE = `${TETE}
uniform sampler2D uTex; uniform vec2 uPas; void main(){ vec4 s=vec4(0); for(int j=-1;j<=1;j+=2) for(int i=-1;i<=1;i+=2) s+=textureLod(uTex,uv+vec2(i,j)*uPas*.25,0.); sortie=s*.25; }`;

export const FLOU = `${TETE}
uniform sampler2D uTex; uniform vec2 uPas;
void main(){ vec4 s=vec4(0); float n=0.;
  for(int i=-8;i<=8;i++){ float w=exp(-float(i*i)/28.); s+=textureLod(uTex,uv+uPas*float(i),0.)*w; n+=w; }
  sortie=s/n; }`;

// Effets : identifiant, nom, famille, puis le code des étapes utiles.
// p : déplace le point lu ; e : relit l'image autour (c = couleur, lire()) ; x : couleur finale. f = force, t = temps, asp = rapport.
const E = [
  ['secousse', 'Secousse', 'Mouvement', { p: 'float s=floor(t*24.); p=.5+c*(1.-.06*f)+(vec2(alea(vec2(s,1)),alea(vec2(s,7)))-.5)*.055*f;' }],
  ['pulse', 'Zoom rythmé', 'Mouvement', { p: 'p=.5+c*(1.-.22*f*pow(1.-fract(t*2.),3.));' }],
  ['epaule', 'Caméra à l’épaule', 'Mouvement', { p: 'float an=(bruit(vec2(t*.9,4.))-.5)*.07*f; vec2 q=c*vec2(asp,1.); q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; p=.5+q/vec2(asp,1.)*(1.-.1*f)+(vec2(bruit(vec2(t*1.3,1.)),bruit(vec2(t*1.1,9.)))-.5)*.075*f;' }],
  ['zoomlent', 'Zoom qui respire', 'Mouvement', { p: 'p=.5+c*(1.-.16*f*(1.-cos(t*.9)));' }],
  ['bascule', 'Tangage', 'Mouvement', { p: 'float an=sin(t*2.2)*.13*f; vec2 q=c*vec2(asp,1.); q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; p=.5+q/vec2(asp,1.)*(1.-.2*f);' }],
  ['rebondit', 'Rebonds', 'Mouvement', { p: 'p=.5+c*(1.-.14*f); p.y+=(abs(sin(t*6.))-.5)*.12*f;' }],
  ['radial', 'Flou de vitesse', 'Mouvement', { e: 'vec4 s=c; for(int i=1;i<14;i++) s+=lire(p+(.5-p)*float(i)/14.*.32*f); c=s/14.;' }],
  ['tourbillon', 'Tourbillon', 'Mouvement', { p: 'vec2 q=c*vec2(asp,1.); float r=length(q), an=sin(t*1.2)*3.*f*(1.-smoothstep(0.,.75,r)); q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; p=.5+q/vec2(asp,1.);' }],
  ['flougauss', 'Flou doux', 'Flou', { e: 'c=disque(p,.045*f,asp);' }], ['miniature', 'Miniature', 'Flou', { e: 'c=disque(p,.05*f*smoothstep(.08,.45,abs(p.y-.55)),asp);', x: 'x=mix(vec3(lum(x)),x,1.+.4*f);' }],
  ['bordsflous', 'Bords flous', 'Flou', { e: 'c=disque(p,.06*f*smoothstep(.18,.62,length(uv-.5)),asp);' }], ['file', 'Flou latéral', 'Flou', { e: 'vec4 s=vec4(0); for(int i=0;i<24;i++) s+=lire(p+vec2((float(i)/23.-.5)*.2*f,0)); c=s/24.;' }],
  ['double', 'Vision double', 'Flou', { e: 'vec2 d=vec2(.035*f*sin(t*1.7),.012*f*cos(t*1.3)); c=(lire(p+d)+lire(p-d))*.5;' }], ['verre', 'Verre dépoli', 'Flou', { p: 'vec2 g=floor(uv*uTaille/uTaille.y*420.); p+=(vec2(alea(g),alea(g+31.))-.5)*.045*f;' }],
  ['cannele', 'Verre cannelé', 'Flou', { p: 'p.x+=(fract(p.x*22.*asp)-.5)*.085*f;' }], ['pixels', 'Pixels', 'Flou', { p: 'float n=mix(260.,18.,f); vec2 g=asp>1.?vec2(n,n/asp):vec2(n*asp,n); p=(floor(p*g)+.5)/g;' }],
  ['lueur', 'Lueur', 'Lumière', { e: 'vec3 s=vec3(0); for(int i=0;i<24;i++){ float n=float(i), r=sqrt(n+.5)*.011; vec3 q=lire(p+vec2(cos(n*2.4),sin(n*2.4)*asp)*r).rgb; s+=q*smoothstep(.45,1.,lum(q)); } c.rgb=1.-(1.-c.rgb)*(1.-s/24.*1.5*f);' }],
  ['halation', 'Halo argentique', 'Lumière', { e: 'vec3 s=vec3(0); for(int i=0;i<32;i++){ float n=float(i), r=sqrt(n+.5)*.0075; float q=lum(lire(p+vec2(cos(n*2.4),sin(n*2.4)*asp)*r).rgb); s+=smoothstep(.6,1.,q); } c.rgb=1.-(1.-c.rgb)*(1.-min(s/32.*1.6*f,1.)*vec3(1.,.28,.08)*(1.-.7*smoothstep(.6,1.,lum(c.rgb))));' }],
  ['rayons', 'Rayons', 'Lumière', { e: 'vec3 s=vec3(0); vec2 o=vec2(.5+.25*sin(t*.4),-.1); for(int i=0;i<30;i++){ vec3 q=lire(mix(p,o,float(i)/30.*.75)).rgb; s+=q*smoothstep(.55,1.,lum(q))*(1.-float(i)/30.); } c.rgb=1.-(1.-c.rgb)*(1.-min(s/9.*f,1.)*vec3(1.,.93,.8));' }],
  ['fuite', 'Fuite de lumière', 'Lumière', { x: 'float n=bruit(vec2(uv.x*1.6+t*.35,uv.y*1.2-t*.2)); x=1.-(1.-clamp(x,0.,1.))*(1.-vec3(1.,.45,.12)*smoothstep(.3,.85,n)*f);' }],
  ['prisme', 'Prisme', 'Lumière', { x: 'float d=uv.x*asp*.8+uv.y*.6+sin(t*.5)*.4; float k=smoothstep(.55,.75,d)*smoothstep(1.05,.85,d); x=1.-(1.-clamp(x,0.,1.))*(1.-(.5+.5*cos(6.28*(d*3.+vec3(0,.33,.67))))*k*.75*f);' }],
  ['contrejour', 'Contre-jour', 'Lumière', { x: 'float d=length((uv-vec2(.88+.03*sin(t),.06))*vec2(asp,1.)); x=1.-(1.-clamp(x,0.,1.))*(1.-vec3(1.,.72,.42)*exp(-d*1.9)*f); float r=abs(length((uv-vec2(.4,.6))*vec2(asp,1.))-.12); x+=vec3(.3,.5,1.)*smoothstep(.02,0.,r)*.12*f;' }],
  ['flash', 'Flash', 'Lumière', { x: 'x+=f*pow(1.-fract(t*1.5),5.);' }], ['strobe', 'Stroboscope', 'Lumière', { x: 'x=mix(x,vec3(step(.5,fract(t*4.))),.75*f*step(.5,fract(t*8.)));' }],
  ['projecteur', 'Projecteur', 'Lumière', { x: 'float d=length((uv-vec2(.5+.3*sin(t*.9),.5+.15*cos(t*1.3)))*vec2(asp,1.)); x*=mix(1.,.06+1.15*smoothstep(.42,.24,d),f);' }],
  ['disco', 'Disco', 'Lumière', { x: 'vec3 h=.5+.5*cos(6.28*(t*.7+uv.x*.4+vec3(0,.33,.67))); x=mix(x,x*(.35+h*1.4),.75*f);' }],
  ['bokeh', 'Bokeh', 'Lumière', { x: 'vec3 s=vec3(0); for(int j=0;j<3;j++){ float e=float(j); vec2 q=vec2(uv.x*asp,uv.y)*(2.2+e)+vec2(t*.07*(e+1.),t*.05); vec2 g=floor(q), o=vec2(alea(g+e),alea(g+e+7.)); float d=length(fract(q)-.3-.4*o), r=.12+.12*alea(g+e*5.); s+=(.5+.5*cos(6.28*(alea(g+3.)+vec3(0,.15,.4))))*smoothstep(r,r*.82,d)*(.25+.35*smoothstep(r*.6,r,d))*step(.45,alea(g+e*2.)); } x=1.-(1.-clamp(x,0.,1.))*(1.-min(s*f,1.));' }],
  ['glitch', 'Glitch', 'Numérique', { p: 'float s=floor(t*14.); float b=floor(p.y*(8.+16.*alea(vec2(s,3)))); float on=step(1.-.45*f,alea(vec2(b,s))); p.x+=on*(alea(vec2(b,s+9.))-.5)*.28*f*step(.35,alea(vec2(floor(t*5.),2)));', e: 'float s=(alea(vec2(floor(t*14.),5))-.3)*.02*f; c.r=lire(p+vec2(s,0)).r; c.b=lire(p-vec2(s,0)).b;' }],
  ['rvb', 'Décalage RVB', 'Numérique', { e: 'vec2 d=vec2(.014*f*(1.+.4*sin(t*9.)),0); c.r=lire(p+d).r; c.b=lire(p-d).b;' }],
  ['databend', 'Image cassée', 'Numérique', { p: 'float s=floor(t*7.); vec2 g=floor(p*vec2(16.*asp,16.)); float k=step(1.-.3*f,alea(g+s)); p+=k*(vec2(alea(g+s+3.),alea(g+s+8.))-.5)*.35;', x: 'vec2 g=floor(uv*vec2(16.*asp,16.)); if(alea(g+floor(t*7.)+20.)>1.-.1*f) x=x.gbr*1.3;' }],
  ['trames', 'Interférences', 'Numérique', { p: 'p.x+=sin(p.y*120.+t*30.)*.004*f+(bruit(vec2(p.y*12.,t*6.))-.5)*.05*f*step(.6,bruit(vec2(t*3.,2.)));', x: 'x*=1.-.25*f*step(.5,fract(uv.y*180.+t*3.)); x.g*=1.+.12*f;' }],
  ['thermique', 'Caméra thermique', 'Numérique', { x: 'float L=clamp(lum(x),0.,1.); vec3 h=clamp(vec3(L*2.6-.5,sin(L*3.14159)*1.05-.12+smoothstep(.75,1.,L),sin(min(L*2.4,1.)*3.14159)*.85+smoothstep(.85,1.,L)),0.,1.); x=mix(x,h,f);' }],
  ['nocturne', 'Vision nocturne', 'Numérique', { x: 'float L=pow(clamp(lum(x)*1.5,0.,1.),.75); vec3 h=vec3(.12,1.,.28)*L*(.85+.15*step(.5,fract(uv.y*220.)))+(alea(uv*600.+fract(t)*20.)-.5)*.18; h*=smoothstep(.75,.35,length((uv-.5)*vec2(asp,1.)/max(1.,asp*.8))); x=mix(x,h,f);' }],
  ['vhs', 'VHS', 'Rétro', { p: 'p.x+=(bruit(vec2(p.y*90.,t*22.))-.5)*.012*f + smoothstep(.93,1.,p.y)*(alea(vec2(floor(p.y*220.),t))-.5)*.12*f;', e: 'vec2 d=vec2(.006*f,0); c.r=lire(p+d).r; c.b=lire(p-d*1.5).b;', x: 'x*=1.-.16*f*step(.5,fract(uv.y*240.)); x+=(alea(uv*uTaille*.5+fract(t)*50.)-.5)*.14*f;' }],
  ['crt', 'Vieil écran', 'Rétro', { p: 'p=.5+c*(1.+dot(c,c)*.32*f);', x: 'float s=.5+.5*sin(uv.y*uTaille.y*3.14159/max(2.,uTaille.y/270.)); vec3 m=vec3(.8); m[int(mod(floor(uv.x*uTaille.x/max(1.,uTaille.y/540.)),3.))]=1.25; x*=mix(vec3(1.),m*(.72+.4*s),f); x*=1.+.03*f*sin(t*50.);' }],
  ['vieux', 'Vieux film', 'Rétro', { p: 'p+=vec2(alea(vec2(floor(t*12.),1))-.5,alea(vec2(floor(t*12.),4))-.5)*.008*f;', x: 'x=mix(x,lum(x)*vec3(1.08,.98,.8),f*.8); x*=1.-.12*f*alea(vec2(floor(t*12.),8)); float r=step(.997,alea(vec2(floor(uv.x*400.),floor(t*8.)))); x+=r*.25*f; x+=(alea(uv*700.+fract(t)*9.)-.5)*.16*f;' }],
  ['super8', 'Super 8', 'Rétro', { p: 'p+=vec2(alea(vec2(floor(t*18.),1))-.5,alea(vec2(floor(t*18.),4))-.5)*.006*f;', x: 'x=mix(x,x*vec3(1.12,1.,.78)+vec3(.05,.02,-.02),f); x+=(alea(floor(uv*uTaille*.6)+fract(t)*70.)-.5)*.17*f; vec2 q=abs(uv-.5)-vec2(.46,.455)+.05; float d=length(max(q,0.))-.05; x*=mix(1.,smoothstep(.012,-.006,d),f); x+=vec3(1.,.4,.1)*smoothstep(.3,0.,length(uv-vec2(1.05,.5+.4*sin(t*.8))))*.35*f;' }],
  ['camescope', 'Caméscope', 'Rétro', { x: 'vec2 q=min(uv,1.-uv)*vec2(asp,1.); float e=.0045; bool k=(abs(q.x-.05)<e&&q.y>.05-e&&q.y<.13)||(abs(q.y-.05)<e&&q.x>.05-e&&q.x<.13); if(k) x=mix(x,vec3(1),.9*min(1.,f*1.4)); float d=length((uv-vec2(1.-.1/asp,.1))*vec2(asp,1.)); x=mix(x,vec3(1.,.1,.08),smoothstep(.016,.012,d)*step(.5,fract(t))*min(1.,f*1.4)); x*=1.-.06*f*step(.5,fract(uv.y*270.));' }],
  ['console', 'Console portable', 'Rétro', { p: 'float n=mix(300.,110.,f); vec2 g=asp>1.?vec2(n,n/asp):vec2(n*asp,n); p=(floor(p*g)+.5)/g;', x: 'float n=mix(300.,110.,f); vec2 g=asp>1.?vec2(n,n/asp):vec2(n*asp,n); vec2 i=mod(floor(uv*g),2.); float L=floor(clamp(lum(x)+(i.x*.5+i.y*.25-.375)*.22,0.,.999)*4.)/3.; x=mix(x,mix(vec3(.06,.22,.06),vec3(.61,.74,.06),L),min(1.,f*1.3));' }],
  ['technicolor', 'Technicolor', 'Rétro', { x: 'vec3 h=vec3(x.r,(x.g+x.b)*.5,(x.g+x.b)*.5); h=mix(vec3(lum(h)),h,1.7); x=mix(x,h,f);' }],
  ['neon', 'Contours néon', 'Dessin', { x: 'vec2 e=uTaille.y/540.*px; vec3 gx=lire(p+vec2(e.x,0)).rgb-lire(p-vec2(e.x,0)).rgb, gy=lire(p+vec2(0,e.y)).rgb-lire(p-vec2(0,e.y)).rgb; float g=length(gx)+length(gy); x=mix(x,x*.12+g*1.8*(.5+.5*cos(6.28*(p.x*.6+p.y*.4+t*.15+vec3(0,.33,.67)))),f);' }],
  ['bd', 'Bande dessinée', 'Dessin', { x: 'vec2 e=uTaille.y/720.*px; float gx=lum(lire(p+e*vec2(1.5,0)).rgb)-lum(lire(p-e*vec2(1.5,0)).rgb), gy=lum(lire(p+e*vec2(0,1.5)).rgb)-lum(lire(p-e*vec2(0,1.5)).rgb); vec3 q=floor(x*5.+.5)/5.; q*=1.-smoothstep(.08,.22,length(vec2(gx,gy))); x=mix(x,q,f);' }],
  ['croquis', 'Croquis', 'Dessin', { x: 'vec2 e=uTaille.y/620.*px; float s=0.; for(int i=0;i<8;i++){ float a=float(i)*.785; vec2 d=vec2(cos(a),sin(a))*e; s+=abs(lum(lire(p+d).rgb)-lum(lire(p-d).rgb)); } float L=lum(x), h=step(.5,fract((uv.x*asp+uv.y)*90.))*.16*(1.-smoothstep(.12,.4,L)); x=mix(x,vec3(.97,.95,.9)*(1.-clamp(s*.55,0.,.92)-h),f);' }],
  ['peinture', 'Peinture', 'Dessin', { e: 'vec2 e=px*uTaille.y/1080.*mix(1.,2.4,f); vec3 mi=c.rgb; float mv=9.; for(int k=0;k<4;k++){ vec2 s=vec2(k<2?-1.:1.,(k&1)==0?-1.:1.); vec3 m=vec3(0), v=vec3(0); for(int j=0;j<4;j++) for(int i=0;i<4;i++){ vec3 q=lire(p+s*vec2(i,j)*e).rgb; m+=q; v+=q*q; } m/=16.; v=abs(v/16.-m*m); float w=v.r+v.g+v.b; if(w<mv){ mv=w; mi=m; } } c.rgb=mix(c.rgb,mi,min(1.,f*1.5));', x: 'x=mix(vec3(lum(x)),x,1.+.25*f);' }],
  ['trame', 'Points d’impression', 'Dessin', { x: 'float n=mix(170.,70.,f); vec2 q=vec2(uv.x*asp,uv.y)*n; vec3 h; for(int i=0;i<3;i++){ float a=.26+float(i)*.52; vec2 r=mat2(cos(a),sin(a),-sin(a),cos(a))*q; float v=clamp(x[i],0.,1.); h[i]=smoothstep(-.08,.08,length(fract(r)-.5)-.72*sqrt(1.-v)); } x=mix(x,h,min(1.,f*1.2));' }],
  ['journal', 'Journal', 'Dessin', { x: 'float n=mix(180.,90.,f); vec2 q=mat2(.707,.707,-.707,.707)*vec2(uv.x*asp,uv.y)*n; float h=smoothstep(-.1,.1,length(fract(q)-.5)-.72*sqrt(1.-clamp(lum(x)*1.1,0.,1.))); x=mix(x,mix(vec3(.1,.09,.08),vec3(.93,.9,.82),h),f);' }],
  ['gravure', 'Gravure', 'Dessin', { x: 'float L=clamp(lum(x),0.,1.), w=sin((uv.y+sin(uv.x*9.)*.012+L*.02)*620.)*.5+.5; x=mix(x,mix(vec3(.12,.1,.16),vec3(.95,.92,.84),smoothstep(-.12,.12,w-(1.-L)*.95)),f);' }],
  ['popart', 'Pop art', 'Dessin', { p: 'p=fract(p*2.);', x: 'vec2 g=floor(uv*2.); float k=g.x+g.y*2.; float L=floor(clamp(lum(x)*1.15,0.,.99)*3.)/2.; vec3 a=k<.5?vec3(.95,.1,.45):k<1.5?vec3(.05,.45,.9):k<2.5?vec3(.98,.5,.05):vec3(.1,.65,.35), b=k<.5?vec3(1.,.9,.1):k<1.5?vec3(1.,.55,.8):k<2.5?vec3(.4,.95,.95):vec3(1.,.95,.5); x=mix(x,L<.25?a*.25:L<.75?a:b,f);' }],
  ['duo', 'Deux couleurs', 'Dessin', { x: 'float L=smoothstep(.05,.95,lum(x)); x=mix(x,mix(vec3(.2,.05,.42),vec3(1.,.78,.3),L),f);' }], ['pochoir', 'Pochoir', 'Dessin', { x: 'x=mix(x,vec3(smoothstep(.42,.46,lum(x))),f);' }],
  ['relief', 'Relief', 'Dessin', { x: 'vec2 e=uTaille.y/720.*px; float d=lum(lire(p-e).rgb)-lum(lire(p+e).rgb); x=mix(x,vec3(.5+d*2.2),f);' }], ['negatif', 'Négatif', 'Dessin', { x: 'x=mix(x,1.-x,f);' }], ['solaire', 'Solarisation', 'Dessin', { x: 'x=mix(x,1.-abs(2.*clamp(x,0.,1.)-1.),f);' }],
  ['rouge', 'Rouge seul', 'Dessin', { x: 'float k=smoothstep(.08,.3,x.r-max(x.g,x.b)); x=mix(x,mix(vec3(lum(x)),x*vec3(1.1,1.,1.),k),f);' }],
  ['onde', 'Ondulation', 'Déformation', { p: 'p+=vec2(sin(p.y*18.+t*4.),cos(p.x*14.+t*3.))*.014*f;' }], ['chaleur', 'Air brûlant', 'Déformation', { p: 'p+=(vec2(bruit(vec2(p.x*22.,p.y*16.+t*3.)),bruit(vec2(p.x*22.+9.,p.y*16.+t*3.)))-.5)*.022*f;' }],
  ['oeil', 'Grand angle', 'Déformation', { p: 'float r=length(c*vec2(asp,1)); p=.5+c*(1.+f*(r*r*1.1-.28));' }], ['pince', 'Pincement', 'Déformation', { p: 'vec2 q=c*vec2(asp,1.); float r=length(q); p=.5+c*mix(1.,pow(max(r,1e-3)/.6,-.55),f*.7*smoothstep(.6,0.,r));' }],
  ['goutte', 'Onde de choc', 'Déformation', { p: 'vec2 q=c*vec2(asp,1.); float r=length(q), a=fract(t*.8)*1.1; float k=exp(-pow((r-a)*14.,2.)); p-=q/max(r,1e-3)/vec2(asp,1.)*k*.06*f;' }],
  ['kaleido', 'Kaléidoscope', 'Écran partagé', { p: 'vec2 q=c*vec2(asp,1); float n=6.2832/(4.+floor(f*4.)*2.), a=atan(q.y,q.x)+t*.25; a=abs(mod(a,n)-n*.5); q=vec2(cos(a),sin(a))*length(q); p=.5+q/vec2(asp,1); p=abs(mod(p+1.,2.)-1.);' }],
  ['miroir', 'Miroir', 'Écran partagé', { p: 'if(p.x>.5) p.x=1.-p.x;' }], ['miroirv', 'Reflet dans l’eau', 'Écran partagé', { p: 'if(p.y>.5){ p.y=1.-p.y; p.x+=sin(p.y*60.+t*4.)*.006*f; }' }], ['miroir4', 'Quatre reflets', 'Écran partagé', { p: 'p=.5-abs(p-.5);' }],
  ['deux', 'Écran en deux', 'Écran partagé', { p: 'p.x=fract(p.x*2.)*.5+.25;' }], ['trois', 'Écran en trois', 'Écran partagé', { p: 'if(asp<1.) p.y=(fract(p.y*3.)+1.)/3.; else p.x=(fract(p.x*3.)+1.)/3.;' }], ['quatre', 'Écran en quatre', 'Écran partagé', { p: 'p=fract(p*2.);' }], ['neuf', 'Écran en neuf', 'Écran partagé', { p: 'p=fract(p*3.);' }],
  ['tunnel', 'Tunnel infini', 'Écran partagé', { p: 'float m=max(max(abs(c.x),abs(c.y))*2.,1e-4); p=.5+c/m*exp2(fract(log2(m)*(.6+f)+t*.4)-1.);' }],
  ['cinema', 'Bandes cinéma', 'Cadre', { x: 'float b=.13*f; if(uv.y<b||uv.y>1.-b) x=vec3(0);' }], ['polaroid', 'Polaroïd', 'Cadre', { p: 'p=.5+(p-vec2(.5,.47))*(1.+.16*f);', x: 'vec2 q=min(uv,1.-uv)*vec2(asp,1.); float b=.055*(.4+f); if(q.x<b||uv.y<b||uv.y>1.-b*2.4) x=vec3(.97,.955,.92)-.03*bruit(uv*300.);' }],
  ['arrondi', 'Coins ronds', 'Cadre', { x: 'vec2 b=vec2(asp,1.)*.5-.03, q=abs((uv-.5)*vec2(asp,1.))-b+.09*(.4+f); float d=length(max(q,0.))-.09*(.4+f); x*=smoothstep(.003,-.003,d);' }], ['pellicule', 'Pellicule', 'Cadre', { x: 'float b=.09; if(uv.x*asp<b||(1.-uv.x)*asp<b){ vec2 q=vec2(min(uv.x,1.-uv.x)*asp/b-.5,fract(uv.y*9.+t*.6)-.5); float d=max(abs(q.x)-.26,abs(q.y)-.26); x=mix(vec3(.05),vec3(.93,.9,.84),smoothstep(.02,-.02,d)); }' }],
  ['neige', 'Neige', 'Particules', { x: 'x+=points(vec2(uv.x*asp,uv.y),12.,.5,.14,t)*f;' }], ['pluie', 'Pluie', 'Particules', { x: 'vec2 q=vec2(uv.x*asp*70.+uv.y*6.,uv.y*3.-t*7.); vec2 g=floor(q); q.y+=alea(vec2(g.x,1))*9.; x+=.32*f*step(.82,alea(floor(q)))*smoothstep(.5,.0,abs(fract(q.x)-.5))*smoothstep(1.,.3,fract(q.y));' }],
  ['etincelles', 'Étincelles', 'Particules', { x: 'x+=vec3(1.,.62,.2)*points(vec2(uv.x*asp,uv.y),16.,-.7,.11,t)*f*1.4;' }], ['poussiere', 'Poussière', 'Particules', { x: 'x+=vec3(1.,.95,.85)*points(vec2(uv.x*asp,uv.y)+vec2(t*.03,0.),20.,-.06,.09,t)*f*.7;' }],
  ['confettis', 'Confettis', 'Particules', { x: 'for(int j=0;j<3;j++){ float e=float(j); vec2 q=vec2(uv.x*asp,uv.y)*(9.+e*4.); q.y-=t*(2.+e*.7); q.x+=sin(t*1.5+e*2.+floor(q.y))*.3; vec2 g=floor(q), l=fract(q)-.3-.4*vec2(alea(g+e),alea(g+e+7.)); float a=t*3.*(alea(g)-.5)*4.; l=mat2(cos(a),sin(a),-sin(a),cos(a))*l; l.y/=max(.15,abs(cos(t*5.+alea(g+2.)*6.))); if(alea(g+e*3.)>1.-.5*f&&abs(l.x)<.11&&abs(l.y)<.07) x=.55+.45*cos(6.28*(alea(g+5.)+vec3(0,.33,.67))); }' }],
  ['coeurs', 'Cœurs', 'Particules', { x: 'for(int j=0;j<2;j++){ float e=float(j); vec2 q=vec2(uv.x*asp,uv.y)*(6.+e*3.); q.y+=t*(1.1+e*.5); q.x+=sin(t+e*2.+floor(q.y))*.2; vec2 g=floor(q), l=(fract(q)-.3-.4*vec2(alea(g+e),alea(g+e+7.)))*(5.+3.*alea(g+4.)); l.y=-l.y+.2; l.x=abs(l.x); float h=l.x*l.x+l.y*l.y-.6; float k=h*h*h-l.x*l.x*l.y*l.y*l.y; if(alea(g+e*3.)>1.-.45*f) x=mix(x,vec3(1.,.25+.2*alea(g),.42),smoothstep(.02,-.02,k)*.92); }' }],
  ['bulles', 'Bulles', 'Particules', { x: 'for(int j=0;j<3;j++){ float e=float(j); vec2 q=vec2(uv.x*asp,uv.y)*(4.+e*2.5); q.y+=t*(.5+e*.2); q.x+=sin(t*.8+e*2.+floor(q.y))*.2; vec2 g=floor(q), l=fract(q)-.3-.4*vec2(alea(g+e),alea(g+e+7.)); float r=.08+.13*alea(g+4.), d=length(l); if(alea(g+e*3.)>.55) x+=f*(smoothstep(r,r*.85,d)*(.08+.5*smoothstep(r*.6,r,d))+.6*smoothstep(r*.25,0.,length(l+r*.4))); }' }],
  ['lucioles', 'Lucioles', 'Particules', { x: 'x*=1.-.25*f; for(int j=0;j<2;j++){ float e=float(j); vec2 q=vec2(uv.x*asp,uv.y)*(5.+e*3.)+vec2(sin(t*.4+e),cos(t*.3+e)); vec2 g=floor(q); vec2 l=fract(q)-.5-.28*vec2(sin(t*alea(g)+6.*alea(g+1.)),cos(t*alea(g+2.)+6.*alea(g+3.))); x+=vec3(.95,1.,.4)*exp(-dot(l,l)*190.)*(.5+.5*sin(t*3.+alea(g)*20.))*f*1.3*step(.4,alea(g+e*9.)); }' }],
  ['etoiles', 'Scintillement', 'Particules', { x: 'vec2 q=vec2(uv.x*asp,uv.y)*9.; vec2 g=floor(q), l=fract(q)-.3-.4*vec2(alea(g),alea(g+7.)); float k=pow(.5+.5*sin(t*3.+alea(g+2.)*30.),6.)*step(.55,alea(g+4.)); l=abs(l); x+=vec3(1.,.96,.82)*k*f*(.0032/(l.x*l.y*14.+.0032)*smoothstep(.3,.0,l.x+l.y)+.004/(dot(l,l)+.004)*.5);' }],
  ['petales', 'Pétales', 'Particules', { x: 'for(int j=0;j<3;j++){ float e=float(j); vec2 q=vec2(uv.x*asp,uv.y)*(5.+e*2.5); q.y-=t*(.7+e*.3); q.x-=t*.5+sin(t*.9+e+floor(q.y))*.35; vec2 g=floor(q), l=fract(q)-.35-.3*vec2(alea(g+e),alea(g+e+7.)); float a=t*1.4+alea(g)*6.3; l=mat2(cos(a),sin(a),-sin(a),cos(a))*l; l.x*=1.9+sin(t*2.+alea(g)*9.)*.7; if(alea(g+e*3.)>1.-.5*f) x=mix(x,mix(vec3(1.,.62,.74),vec3(1.,.9,.93),l.y*5.+.5),smoothstep(.13,.11,length(l))*.95); }' }],
  ['brume', 'Brume', 'Particules', { x: 'float n=0.,a=.5; vec2 q=vec2(uv.x*asp,uv.y)*2.2+vec2(t*.12,0.); for(int i=0;i<4;i++){ n+=a*bruit(q); q=q*2.1+vec2(t*.05,3.); a*=.5; } x=mix(x,vec3(.86,.88,.92),clamp(smoothstep(.3,.85,n)*(.35+uv.y*.8)*f,0.,.92));' }],
  ['feu', 'Flammes', 'Particules', { x: 'float n=0.,a=.5; vec2 q=vec2(uv.x*asp*4.,uv.y*2.5+t*2.2); for(int i=0;i<4;i++){ n+=a*bruit(q); q=q*2.05+vec2(0.,t*.8); a*=.5; } float k=clamp((uv.y-1.+.5*f)*2.6+n*.95-.45,0.,1.); x=1.-(1.-clamp(x,0.,1.))*(1.-clamp(vec3(k*2.2,k*k*1.7,k*k*k*.8),0.,1.));' }],
  // Effets de kill : tout se joue dans la première seconde, puis recommence
  ['choc', 'Image choc', 'Kill', { x: 'float u=fract(t*1.25)/1.25, m=0.; if(u<.2){ for(int i=0;i<18;i++){ float n=float(i); m+=lum(lire(p+vec2(cos(n*2.4)/asp,sin(n*2.4))*sqrt((n+.5)/18.)*.11).rgb); } m/=18.; float L=smoothstep(m-.075,m-.005,lum(x))*smoothstep(.1,.2,lum(x)), i=step(1.,mod(floor(u*15.),2.)); x=mix(x,mix(vec3(L),mix(vec3(.95,.03,.07),vec3(.02,0.,.015),L),i),min(1.,f*1.15)); }' }],
  ['eclair', 'Éclair', 'Kill', { x: 'float u=fract(t*1.25)/1.25, s=floor(u*13.), e=exp(-u*3.4)*(.62+.38*step(.35,alea(vec2(s,3.))))*step(.02,u), g=0., h=0.; vec2 q=vec2((uv.x-.5)*asp,uv.y); for(int i=0;i<4;i++){ float n=float(i), fin=.6+.2*alea(vec2(n,s)), y=q.y/fin, d0=(alea(vec2(n,1.))-.5)*.9*asp, d1=n<1.?0.:(n-2.)*.4*asp; float z=mix(d0,d1,y)+((bruit(vec2(q.y*6.+s*3.,n*9.))-.5)*.22+(bruit(vec2(q.y*25.,n*5.+s))-.5)*.085+(bruit(vec2(q.y*80.,n+s))-.5)*.026)*smoothstep(0.,.25,1.-y); float d=abs(q.x-z), k=smoothstep(1.02,.9,y)*(n<1.?1.:.45), w=(n<1.?.0075:.0035)*(1.25-.6*y); g+=smoothstep(w*1.5,w*.4,d)*k; h+=(.018/(d+.02)+.05/(d+.16))*k; } x=mix(x,x*vec3(.2,.27,.55),min(1.,e*1.7)*.85*f); x=1.-(1.-clamp(x,0.,1.))*(1.-clamp((h*vec3(.32,.5,1.)*.62+g*vec3(.85,.94,1.))*min(1.,e*1.9)*f,0.,1.)); x+=vec3(.5,.62,.9)*exp(-u*30.)*.45*f;' }],
  ['brise', 'Écran brisé', 'Kill', { p: 'float u=fract(t*.8)*1.25; vec4 k=eclat(vec2(c.x*asp,c.y)); float e=f*smoothstep(1.,.5,u); p=.5+c*(1.-.07*e)+k.xy*.07*e;', x: 'float u=fract(t*.8)*1.25, e=smoothstep(1.,.6,u)*f; vec2 q=vec2((uv.x-.5)*asp,uv.y-.5); vec4 k=eclat(q); x*=1.+(k.w-.5)*.6*e; x=mix(x,x*.35,smoothstep(.009,.003,k.z)*.8*e); x=mix(x,vec3(.93,.97,1.),smoothstep(.0034,.0012,k.z)*min(1.,e*1.3)); x=mix(x,vec3(.9,.95,1.),smoothstep(.035,.008,length(q))*.75*e); x+=exp(-u*26.)*.35*f;' }],
  ['gerbe', 'Gerbe d’étincelles', 'Kill', { x: 'float u=fract(t*.9)/.9; vec2 q=vec2((uv.x-.5)*asp,uv.y-.5); vec3 s=vec3(0); for(int i=0;i<52;i++){ float n=float(i)+floor(t*.9)*61., a=6.2832*alea(vec2(n,2.)), v=.16+.85*pow(alea(vec2(n,5.)),1.2); vec2 d=vec2(cos(a),sin(a))*v; float w=max(0.,u-.075); vec2 A=d*(1.-exp(-u*4.6))+vec2(0.,.38*u*u), Z=d*(1.-exp(-w*4.6))+vec2(0.,.38*w*w), z=A-Z; float h=clamp(dot(q-Z,z)/max(dot(z,z),1e-6),0.,1.), l=length(q-Z-z*h), r=.0035+.003*alea(vec2(n,7.)); s+=(mix(vec3(1.,.3,.03),vec3(1.,.93,.7),h)*smoothstep(r,r*.3,l)*1.3+vec3(1.,.4,.08)*.0022/(l+.004))*smoothstep(1.,.35,u+.3*alea(vec2(n,8.)))*(.35+.65*h); } x=mix(x,x*vec3(.62,.5,.45),smoothstep(.75,.1,u)*.7*f); x=1.-(1.-clamp(x,0.,1.))*(1.-clamp(s*f*1.25,0.,1.)); x+=vec3(1.,.55,.2)*exp(-length(q)*7.-u*12.)*.9*f;' }],
  ['vitesse', 'Lignes de vitesse', 'Kill', { x: 'vec2 q=(uv-.5)*2.; float r=length(q), a=(atan(q.y,q.x)/6.2832+.5)*110., s=floor(t*15.), n=floor(a), k=alea(vec2(n,s)), d=.55+.5*alea(vec2(n,s+9.)); x=mix(x,vec3(1.),step(.45,k)*smoothstep(d,d+.16,r)*smoothstep(.5,.3,abs(fract(a)-.5)/clamp((r-d)*1.9,.02,1.))*f);' }],
  ['alerte', 'Bords rouges', 'Kill', { x: 'float r=length((uv-.5)*2.), e=pow(1.-fract(t*1.25),1.6); x=mix(x,vec3(.78,.01,.03),smoothstep(.5,1.35,r+.12*bruit(uv*vec2(9.*asp,9.)))*e*min(1.,f*1.2));' }],
];
export const EFFETS = E.map(([id, nom, famille]) => [id, nom, famille]);
const CODE_EFFET = Object.fromEntries(E.map(([id, , , code]) => [id, code]));
/** Effets qui bougent tout seuls, même sur une image arrêtée : leur code lit l'heure (t). */
export const EFFETS_VIVANTS = new Set(E.filter(([, , , code]) => Object.values(code).some((x) => /\bt\b/.test(x))).map(([id]) => id));

// Filtres : simples recettes de couleur. o = teinte des ombres, l = teinte des lumières.
const F = (nom, cat, r) => ({ nom, cat, ...r });
export const FILTRES = {
  soleil: F('Plein soleil', 'Quotidien', { temp: 0.22, sat: 0.15, lum: 0.06, l: [0.06, 0.03, -0.04] }), miel: F('Miel', 'Quotidien', { temp: 0.35, sat: 0.05, contraste: 0.05, o: [0.05, 0.02, -0.03], l: [0.06, 0.03, -0.06] }),
  vif: F('Vif', 'Quotidien', { sat: 0.45, contraste: 0.12 }), net: F('Net et clair', 'Quotidien', { contraste: 0.1, lum: 0.07, sat: 0.08, nettete: 0.5 }), pastel: F('Pastel', 'Quotidien', { delave: 0.15, sat: -0.15, lum: 0.1, l: [0.04, 0, 0.04] }), rose: F('Rose', 'Quotidien', { o: [0.05, -0.01, 0.05], l: [0.06, -0.01, 0.03], lum: 0.03 }),
  peche: F('Pêche', 'Quotidien', { temp: 0.12, lum: 0.1, sat: 0.05, delave: 0.06, l: [0.07, 0.02, 0] }), porcelaine: F('Porcelaine', 'Quotidien', { lum: 0.16, contraste: -0.06, sat: -0.1, l: [0.02, 0.01, 0.03] }), matin: F('Matin', 'Quotidien', { lum: 0.1, temp: -0.06, delave: 0.08, l: [0.05, 0.04, 0] }), cafe: F('Café', 'Quotidien', { temp: 0.2, sat: -0.2, contraste: 0.1, o: [0.05, 0.02, -0.02] }), gourmand: F('Gourmand', 'Quotidien', { temp: 0.16, sat: 0.32, contraste: 0.08, lum: 0.04 }),
  cinema: F('Cinéma', 'Cinéma', { contraste: 0.15, sat: 0.05, o: [-0.05, 0.02, 0.07], l: [0.07, 0.02, -0.06] }), blockbuster: F('Grand spectacle', 'Cinéma', { contraste: 0.25, sat: 0.1, o: [-0.09, 0.03, 0.11], l: [0.12, 0.03, -0.1] }), thriller: F('Thriller', 'Cinéma', { contraste: 0.22, sat: -0.3, lum: -0.06, o: [-0.03, 0.04, 0.05] }), matrice: F('Matrice', 'Cinéma', { contraste: 0.2, sat: -0.2, o: [-0.04, 0.07, -0.01], l: [-0.02, 0.05, -0.03] }),
  western: F('Western', 'Cinéma', { temp: 0.28, sat: -0.1, contraste: 0.18, o: [0.05, 0.01, -0.05], l: [0.08, 0.05, -0.04] }), drame: F('Drame', 'Cinéma', { contraste: 0.3, sat: -0.4, nettete: 0.4, vignette: 0.3 }), scifi: F('Science-fiction', 'Cinéma', { temp: -0.18, contraste: 0.2, o: [-0.05, 0.01, 0.1], l: [0.03, 0.05, 0.06] }), romance: F('Romance', 'Cinéma', { lum: 0.05, delave: 0.08, o: [0.06, 0, 0.04], l: [0.07, 0.02, 0] }), desert: F('Désert', 'Cinéma', { temp: 0.3, sat: -0.15, contraste: 0.15, delave: 0.04, l: [0.05, 0.02, -0.03] }),
  argentique: F('Argentique', 'Pellicule', { delave: 0.12, sat: -0.12, temp: 0.1, grain: 0.35, o: [0, 0.03, 0.03] }), annees90: F('Années 90', 'Pellicule', { delave: 0.08, sat: 0.2, contraste: 0.1, o: [0.05, -0.02, 0.05], grain: 0.2 }), dore: F('Pellicule dorée', 'Pellicule', { temp: 0.2, sat: 0.1, grain: 0.2, delave: 0.05, o: [0.03, 0.02, -0.02], l: [0.07, 0.05, -0.05] }), portrait: F('Pellicule portrait', 'Pellicule', { sat: -0.08, lum: 0.05, grain: 0.15, delave: 0.05, o: [0.02, 0.01, 0.02], l: [0.05, 0.02, 0] }),
  verte: F('Pellicule verte', 'Pellicule', { grain: 0.25, sat: -0.05, o: [-0.02, 0.05, 0.02], l: [0.04, 0.04, -0.03] }), tungstene: F('Tungstène', 'Pellicule', { temp: -0.2, grain: 0.25, contraste: 0.1, o: [0, 0.01, 0.07], l: [0.09, 0.02, -0.04] }), jetable: F('Appareil jetable', 'Pellicule', { sat: 0.18, contraste: 0.2, lum: 0.05, vignette: 0.45, grain: 0.3, o: [-0.02, 0.03, 0.04] }), instantane: F('Instantané', 'Pellicule', { delave: 0.16, sat: -0.1, temp: 0.12, o: [0.02, 0.04, 0.06], l: [0.06, 0.03, -0.05] }), sepia: F('Sépia', 'Pellicule', { sat: -0.8, temp: 0.5, o: [0.08, 0.02, -0.05], l: [0.1, 0.03, -0.12] }),
  foret: F('Forêt', 'Nature', { temp: -0.05, sat: -0.05, o: [-0.03, 0.05, 0], l: [0.03, 0.03, -0.04], contraste: 0.08 }), lagon: F('Lagon', 'Nature', { sat: 0.25, lum: 0.05, o: [-0.05, 0.03, 0.06], l: [0, 0.03, 0.04] }), automne: F('Automne', 'Nature', { temp: 0.24, sat: 0.18, o: [0.05, 0, -0.04], l: [0.06, 0.01, -0.06], contraste: 0.08 }), printemps: F('Printemps', 'Nature', { sat: 0.2, lum: 0.08, l: [0.03, 0.05, 0] }), glace: F('Glace', 'Nature', { temp: -0.25, sat: -0.2, lum: 0.08, contraste: 0.08 }), orage: F('Orage', 'Nature', { sat: -0.35, contraste: 0.25, lum: -0.05, temp: -0.12, nettete: 0.3 }), crepuscule: F('Crépuscule', 'Nature', { o: [0.03, -0.02, 0.1], l: [0.12, 0.02, -0.04], contraste: 0.1 }),
  nuit: F('Nuit bleue', 'Nuit', { temp: -0.3, contraste: 0.12, lum: -0.08, o: [-0.02, 0, 0.08] }), cyber: F('Cyber', 'Nuit', { sat: 0.3, contraste: 0.2, o: [0.02, -0.04, 0.14], l: [0.1, -0.04, 0.08] }), neonville: F('Ville néon', 'Nuit', { sat: 0.35, contraste: 0.15, o: [0.05, -0.05, 0.12], l: [0, 0.05, 0.08] }), lampadaire: F('Lampadaire', 'Nuit', { temp: 0.3, lum: -0.05, contraste: 0.2, o: [-0.02, 0, 0.06], l: [0.1, 0.05, -0.08] }), club: F('Club', 'Nuit', { sat: 0.4, contraste: 0.25, o: [0.12, -0.06, 0.1], l: [0.08, -0.03, 0.05] }),
  noirblanc: F('Noir et blanc', 'Noir et blanc', { sat: -1, contraste: 0.15 }), noir: F('Film noir', 'Noir et blanc', { sat: -1, contraste: 0.45, vignette: 0.6, grain: 0.3 }), argent: F('Argent', 'Noir et blanc', { sat: -1, contraste: 0.05, lum: 0.08, delave: 0.06, l: [0.01, 0.015, 0.03] }), encre: F('Encre', 'Noir et blanc', { sat: -1, contraste: 0.7, nettete: 0.6 }), charbon: F('Charbon', 'Noir et blanc', { sat: -1, contraste: 0.25, lum: -0.12, grain: 0.45, delave: 0.05 }), selenium: F('Sélénium', 'Noir et blanc', { sat: -1, contraste: 0.2, o: [0.04, 0, 0.05], l: [0.03, 0.02, 0] }),
  plat: F('Gris doux', 'Style', { sat: -0.4, delave: 0.1, contraste: -0.1 }), decolore: F('Blanchi', 'Style', { sat: -0.55, contraste: 0.45, lum: 0.04 }), acide: F('Acide', 'Style', { sat: 0.6, contraste: 0.2, o: [-0.05, 0.08, -0.03], l: [0.06, 0.05, -0.1] }), lavande: F('Lavande', 'Style', { delave: 0.1, o: [0.06, 0, 0.12], l: [0.03, 0, 0.06], sat: -0.05 }), menthe: F('Menthe', 'Style', { delave: 0.08, o: [-0.03, 0.05, 0.05], l: [0, 0.05, 0.02] }), rouille: F('Rouille', 'Style', { temp: 0.25, sat: 0.05, contraste: 0.2, o: [0.07, 0, -0.03], l: [0.05, 0, -0.04] }),
};

const HSV = `
vec3 versHSV(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-6)),d/(q.x+1e-6),q.x); }
vec3 versRVB(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.); return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y); }`;
/** Programme des couleurs et effets d'un clip : ne contient que ce qui sert, pour rester rapide sur téléphone. */
export function shaderEffet({ effets = [], bruit, peau, nettete, cle, personne, roues, courbes, hsl, isoler, lut, autres = true }) {
  const etape = (k) => effets.map((id, i) => (CODE_EFFET[id]?.[k] ? `{ float f=uForce[${i}]; ${k === 'p' ? 'vec2 c=p-.5; ' : ''}${CODE_EFFET[id][k]} }\n` : '')).join('');
  return `${TETE}
precision highp sampler3D;
uniform sampler2D uTex, uMasque, uCourbes, uFlouT; ${lut ? 'uniform sampler3D uLut; uniform vec2 uLutP;' : ''}
uniform vec2 uTaille; uniform float uTemps; uniform float uForce[4]; uniform bool uOpaque;
uniform float uExpo,uContraste,uSat,uTemp,uTeinte,uLumieres,uOmbres,uNettete,uDelave,uVignette,uGrain,uPeau,uBruit;
uniform vec3 uTO,uTL,uCouleurCle; uniform vec2 uTolCle; uniform vec3 uLift,uGamma,uGain,uOffset; uniform vec3 uHSL[8]; uniform vec3 uQ; uniform vec4 uQT,uQR; uniform vec4 uPers,uPersF; uniform vec3 uPersC;
vec4 lire(vec2 p){ vec4 c=texture(uTex,p); return c.a>0. ? vec4(c.rgb/c.a,c.a) : c; }
vec4 disque(vec2 p,float r,float asp){ if(r<1e-4) return lire(p); vec4 s=vec4(0); float n=0.; for(int i=0;i<40;i++){ float k=float(i), q=sqrt((k+.5)/40.)*r; vec4 v=lire(p+vec2(cos(k*2.4)/asp,sin(k*2.4))*q); float w=.35+lum(v.rgb)*lum(v.rgb); s+=v*w; n+=w; } return s/n; }
float points(vec2 p,float n,float v,float taille,float t){ float s=0.; for(int j=0;j<3;j++){ float e=float(j+1); vec2 q=p*n*e*.6; q.y-=t*v*e*.6; q.x+=sin(t*.6+e+floor(q.y))*.25; vec2 g=floor(q); vec2 o=vec2(alea(g+e),alea(g+e+7.)); s+=smoothstep(taille,0.,length(fract(q)-.2-.6*o))*step(.55,alea(g+e*3.)); } return s; }
${effets.includes('brise') ? `float fente(float k){ return k+(alea(vec2(mod(k,13.),4.))-.5)*.7; }
// Vitre cassée depuis le centre, en toile d'araignée : décalage du morceau, distance à la fente, teinte
vec4 eclat(vec2 q){ float r=length(q), a=(atan(q.y,q.x)/6.2832+.5)*13.+(bruit(vec2(r*9.,3.))-.5)*.05, i=floor(a); if(a<fente(i)) i-=1.; else if(a>=fente(i+1.)) i+=1.; float A=fente(i), B=fente(i+1.), u=6.2832/13., s=mod(i,13.), v=r*cos((a-(A+B)*.5)*u), o=alea(vec2(s,21.)), z=log2(v/.045+1.)*1.15+o, k=floor(z); if(alea(vec2(s,k))<.28) k-=1.;
  float d=min(r*min(a-A,B-a)*u,min(abs(v-(exp2((k-o)/1.15)-1.)*.045),abs(v-(exp2((floor(z)+1.-o)/1.15)-1.)*.045)+step(alea(vec2(s,floor(z)+1.)),.28))); return vec4(alea(vec2(s,k+3.))-.5,alea(vec2(s,k+5.))-.5,d,alea(vec2(s,k+11.))); }` : ''}
${hsl || isoler ? HSV : ''}
${cle ? 'uniform vec3 uCleBord; float cleA(vec3 c){ vec3 k=uCouleurCle; vec2 A=vec2(-.169*c.r-.331*c.g+.5*c.b,.5*c.r-.419*c.g-.081*c.b), B=vec2(-.169*k.r-.331*k.g+.5*k.b,.5*k.r-.419*k.g-.081*k.b); return smoothstep(uTolCle.x*.45,uTolCle.x*.45+.01+uTolCle.y*.25,distance(A,B)); }' : ''}
void main(){
  float asp=uTaille.x/uTaille.y, t=uTemps; vec2 p=uv, px=1./uTaille;
${etape('p')}${effets.some((id) => CODE_EFFET[id]?.p) && !effets.some((id) => id === 'oeil' || id === 'crt') ? '  p=1.-abs(1.-mod(p,2.)); // les bords déplacés sont prolongés en miroir, sans trou noir' : ''}
  vec4 c=lire(p);
${bruit ? `{ vec3 s=c.rgb; float n=1., k=mix(900.,70.,uBruit); vec2 e=px*max(1.,uTaille.y/1080.)*(1.+uBruit*2.); for(int i=0;i<28;i++){ float j=float(i); vec3 q=lire(p+vec2(cos(j*2.4),sin(j*2.4))*sqrt(j+1.)*.75*e).rgb; vec3 d=q-c.rgb; float w=exp(-dot(d,d)*k); s+=q*w; n+=w; } c.rgb=s/n; }` : ''}
${etape('e')}
${peau ? `{ vec3 s=vec3(0); float n=0.; for(int i=0;i<28;i++){ float k=float(i); vec2 o=vec2(cos(k*2.4),sin(k*2.4)*asp)*sqrt(k+.5)*.0016; vec3 q=lire(p+o).rgb; float w=exp(-dot(q-c.rgb,q-c.rgb)*90.); s+=q*w; n+=w; }
    float cb=-.169*c.r-.331*c.g+.5*c.b, cr=.5*c.r-.419*c.g-.081*c.b; float z=smoothstep(.0,.05,cr)*smoothstep(.02,-.04,cb)*smoothstep(.36,.26,cr); c.rgb=mix(c.rgb,s/n,z*uPeau*.9); }` : ''}
${nettete ? `{ vec3 m=(lire(p+vec2(px.x,0)).rgb+lire(p-vec2(px.x,0)).rgb+lire(p+vec2(0,px.y)).rgb+lire(p-vec2(0,px.y)).rgb)*.25; c.rgb+=(c.rgb-m)*uNettete*1.6; }` : ''}
${cle ? `{ vec3 k=uCouleurCle; float a=cleA(c.rgb); // uCleBord : ombre gardée, bord rogné, bord fondu
    if(uCleBord.y+uCleBord.z>0.){ float mn=a, s=a*2., n=2.; vec2 e=px*max(1.,uTaille.y/1080.); for(int i=0;i<12;i++){ float r=float(i)*2.4; vec2 o=vec2(cos(r),sin(r))*e*sqrt((float(i)+1.)/12.); if(uCleBord.y>0.) mn=min(mn,cleA(lire(p+o*6.*uCleBord.y).rgb)); if(uCleBord.z>0.){ s+=cleA(lire(p+o*9.*uCleBord.z).rgb); n+=1.; } } a=min(mn,mix(a,s/n,step(1e-3,uCleBord.z))); }
    float ombre=(1.-a)*uCleBord.x*clamp((.94-lum(c.rgb)/max(lum(k),.05))*1.7,0.,1.);
    if(k.g>k.r&&k.g>k.b) c.g=min(c.g,max(c.r,c.b)*1.04); else if(k.b>k.r) c.b=min(c.b,max(c.r,c.g)*1.06);
    float total=a+ombre; c.rgb*=a/max(total,1e-4); c.a*=total; }` : ''}
${personne ? `{ float m=smoothstep(.35,.75,texture(uMasque,p).r); // uPers : enlever, flouter, contour, assombrir ou teinter le fond
    if(uPers.z>0.){ float d=0.; for(int i=0;i<16;i++){ float a=float(i)*.3927; d=max(d,smoothstep(.35,.75,texture(uMasque,p+vec2(cos(a)/asp,sin(a))*.012*uPers.z).r)); } c.rgb=mix(c.rgb,uPersC,d*(1.-m)); m=max(m,d); }
    if(uPers.y>0.) c.rgb=mix(texture(uFlouT,p).rgb,c.rgb,m); c.rgb=mix(mix(c.rgb,uPersF.rgb,uPersF.a),c.rgb,m); if(uPers.w>0.) c.rgb=mix(mix(c.rgb,vec3(lum(c.rgb))*.55,uPers.w),c.rgb,m); if(uPers.x>0.) c.a*=m; }` : ''}
  vec3 x=c.rgb;
${lut ? '  { vec3 k=clamp(x,0.,1.); x=mix(x,texture(uLut,(k*(uLutP.y-1.)+.5)/uLutP.y).rgb,uLutP.x); }' : ''}
  x*=exp2(uExpo*1.5); x=(x-.5)*(1.+uContraste)+.5;
  float L=lum(clamp(x,0.,1.)); x+=uLumieres*.45*smoothstep(.4,1.,L)*(1.-L*.5)+uOmbres*.45*(1.-smoothstep(0.,.6,L))*(.25+L);
  x+=vec3(uTemp*.16,uTemp*.03-uTeinte*.1,-uTemp*.16+uTeinte*.04);
${roues ? '  x=x*uGain; x+=uLift*(1.-clamp(x,0.,1.)); x=pow(max(x,0.),1./uGamma)+uOffset;' : ''}
${courbes ? '  { vec3 k=clamp(x,0.,1.)*(255./256.)+.5/256.; x=vec3(texture(uCourbes,vec2(k.r,.5)).r,texture(uCourbes,vec2(k.g,.5)).g,texture(uCourbes,vec2(k.b,.5)).b); }' : ''}
${hsl ? `{ vec3 h=versHSV(clamp(x,0.,1.)); float a=h.x*360.; const float C[9]=float[9](0.,30.,60.,120.,180.,230.,275.,320.,360.); vec3 r=vec3(0); for(int i=0;i<8;i++) if(a>=C[i]&&a<=C[i+1]){ float u=(a-C[i])/(C[i+1]-C[i]); r=mix(uHSL[i],uHSL[(i+1)%8],u*u*(3.-2.*u)); }
    float k=smoothstep(.03,.2,h.y); h.x=fract(h.x+r.x*k*.11+1.); h.y=clamp(h.y*(1.+r.y),0.,1.); x=versRVB(h)*(1.+r.z*k*.75); }` : ''}
${isoler ? `{ vec3 h=versHSV(clamp(x,0.,1.)); float d=abs(h.x-uQ.x); d=min(d,1.-d)*2.; float m=(1.-smoothstep(uQT.x*.5,uQT.x*.5+.02+uQT.y*.3,d))*smoothstep(uQ.y*.3,uQ.y*.3+.08,h.y)*smoothstep(.02,.1,h.z); if(uQT.w>0.) m=1.-m;
    vec3 y=versRVB(vec3(fract(h.x+uQR.x*.5+1.),clamp(h.y*(1.+uQR.y),0.,1.),h.z))*exp2(uQR.z*1.5)+vec3(uQR.w*.16,uQR.w*.03,-uQR.w*.16); x=mix(uQT.z>.5&&uQT.z<1.5?vec3(lum(x)):x,y,m); if(uQT.z>1.5) x=mix(vec3(.12),x,m); }` : ''}
  x+=uTO*(1.-smoothstep(0.,.65,L))+uTL*smoothstep(.35,1.,L);
  x=mix(vec3(lum(x)),x,1.+uSat); x=x*(1.-uDelave)+uDelave*vec3(.62);
${etape('x')}
  if(uVignette!=0.){ float v=smoothstep(.35,.95,length((uv-.5)*1.35)); x*=1.-uVignette*v; }
  if(uGrain>0.) x+=(alea(floor(uv*uTaille*min(1.,1080./uTaille.y))+fract(t*7.)*91.)-.5)*.2*uGrain;
  bool dehors=!uOpaque&&(p.x<0.||p.x>1.||p.y<0.||p.y>1.); if(dehors) c.a=0.;
  x=clamp(x,0.,1.); sortie=vec4(x*c.a,c.a);
}`;
}

/** Pose un clip sur la scène : position, rotation, recadrage, masque, coins, bordure, fusion. geste : moyenne de plusieurs positions (flou de mouvement). */
export const calque = (geste) => `${TETE}
uniform sampler2D uTex,uFond; uniform vec2 uTexTaille,uScene; uniform float uOpacite; uniform vec2 uMiroir,uVolet; uniform vec4 uCadre;
uniform vec4 uPose[16]; uniform vec2 uTour[16]; uniform int uN;
uniform int uFusion,uForme; uniform vec4 uMasqueP; uniform vec3 uMasqueQ; uniform bool uFin; uniform vec2 uCoins; uniform vec3 uBordC; uniform bool uStabilise; uniform vec4 uStab;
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
  if(uFusion==7) return abs(b-s); if(uFusion==8) return (1.-2.*s)*b*b+2.*s*b; if(uFusion==9) return min(b/max(1.-s,1e-3),1.);
  if(uFusion==10) return 1.-min((1.-b)/max(s,1e-3),1.); if(uFusion==11) return mix(2.*b*s,1.-2.*(1.-b)*(1.-s),step(.5,s)); if(uFusion==12) return b+s-2.*b*s; if(uFusion==13) return max(b-s,0.);
  if(uFusion==14){ float d=lum(b)-lum(s); return clamp(s+d,0.,1.); } return s; }
float masque(vec2 n,vec2 T){
  vec2 m=(n-.5-uMasqueP.xy)*T; float cm=cos(uMasqueQ.x), sm=sin(uMasqueQ.x); m=vec2(cm*m.x+sm*m.y,-sm*m.x+cm*m.y);
  vec2 r=uMasqueP.zw*min(T.x,T.y); float d, k=min(r.x,r.y);
  if(uForme==1) d=(length(m/r)-1.)*k; else if(uForme==2){ vec2 z=abs(m)-r; d=length(max(z,0.))+min(max(z.x,z.y),0.); }
  else if(uForme==3) d=m.y; else if(uForme==4) d=abs(m.y)-r.y;
  else if(uForme==5){ vec2 z=m/r; z.y=-z.y+.15; z.x=abs(z.x); float h=z.x*z.x+z.y*z.y-.62; float f=h*h*h-z.x*z.x*z.y*z.y*z.y; d=f/max(.08,length(vec2(6.*z.x*h*h-2.*z.x*z.y*z.y*z.y,6.*z.y*h*h-3.*z.x*z.x*z.y*z.y)))*k; }
  else if(uForme==7) d=max(m.y-r.y,(abs(m.x)-r.x*(m.y+r.y)/(2.*r.y))*r.y*2./length(vec2(r.x,2.*r.y))); else if(uForme==8) d=(abs(m.x/r.x)+abs(m.y/r.y)-1.)*k*.707;
  else if(uForme==9){ vec2 z=abs(m/r); d=(max(z.x*.866+z.y*.5,z.y)-.866)*k; }
  else { float an=atan(m.x,-m.y), l=length(m)/k; float z=mod(an+.6283,1.2566)-.6283; d=(l*cos(z)-.42-.58*pow(1.-abs(z)/.6283,1.6)*.72)*k; }
  float ad=1.+uMasqueQ.y*k, g=1.-smoothstep(-ad*.5,ad*.5,d); return uMasqueQ.z>0.?1.-g:g; }
vec4 pose(vec4 P,vec2 R){
  vec2 q=uv*uScene-P.xy; float c=cos(R.x), s=sin(R.x); q=vec2(c*q.x+s*q.y,-s*q.x+c*q.y);
  vec2 n=q/P.zw+.5, e=max(1./P.zw,1e-6); vec2 bord=smoothstep(vec2(0),e,n)*smoothstep(vec2(0),e,1.-n);
  if(R.x==0.) bord=step(vec2(0),n)*step(n,vec2(1));
  float al=bord.x*bord.y*uOpacite*R.y*step(n.x,uVolet.x)*step(n.y,uVolet.y);
  if(uForme>0) al*=masque(n,P.zw);
  float trait=0.; if(uCoins.x>0.||uCoins.y>0.){ float k=min(P.z,P.w), r=max(uCoins.x*k,.01); vec2 z=abs(q)-P.zw*.5+r; float d=length(max(z,0.))+min(max(z.x,z.y),0.)-r; al*=1.-smoothstep(-1.,0.,d); if(uCoins.y>0.) trait=smoothstep(-uCoins.y*k-1.,-uCoins.y*k,d); }
  n=mix(n,1.-n,uMiroir); vec2 p=uCadre.xy+n*uCadre.zw;
  if(uStabilise){ vec2 a=vec2(uTexTaille.x/uTexTaille.y,1.), w=(p-.5)*a*uStab.w; float ct=cos(uStab.z), st=sin(uStab.z); p=.5+vec2(ct*w.x+st*w.y,-st*w.x+ct*w.y)/a-uStab.xy; }
  vec4 t=uFin?cubique(p):texture(uTex,p);
  return mix(t,vec4(uBordC,1.),trait)*al; }
void main(){
  ${geste ? 'vec4 t=vec4(0); for(int i=0;i<uN;i++) t+=pose(uPose[i],uTour[i]); t/=float(uN);' : 'vec4 t=pose(uPose[0],uTour[0]);'}
  if(uFusion==0){ sortie=t; return; }
  vec4 b=texelFetch(uFond,ivec2(gl_FragCoord.xy),0); vec3 cs=t.a>0.?t.rgb/t.a:vec3(0);
  sortie=vec4(mix(b.rgb,fusion(b.rgb,cs),t.a),max(b.a,t.a)); }`;
export const CALQUE = calque(false), CALQUE_GESTE = calque(true);

// Transitions : identifiant, nom, famille, code. u avance de 0 à 1 (e : adouci), b vaut 1 au milieu, A et B sont les deux images.
const R = 'float r=length(c*vec2(uAsp,1.)), m=length(vec2(uAsp,1.))*.5;', MIR = '#define REPLI(q) abs(mod((q)+1.,2.)-1.)';
const glisse = (axe, s) => `{ float k=0.; vec4 s=vec4(0); for(int i=0;i<8;i++){ float v=clamp(u+(float(i)/8.-.5)*.05*b,0.,1.), w=v*v*(3.-2.*v); vec2 q=p+vec2(${axe})*w*${s}; bool h=${axe === '1,0' ? 'q.x' : 'q.y'}>1.||${axe === '1,0' ? 'q.x' : 'q.y'}<0.; s+=h?B(q-vec2(${axe})*${s}):A(q); } sortie=s/8.; }`;
const forme = (d) => `{ ${R} vec2 q=c*vec2(uAsp,1.); float d; ${d} sortie=AB(p,1.-smoothstep(-.006,.006,d)*step(u,.999)); }`;
const Tr = [
  ['fondu', 'Fondu', 'Fondus', 'sortie=AB(p,u);'], ['noir', 'Fondu au noir', 'Fondus', 'sortie=vec4((u<.5?A(p):B(p)).rgb*abs(2.*u-1.),1);'], ['blanc', 'Flash blanc', 'Fondus', 'sortie=mix(AB(p,step(.5,u)),vec4(1),pow(b,2.));'],
  ['flou', 'Flou', 'Fondus', 'vec4 s=vec4(0); for(int i=0;i<32;i++){ float n=float(i); s+=AB(p+vec2(cos(n*2.4)/uAsp,sin(n*2.4))*sqrt(n)*.014*b,demi);} sortie=s/32.;'],
  ['surexpose', 'Surexposition', 'Fondus', 'vec4 s=AB(p,demi); sortie=vec4(1.-(1.-s.rgb)*(1.-clamp(s.rgb*b*b*3.+b*b*b*.5,0.,1.)),1);'], ['luma', 'Fondu par la lumière', 'Fondus', 'float l=lum(B(p).rgb); sortie=AB(p,smoothstep(0.,.25,u*1.25-(1.-l)));'],
  ['encre', 'Encre', 'Fondus', 'float n=bruit(p*vec2(uAsp,1)*5.)*.6+bruit(p*vec2(uAsp,1)*14.)*.3+length(c)*.35; sortie=AB(p,1.-smoothstep(u*1.35-.08,u*1.35,n));'],
  ['poussiere', 'Désintégration', 'Fondus', 'vec2 g=floor(p*vec2(uAsp,1.)*150.); float n=alea(g)*.45+p.x*.55, k=smoothstep(n-.12,n+.12,u*1.25-.12); vec2 d=(vec2(alea(g+3.),alea(g+9.))-vec2(.2,.6))*.18*k; sortie=mix(A(p-d*step(.01,k)),B(p),smoothstep(.35,.75,k));'],
  ['glisseG', 'Glisse à gauche', 'Glissés', glisse('1,0', '1.')], ['glisseD', 'Glisse à droite', 'Glissés', glisse('1,0', '-1.')], ['glisseH', 'Glisse vers le haut', 'Glissés', glisse('0,1', '1.')], ['glisseB', 'Glisse vers le bas', 'Glissés', glisse('0,1', '-1.')],
  ['recouvre', 'Recouvre', 'Glissés', 'float x=p.x-(1.-e); if(x>=0.) sortie=B(vec2(x,p.y)); else sortie=vec4(A(p+vec2(.25*e,0)).rgb*(1.-.35*e)*(1.-.5*exp(x*18.)*b),1);'], ['decouvre', 'Découvre', 'Glissés', 'float x=p.x+e; if(x<=1.) sortie=A(vec2(x,p.y)); else sortie=vec4(B(p+vec2(.25*(e-1.),0)).rgb*(.65+.35*e)*(1.-.5*exp((1.-x)*18.)*b),1);'],
  ['fouette', 'Fouetté', 'Glissés', 'vec4 s=vec4(0); for(int i=0;i<16;i++){ float v=clamp(u+(float(i)/16.-.5)*.13*b,0.,1.); float x=p.x+v*v*(3.-2.*v)*3.; float k=floor(x); vec2 q=vec2(mod(k,2.)<1.?x-k:1.-x+k,p.y); s+=k<1.5?A(q):B(vec2(x-k<0.?0.:(k<2.5?1.-(x-k):x-k),p.y)); } sortie=s/16.;'],
  ['fouetteV', 'Fouetté vertical', 'Glissés', 'vec4 s=vec4(0); for(int i=0;i<16;i++){ float v=clamp(u+(float(i)/16.-.5)*.13*b,0.,1.); float y=p.y+v*v*(3.-2.*v)*3.; float k=floor(y); vec2 q=vec2(p.x,mod(k,2.)<1.?y-k:1.-y+k); s+=k<1.5?A(q):B(vec2(p.x,k<2.5?1.-(y-k):y-k)); } sortie=s/16.;'],
  ['volet', 'Volet', 'Glissés', 'sortie=AB(p,1.-smoothstep(e*1.04-.04,e*1.04,p.x));'], ['voletD', 'Volet inversé', 'Glissés', 'sortie=AB(p,1.-smoothstep(e*1.04-.04,e*1.04,1.-p.x));'], ['voletB', 'Volet vertical', 'Glissés', 'sortie=AB(p,1.-smoothstep(e*1.04-.04,e*1.04,p.y));'], ['diagonale', 'Diagonale', 'Glissés', 'sortie=AB(p,1.-smoothstep(e*1.02-.02,e*1.02,(p.x+p.y)*.5));'],
  ['stores', 'Stores', 'Glissés', 'sortie=AB(p,step(fract(p.x*8.),e));'], ['lamelles', 'Lamelles croisées', 'Glissés', 'float n=floor(p.y*10.), s=mod(n,2.)<1.?1.:-1.; float x=p.x+e*s; sortie=x>=0.&&x<=1.?A(vec2(x,p.y)):B(vec2(x-s,p.y));'], ['cube', 'Portes', 'Glissés', 'float x=abs(c.x); float o=e*.5; if(x<o) { float z=mix(1.25,1.,e); sortie=B(.5+c/z); } else sortie=A(vec2(.5+sign(c.x)*(x-o),p.y));'],
  ['portesV', 'Portes verticales', 'Glissés', 'float y=abs(c.y); float o=e*.5; if(y<o) { float z=mix(1.25,1.,e); sortie=B(.5+c/z); } else sortie=A(vec2(p.x,.5+sign(c.y)*(y-o)));'],
  ['zoom', 'Zoom avant', 'Zooms', 'vec4 s=vec4(0); for(int i=0;i<10;i++){ float v=clamp(u+(float(i)/10.-.5)*.09*b,0.,1.), w=v*v*(3.-2.*v); s+=mix(A(REPLI(.5+c/(1.+3.*w))),B(REPLI(.5+c*(2.-w))),demi);} sortie=s/10.;'],
  ['zoomA', 'Zoom arrière', 'Zooms', 'vec4 s=vec4(0); for(int i=0;i<10;i++){ float v=clamp(u+(float(i)/10.-.5)*.09*b,0.,1.), w=v*v*(3.-2.*v); s+=mix(A(REPLI(.5+c*(1.+w))),B(REPLI(.5+c/(4.-3.*w))),demi);} sortie=s/10.;'],
  ['zoomtourne', 'Zoom tournant', 'Zooms', 'vec4 s=vec4(0); for(int i=0;i<14;i++){ float v=clamp(u+(float(i)/14.-.5)*.1*b,0.,1.), w=v*v*(3.-2.*v), an=v<.5?w*2.2:(w-1.)*2.2, z=v<.5?1./(1.+2.*w):1./(1.+2.*(1.-w)); vec2 q=c*vec2(uAsp,1.)*z; q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; s+=AB(REPLI(.5+q/vec2(uAsp,1.)),demi); } sortie=s/14.;'],
  ['tourne', 'Tourbillon', 'Zooms', 'vec2 q=c*vec2(uAsp,1.); float r=length(q), an=b*b*5.*(1.-smoothstep(0.,1.,r)); q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; sortie=AB(REPLI(.5+q/vec2(uAsp,1.)),demi);'],
  ['bulle', 'Œil de poisson', 'Zooms', 'float r=length(c*vec2(uAsp,1.)); vec2 q=.5+c*mix(1.,.25+r*r*2.4,b*b); sortie=AB(REPLI(q),demi);'], ['etire', 'Étirement', 'Zooms', 'vec4 s=vec4(0); for(int i=0;i<12;i++){ float v=clamp(u+(float(i)/12.-.5)*.08*b,0.,1.), k=1.-abs(2.*v-1.); vec2 q=vec2(.5+c.x/(1.+k*k*9.)+(v<.5?1.:-1.)*k*k*.35,p.y); s+=AB(REPLI(q),demi);} sortie=s/12.;'],
  ['retourne', 'Carte retournée', 'Zooms', 'float an=e*3.14159, k=cos(an), z=1.-.35*sin(an)*c.x*2.*sign(k)*sign(.5-u); vec2 q=vec2(c.x/max(abs(k),1e-3),c.y*z)*(1.+.25*sin(an)); if(max(abs(q.x),abs(q.y))>.5) sortie=vec4(0,0,0,1); else sortie=vec4((k>0.?A(.5+q):B(.5+q)).rgb*(.55+.45*abs(k)),1);'],
  ['cube3d', 'Cube 3D', 'Zooms', 'float x=1.-e, s; vec2 q; bool gauche=p.x<x; float l=gauche?x:e, k=gauche?p.x/max(x,1e-3):(p.x-x)/max(e,1e-3); s=gauche?mix(1.-e*.45,1.,k):mix(1.,1.-x*.45,k); q=vec2(k,.5+c.y/s); vec4 v=gauche?A(q):B(q); sortie=abs(q.y-.5)>.5?vec4(0,0,0,1):vec4(v.rgb*mix(1.,l,.55*b+.0),1);'],
  ['rebond', 'Coup de zoom', 'Zooms', 'float z=u<.5?1.-.55*pow(u*2.,3.):1.+.35*exp(-(u-.5)*12.)*cos((u-.5)*26.); vec4 s=vec4(0); for(int i=0;i<8;i++) s+=AB(REPLI(.5+c*(z-float(i)/8.*.12*b*b)),step(.5,u)); sortie=s/8.;'],
  ['cercle', 'Cercle', 'Formes', `${R} sortie=AB(p,1.-smoothstep(e*m*1.03-.02*m,e*m*1.03,r)*step(u,.999));`], ['cercleI', 'Cercle qui se ferme', 'Formes', `${R} sortie=AB(p,smoothstep((1.-e)*m*1.03-.02*m,(1.-e)*m*1.03,r)*step(.001,u));`],
  ['losange', 'Losange', 'Formes', forme('d=abs(q.x)+abs(q.y)-e*(uAsp+1.)*.52;')], ['coeur', 'Cœur', 'Formes', forme('float k=e*e*2.4*m+1e-3; vec2 z=vec2(abs(q.x),-q.y+.12*k)/k; float h=z.x*z.x+z.y*z.y-.62; d=h*h*h-z.x*z.x*z.y*z.y*z.y;')], ['etoile', 'Étoile', 'Formes', forme('float an=atan(q.x,-q.y)+u*1.2, z=mod(an+.6283,1.2566)-.6283; d=length(q)*cos(z)*(1.+1.1*abs(z))-e*m*1.6;')],
  ['horloge', 'Horloge', 'Formes', 'float an=atan(c.x*uAsp,-c.y)/6.28318; an=fract(an+1.); sortie=AB(p,step(an,u));'], ['eventail', 'Éventail', 'Formes', 'float an=atan(c.x*uAsp,-c.y)/6.28318+1.; sortie=AB(p,step(fract(an*6.),e));'],
  ['damier', 'Damier', 'Formes', 'vec2 n=vec2(uAsp,1.)*7., g=floor(p*n); float d=mod(g.x+g.y,2.)*.45; vec2 l=abs(fract(p*n)-.5); sortie=AB(p,step(max(l.x,l.y),smoothstep(0.,.55,e-d)*.51));'], ['carreaux', 'Mosaïque', 'Formes', 'vec2 g=floor(p*vec2(uAsp,1.)*9.); sortie=AB(p,smoothstep(0.,.15,u*1.15-alea(g)));'], ['pois', 'Pois', 'Formes', 'vec2 q=p*vec2(uAsp,1.)*14.; float d=length(fract(q)-.5); sortie=AB(p,step(d,clamp(e*2.2-p.x*1.2,0.,1.)*.75));'],
  ['glitch', 'Glitch', 'Style', 'float t=floor(u*14.), l=floor(p.y*22.); float d=(alea(vec2(l,t))-.5)*.35*b*step(.4,alea(vec2(l,t+3.))); float k=step(alea(vec2(l,t+5.))*.6+.2,u); vec2 q=vec2(fract(p.x+d),p.y); vec2 z=vec2(.025*b,0); sortie=vec4(AB(q+z,k).r,AB(q,k).g,AB(q-z,k).b,1);'],
  ['rvb', 'Couleurs séparées', 'Style', 'vec2 z=vec2(.09*b*b,0); float k=demi; sortie=vec4(AB(REPLI(p+z),k).r,AB(p,k).g,AB(REPLI(p-z),k).b,1);'], ['pixels', 'Pixels', 'Style', 'float n=mix(400.,14.,pow(b,.35)); vec2 g=vec2(n*uAsp,n); vec2 q=b>.001?(floor(p*g)+.5)/g:p; sortie=AB(q,demi);'],
  ['brulure', 'Pellicule brûlée', 'Style', 'float n=bruit(p*vec2(uAsp,1)*4.+u)*.7+.3*p.x; float k=1.-smoothstep(u*1.15-.1,u*1.15,n); vec4 s=AB(p,k); float f=smoothstep(u*1.15+.16,u*1.15,n)*smoothstep(u*1.15-.24,u*1.15,n)*b*2.; sortie=vec4(1.-(1.-s.rgb)*(1.-clamp(vec3(1.,.5,.15)*f*1.6,0.,1.)),1);'],
  ['lumiere', 'Fuite de lumière', 'Style', 'float n=bruit(vec2(p.x*1.5-u*3.,p.y*1.3+u)); vec4 s=AB(p,demi); sortie=vec4(1.-(1.-s.rgb)*(1.-clamp(vec3(1.,.55,.2)*(n*1.6+.2)*b*b*1.8,0.,1.)),1);'],
  ['dechire', 'Papier déchiré', 'Style', 'float n=(bruit(vec2(p.y*9.,1.))-.5)*.09+(bruit(vec2(p.y*46.,7.))-.5)*.025, x=p.x+n-e*1.25+.1; if(x<0.) sortie=B(p); else { float q=smoothstep(.028+.014*bruit(vec2(p.y*70.,3.)),.02,x); sortie=mix(A(p),vec4(.96,.95,.92,1),q); sortie.rgb*=1.-.35*exp(-x*30.)*(1.-q); }'],
  ['vagues', 'Vagues', 'Style', `${R} float w=sin(r*36.-u*22.)*.035*b; vec2 q=p+c/max(r,1e-3)*w; sortie=AB(REPLI(q),smoothstep(.25,.75,u));`], ['parasites', 'Parasites télé', 'Style', 'float n=alea(floor(p*vec2(uAsp,1.)*260.)+floor(u*24.)*7.); float dy=b*b*.12*sin(u*60.); vec4 s=AB(REPLI(p+vec2((alea(vec2(floor(p.y*120.),floor(u*24.)))-.5)*.12*b,dy)),demi); sortie=mix(s,vec4(vec3(n),1),smoothstep(.55,1.,b)*.85);'],
  ['kaleido', 'Kaléidoscope', 'Style', 'vec2 q=c*vec2(uAsp,1); float n=1.0472, a=atan(q.y,q.x)+u*2.; a=abs(mod(a,n)-n*.5); q=vec2(cos(a),sin(a))*length(q); sortie=AB(mix(p,REPLI(.5+q/vec2(uAsp,1)),smoothstep(0.,.35,b)),demi);'],
  ['secousse', 'Secousse', 'Style', 'float t=floor(u*18.); vec2 d=(vec2(alea(vec2(t,1.)),alea(vec2(t,5.)))-.5)*.16*b; vec4 s=vec4(0); for(int i=0;i<6;i++) s+=AB(REPLI(.5+c*(1.-.15*b)+d*(1.+float(i)*.12)),step(.5,u)); sortie=s/6.;'],
];
export const TRANSITIONS = Tr.map(([id, nom, famille]) => [id, nom, famille]);
const codesTr = new Map(Tr.map(([id, , , code]) => [id, code])), progsTr = new Map();
export function shaderTransition(nom) {
  if (!codesTr.has(nom)) nom = 'fondu';
  if (!progsTr.has(nom)) progsTr.set(nom, `${TETE}${MIR}
uniform sampler2D uA,uB; uniform float uU,uAsp;
vec4 A(vec2 p){ return texture(uA,p); } vec4 B(vec2 p){ return texture(uB,p); }
vec4 AB(vec2 p,float k){ return mix(A(p),B(p),k); }
void main(){ float u=uU, e=u*u*(3.-2.*u); vec2 p=uv, c=p-.5; float demi=smoothstep(.4,.6,u), b=1.-abs(2.*u-1.);
  ${codesTr.get(nom)}
  sortie.a=1.; }`);
  return progsTr.get(nom);
}

/** Dernière étape : netteté adaptative et retournement vertical pour l'écran. */
export const FINAL = `${TETE}
uniform sampler2D uTex; uniform float uNet;
void main(){ vec2 p=vec2(uv.x,1.-uv.y); vec3 c=texture(uTex,p).rgb;
  if(uNet>0.){ vec2 d=1./vec2(textureSize(uTex,0)); vec3 h=texture(uTex,p-vec2(0,d.y)).rgb,b=texture(uTex,p+vec2(0,d.y)).rgb,g=texture(uTex,p-vec2(d.x,0)).rgb,r=texture(uTex,p+vec2(d.x,0)).rgb;
    vec3 mi=min(c,min(min(h,b),min(g,r))), ma=max(c,max(max(h,b),max(g,r))); vec3 w=-sqrt(clamp(min(mi,1.-ma)/max(ma,1e-3),0.,1.))*mix(.125,.2,uNet);
    c=clamp((c+(h+b+g+r)*w)/(1.+4.*w),0.,1.); }
  sortie=vec4(c,1); }`;

// ---------- Finition TikTok : contraste, couleurs, netteté large, lueur et bords assombris ----------
/** Écart de lumière entre deux images, moyenné sur 64 points par case. */
export const ECART = `${TETE}
uniform sampler2D uA,uB; void main(){ float s=0.; for(int j=0;j<8;j++) for(int i=0;i<8;i++){ vec2 p=uv+(vec2(i,j)-3.5)/128.; s+=abs(dot(textureLod(uA,p,0.).rgb-textureLod(uB,p,0.).rgb,vec3(.2126,.7152,.0722))); } sortie=vec4(vec3(min(1.,s/32.)),1); }`;
/** Garde seulement les zones claires, pour la lueur. */
export const CLAIRS = `${TETE}
uniform sampler2D uTex; void main(){ vec3 c=clamp((texture(uTex,uv).rgb*1.1-.03-.68)/.32,0.,1.); sortie=vec4(c,1); }`;
export const FINITION = `${TETE}
uniform sampler2D uTex,uFlou,uLueur; uniform float uForce,uGraine; uniform vec2 uTaille;
const float X[7]=float[7](0.,0.1,0.25,0.5,0.78,0.92,1.), Y[7]=float[7](0.,0.06,0.2,0.5,0.82,0.94,0.98), M[7]=float[7](0.,3.5675,1.4415,-0.35344,-1.1735,-4.4967,0.);
float courbe(float v){ v=clamp(v,0.,1.); int i=0; for(int k=1;k<6;k++) if(v>=X[k]) i=k; float h=X[i+1]-X[i], a=(X[i+1]-v)/h, b=(v-X[i])/h; return clamp(a*Y[i]+b*Y[i+1]+((a*a*a-a)*M[i]+(b*b*b-b)*M[i+1])*h*h/6.,0.,1.); }
vec3 couleurs(vec3 c){ float y=dot(c,vec3(.2126,.7152,.0722)); c=clamp(vec3((y-.5)*1.12+.5)+(c-y)*1.22,0.,1.); c=vec3(courbe(c.r),courbe(c.g),courbe(c.b)); float l=(max(c.r,max(c.g,c.b))+min(c.r,min(c.g,c.b)))*.5;
  float o=clamp((.333-l)*4.+.5,0.,1.)*.7, m=clamp((l-.333)*4.+.5,0.,1.)*clamp((.667-l)*4.+.5,0.,1.)*.7, h=clamp((l-.667)*4.+.5,0.,1.)*.7; return clamp(c+vec3(-.03,0.,.04)*o+vec3(0.,.01,0.)*m+vec3(.03,0.,-.02)*h,0.,1.); }
float grainFin(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+uGraine); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec4 s=texture(uTex,uv); vec3 c=couleurs(s.rgb), f=couleurs(texture(uFlou,uv).rgb); c=clamp(c+(c-f)*.55,0.,1.);
  c=mix(c,1.-(1.-c)*(1.-texture(uLueur,uv).rgb),.28); vec2 p=(uv-.5)*uTaille; float v=cos(.5712*length(p)/(length(uTaille)*.5)); c*=v*v*v*v; c+=(grainFin(gl_FragCoord.xy)-.5)*.022;
  sortie=vec4(mix(s.rgb,clamp(c,0.,1.),uForce),1); }`;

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
uniform sampler2D uA,uB,uFlux; uniform float uT; uniform bool uNet;
// uNet : images déjà stylées. On ne mélange pas deux textures fines (l'herbe deviendrait floue), on déplace la plus proche.
void main(){ vec3 f=texture(uFlux,uv).xyz; float k=uNet?step(.51,uT):uT; vec2 pa=uv-uT*f.xy, pb=uv+(1.-uT)*f.xy;
  vec4 a=textureLod(uA,pa,0.), b=textureLod(uB,pb,0.); float ha=float(all(equal(pa,clamp(pa,0.,1.)))), hb=float(all(equal(pb,clamp(pb,0.,1.))));
  float w=k; if(ha<hb) w=1.; else if(hb<ha) w=0.;
  vec4 m=mix(a,b,w), s=mix(textureLod(uA,uv,0.),textureLod(uB,uv,0.),k);
  sortie=mix(m,s,smoothstep(.07,.2,f.z)); }`;

// ---------- Flou de mouvement ----------
/** Pose le flou calculé en petit là où ça bouge, et garde l'image fine ailleurs. */
export const FLOU_POSE = `${TETE}
uniform sampler2D uTex,uFlou,uMax; uniform float uK,uAsp;
void main(){ float l=length(textureLod(uMax,uv,0.).xy*uK*vec2(uAsp,1.)); sortie=mix(textureLod(uTex,uv,0.),textureLod(uFlou,uv,0.),smoothstep(.0008,.0026,l)); }`;
// Le flux donne, pour chaque point, son déplacement jusqu'à l'image voisine. On garde le plus grand déplacement
// des environs pour que le flou déborde autour de ce qui bouge, puis on moyenne l'image le long de ce déplacement.
export const VITESSE_MAX = `${TETE}
uniform sampler2D uFlux; uniform vec2 uPas; uniform float uAsp; uniform bool uVoisins;
void main(){ vec2 m=vec2(0); float g=-1.; int n=uVoisins?1:3; for(int j=-3;j<=3;j++) for(int i=-3;i<=3;i++){ if(abs(i)>n||abs(j)>n) continue; vec3 q=texture(uFlux,uv+vec2(i,j)*uPas).xyz; vec2 v=uVoisins?q.xy:q.xy*(1.-smoothstep(.09,.2,q.z)); float l=length(v*vec2(uAsp,1.)); if(l>g){ g=l; m=v; } } sortie=vec4(m,0,1); }`;
export const FLOU_MOUVEMENT = `${TETE}
uniform sampler2D uTex,uFlux,uMax; uniform float uK,uAsp,uBorne;
vec2 vit(sampler2D s,vec2 p){ vec3 q=texture(s,p).xyz; vec2 v=q.xy*uK*(1.-smoothstep(.09,.2,q.z)); float l=length(v*vec2(uAsp,1.)); return l>uBorne?v*uBorne/l:v; }
void main(){ vec2 vm=vit(uMax,uv), v0=vit(uFlux,uv), a=vec2(uAsp,1.); float lm=length(vm*a), l0=length(v0*a);
  vec4 c=textureLod(uTex,uv,0.); if(lm<.0012){ sortie=c; return; }
  float j=alea(gl_FragCoord.xy*.017)-.5; vec4 s=c*.75; float n=.75; const int N=30;
  for(int i=0;i<N;i++){ float t=(float(i)+.5+j*.9)/float(N)-.5; vec2 v=(i&1)==0||l0<.0012?vm:v0; vec2 p=clamp(uv+v*t,vec2(.001),vec2(.999)); float d=length(v*t*a), ls=length(vit(uFlux,p)*a)*.5;
    float w=clamp(1.+(ls-d)/max(.004,ls*.15),0.,1.)+clamp(1.+(l0*.5-d)/max(.004,l0*.08),0.,1.)*.6; s+=textureLod(uTex,p,0.)*w; n+=w; }
  sortie=s/n; }`;
/** Traînée : l'image précédente s'efface peu à peu. */
export const TRAINEE = `${TETE}
uniform sampler2D uTex,uAvant; uniform float uReste;
void main(){ vec4 c=texture(uTex,uv), a=texture(uAvant,uv); vec4 m=mix(c,a,uReste); sortie=max(m,vec4(0)); }`;
