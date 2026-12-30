// Moteur de rendu WebGL2, partagé par l'aperçu et l'export.
import * as S from './shaders.js';
import { apparence, principaleA, dureeClip, finClip, REGLAGES_NEUTRES } from './projet.js';
import { dessinerTexte, cleTexte } from './texte.js';

const FUSIONS = { normal: 0, produit: 1, ecran: 2, ajout: 3, incrustation: 4, sombre: 5, clair: 6, difference: 7, douce: 8 };
const FORMES = { cercle: 1, rectangle: 2, lineaire: 3, bande: 4, coeur: 5, etoile: 6 };
const numeroEffet = Object.fromEntries(S.EFFETS.map(([id, , n]) => [id, n]));
const numeroTransition = Object.fromEntries(S.TRANSITIONS.map(([id, , n]) => [id, n]));
const rvb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export class Moteur {
  constructor(toile) {
    this.toile = toile;
    const gl = this.gl = toile.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Ce navigateur ne propose pas WebGL 2, nécessaire au montage. Mets-le à jour ou essaie Chrome.');
    this.flottant = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    gl.bindVertexArray(gl.createVertexArray());
    this.progs = new Map(); this.cibles = new Map(); this.textes = new Map();
    this.vide = this.creerTexture(1, 1, new Uint8Array(4)); // créée d'avance : la créer pendant une passe écraserait l'unité 0
  }
  detruire() { this.gl.getExtension('WEBGL_lose_context')?.loseContext(); this.toile.width = this.toile.height = 1; }

  taille(l, h) {
    if (this.toile.width !== l || this.toile.height !== h) { this.toile.width = l; this.toile.height = h; }
    this.l = l; this.h = h;
  }

  // ---------- Outils GL ----------
  prog(source) {
    let p = this.progs.get(source);
    if (p) return p;
    const gl = this.gl, id = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, S.SOMMETS], [gl.FRAGMENT_SHADER, source]]) {
      const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`Shader : ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(id, s);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`Shader : ${gl.getProgramInfoLog(id)}`);
    p = { id, u: {} };
    const n = gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS) ?? 0;
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(id, i), nom = a.name.replace('[0]', ''); p.u[nom] = { ou: gl.getUniformLocation(id, a.name), type: a.type, tableau: a.size > 1 }; }
    this.progs.set(source, p);
    return p;
  }
  /** Exécute un shader plein cadre vers une cible (null = écran). */
  passe(source, cible, valeurs) {
    const gl = this.gl, p = this.prog(source);
    gl.useProgram(p.id);
    let unite = 0;
    for (const [nom, v] of Object.entries(valeurs)) {
      const u = p.u[nom]; if (!u) continue;
      switch (u.type) {
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, v?.tex ?? v ?? this.vide); gl.uniform1i(u.ou, unite++); break;
        case gl.FLOAT: u.tableau ? gl.uniform1fv(u.ou, v) : gl.uniform1f(u.ou, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.ou, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.ou, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.ou, v); break;
        default: u.tableau ? gl.uniform1iv(u.ou, v) : gl.uniform1i(u.ou, v);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, cible?.fbo ?? null);
    gl.viewport(0, 0, cible?.l ?? this.l, cible?.h ?? this.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  creerTexture(l, h, donnees = null, format = 'RGBA8', mip = false) {
    const gl = this.gl, t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
    if (format === 'RGBA16F') gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, l, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, l, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, donnees);
    this.parametres(mip);
    return t;
  }
  parametres(mip) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  /** Texture de travail réutilisée d'une image à l'autre. */
  cible(nom, l, h, format = 'RGBA8', mip = false) {
    const gl = this.gl; let c = this.cibles.get(nom);
    if (c && c.l === l && c.h === h) return c;
    if (c) { gl.deleteTexture(c.tex); gl.deleteFramebuffer(c.fbo); }
    c = { l, h, tex: this.creerTexture(l, h, null, format, mip), fbo: gl.createFramebuffer() };
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c.tex, 0);
    this.cibles.set(nom, c);
    return c;
  }
  libererCible(nom) { const c = this.cibles.get(nom); if (c) { this.gl.deleteTexture(c.tex); this.gl.deleteFramebuffer(c.fbo); this.cibles.delete(nom); } }
  vider(cible, [r, v, b, a] = [0, 0, 0, 0]) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, cible.fbo); gl.clearColor(r, v, b, a); gl.clear(gl.COLOR_BUFFER_BIT); }
  mip(tex) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); }

  /** Envoie une image, une vidéo ou une VideoFrame dans une texture (créée si besoin). */
  envoyer(tex, source, mip = false) {
    const gl = this.gl;
    tex ??= gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.parametres(mip);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }

  // ---------- Mouvement fluide ----------
  /** Crée l'image située à la fraction t entre A et B ({tex, l, h} avec mipmaps). */
  interpoler(nom, A, B, t, cleCouple) {
    if (!this.flottant) return this.melanger(nom, A, B, t);
    const k = 512 / Math.max(A.l, A.h), l = Math.max(16, Math.round(A.l * k)), h = Math.max(16, Math.round(A.h * k));
    const a = this.cible('flux-a', l, h, 'RGBA8', true), b = this.cible('flux-b', l, h, 'RGBA8', true);
    if (this.couple !== cleCouple) {
      const plein = { uRot: 0, uRect: [0, 0, 1, 1] };
      this.passe(S.COPIE, a, { uTex: A.tex, ...plein }); this.mip(a.tex);
      this.passe(S.COPIE, b, { uTex: B.tex, ...plein }); this.mip(b.tex);
    }
    let avant = null;
    for (let n = 5; n >= 1; n--) {
      const d = 2 ** n, ln = Math.max(2, Math.round(l / d)), hn = Math.max(2, Math.round(h / d));
      const brut = this.cible(`flux-b${n}`, ln, hn, 'RGBA16F'), net = this.cible(`flux-n${n}`, ln, hn, 'RGBA16F');
      this.passe(S.FLUX, brut, { uA: a, uB: b, uAvant: avant, uT: t, uNiveau: n, uPas: [d / l, d / h], uPremier: !avant, uRayon: avant ? 1 : 2 });
      this.passe(S.FLUX_LISSE, net, { uAvant: brut });
      avant = net;
    }
    // Affinage au demi-pixel
    const brut = this.cible('flux-b0', l >> 1, h >> 1, 'RGBA16F'), net = this.cible('flux-n0', l >> 1, h >> 1, 'RGBA16F');
    this.passe(S.FLUX, brut, { uA: a, uB: b, uAvant: avant, uT: t, uNiveau: 0, uPas: [1 / l, 1 / h], uPremier: false, uRayon: 1 });
    this.passe(S.FLUX_LISSE, net, { uAvant: brut });
    if (this.couple !== cleCouple) { this.couple = cleCouple; this.coupure = this.coutMoyen(net) > 0.13; }
    if (this.coupure) return t < 0.5 ? A : B; // changement de plan : surtout ne rien mélanger
    const r = this.cible(nom, A.l, A.h);
    this.passe(S.FLUX_RENDU, r, { uA: A, uB: B, uFlux: net, uT: t });
    return r;
  }
  melanger(nom, A, B, t) {
    const gl = this.gl, r = this.cible(nom, A.l, A.h), v = { uRot: 0, uRect: [0, 0, 1, 1] };
    this.passe(S.COPIE, r, { uTex: A, ...v });
    gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, t); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    this.passe(S.COPIE, r, { uTex: B, ...v }); gl.disable(gl.BLEND);
    return r;
  }
  coutMoyen(flux) {
    const gl = this.gl, c = this.cible('mesure', 16, 16), px = new Uint8Array(1024);
    this.passe(MESURE, c, { uTex: flux });
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo); gl.readPixels(0, 0, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let s = 0; for (let i = 0; i < 1024; i += 4) s += px[i];
    return s / 256 / 255 / 2;
  }

  // ---------- Composition ----------
  /** Effets et couleurs d'un clip ; renvoie l'image d'origine si rien n'est à faire. */
  traiter(nom, img, clip, t) {
    const r = { ...REGLAGES_NEUTRES, ...clip.reglages }, f = clip.filtre, F = f && S.FILTRES[f.nom], k = f?.force ?? 0;
    const effets = (clip.effets ?? []).slice(0, 4);
    const actif = effets.length || F || clip.fondVert || (clip.detourage && img.masque) || Object.keys(REGLAGES_NEUTRES).some((n) => r[n]);
    if (!actif) return img;
    const q = Math.min(1, Math.max(this.l, this.h) * 1.5 / Math.max(img.l, img.h)), l = Math.max(2, Math.round(img.l * q)), h = Math.max(2, Math.round(img.h * q));
    let source = img;
    if (r.flou > 0) source = this.flouter(`${nom}-flou`, img, r.flou * 0.02);
    const c = this.cible(nom, l, h), type = [0, 0, 0, 0], force = [0, 0, 0, 0];
    effets.forEach((e, i) => { type[i] = numeroEffet[e.nom] ?? 0; force[i] = e.force; });
    const o = (v) => (F?.[v] ?? 0) * k, teinte = (v) => (F?.[v] ?? [0, 0, 0]).map((x) => x * k);
    this.passe(S.EFFET, c, {
      uTex: source, uMasque: img.masque, uTaille: [l, h], uTemps: t, uType: type, uForce: force, uOpaque: clip.genre === 'effet',
      uExpo: r.exposition + o('lum') * 1.5, uContraste: r.contraste * 0.8 + o('contraste'), uSat: Math.max(-1, r.saturation + o('sat')),
      uTemp: r.temperature + o('temp'), uTeinte: r.teinte, uLumieres: r.lumieres, uOmbres: r.ombres, uNettete: r.nettete + o('nettete'),
      uDelave: r.delave * 0.4 + o('delave'), uVignette: r.vignette + o('vignette'), uGrain: r.grain + o('grain'), uPeau: r.peau,
      uTO: teinte('o'), uTL: teinte('l'), uAMasque: !!(clip.detourage && img.masque),
      uCle: !!clip.fondVert, uCouleurCle: rvb(clip.fondVert?.couleur ?? '#00ff00'), uTolCle: [clip.fondVert?.tolerance ?? 0.4, clip.fondVert?.douceur ?? 0.3],
    });
    return c;
  }
  flouter(nom, img, rayon) {
    const k = Math.min(1, 480 / Math.max(img.l, img.h)), l = Math.max(2, Math.round(img.l * k)), h = Math.max(2, Math.round(img.h * k));
    const a = this.cible(`${nom}1`, l, h), b = this.cible(`${nom}2`, l, h), asp = l / h;
    this.passe(S.COPIE, a, { uTex: img, uRot: 0, uRect: [0, 0, 1, 1] });
    for (let i = 0; i < 2; i++) {
      this.passe(S.FLOU, b, { uTex: a, uPas: [(rayon / asp) / 4 / (i + 1), 0] });
      this.passe(S.FLOU, a, { uTex: b, uPas: [0, rayon / 4 / (i + 1)] });
    }
    return a;
  }

  /** Rectangle occupé par un clip dans la scène, en pixels (sert aussi à la sélection dans l'aperçu). */
  boite(clip, t, l, h) {
    const e = apparence(clip, t), W = this.l, H = this.h, r = clip.recadrage;
    const cl = l * (1 - r.g - r.d), ch = h * (1 - r.h - r.b);
    let k;
    if (clip.genre === 'texte' || clip.genre === 'autocollant') k = 1;
    else k = this.plein?.has(clip.id) ? Math.max(W / cl, H / ch) : Math.min(W / cl, H / ch);
    return { cx: W * (0.5 + e.x), cy: H * (0.5 + e.y), l: cl * k * e.echelle, h: ch * k * e.echelle, rot: e.rot * Math.PI / 180, opacite: e.opacite, lettres: e.lettres };
  }

  poser(cible, clip, img, t, nom) {
    const gl = this.gl, texte = clip.genre === 'texte' || clip.genre === 'autocollant';
    const b = this.boite(clip, t, img.l, img.h);
    if (b.opacite <= 0 || b.l < 0.5 || b.h < 0.5) return;
    const im = this.traiter(`fx-${nom}`, img, clip, t), r = clip.recadrage, m = clip.masque, fusion = FUSIONS[clip.melange] ?? 0;
    let fond = null;
    if (fusion) {
      fond = this.cible('copie', cible.l, cible.h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, cible.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fond.fbo);
      gl.blitFramebuffer(0, 0, cible.l, cible.h, 0, 0, cible.l, cible.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    } else { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
    this.passe(S.CALQUE, cible, {
      uTex: im, uFond: fond, uTexTaille: [im.l, im.h], uScene: [this.l, this.h], uCentre: [b.cx, b.cy], uTailleQ: [b.l, b.h], uRot: b.rot, uOpacite: Math.min(1, b.opacite),
      uMiroir: [clip.miroirH ? 1 : 0, clip.miroirV ? 1 : 0], uCadre: [r.g, r.h, 1 - r.g - r.d, 1 - r.h - r.b], uFusion: fusion,
      uForme: m ? FORMES[m.forme] : 0, uMasqueP: m ? [m.x, m.y, m.l, m.h] : [0, 0, 1, 1], uMasqueQ: m ? [m.rot * Math.PI / 180, m.douceur, m.inverse ? 1 : 0] : [0, 0, 0],
      uFin: !texte && b.l > im.l * 1.05,
    });
    gl.disable(gl.BLEND);
  }

  imageTexte(clip, t, lettres) {
    const petit = Math.min(this.l, this.h), actif = clip.mots ? clip.mots.findLastIndex((m) => t >= m.t0) : -1;
    const cle = cleTexte(clip, petit, this.l, lettres, actif);
    let x = this.textes.get(clip.id);
    if (x?.cle !== cle) {
      const toile = dessinerTexte(clip, petit, this.l, this.h, lettres, actif, x?.toile);
      x = { cle, toile, l: toile.width, h: toile.height, tex: this.envoyer(x?.tex, toile) };
      this.textes.set(clip.id, x);
    }
    x.vu = this.numero;
    return x;
  }

  /** Dessine le projet à l'instant t. `images(clip, temps)` fournit {tex, l, h, masque} ou null. */
  rendre(p, t, images, { nettete = 0 } = {}) {
    this.numero = (this.numero ?? 0) + 1; this.plein = p.fond.type === 'remplir' ? new Set(p.principale.map((c) => c.id)) : null;
    const W = this.l, H = this.h, scene = this.cible('scene', W, H), fond = [...rvb(p.fond.couleur), 1];
    const principal = (cible, clip, nom) => {
      this.vider(cible, fond);
      const local = t - clip.debut, img = images(clip, local);
      if (!img) return;
      if (p.fond.type === 'flou' && clip.genre !== 'texte') {
        const f = this.flouter(`fond-${nom}`, img, 0.09), k = Math.max(W / f.l, H / f.h) * 1.1, l = W / (f.l * k), h = H / (f.h * k);
        this.passe(S.COPIE, cible, { uTex: f, uRot: 0, uRect: [(1 - l) / 2, (1 - h) / 2, l, h] });
      }
      this.poser(cible, clip, img, local, nom);
    };
    const m = principaleA(p, t);
    if (!m) this.vider(scene, fond);
    else if (!m.b) principal(scene, m.a, 'a');
    else {
      const A = this.cible('tr-a', W, H), B = this.cible('tr-b', W, H);
      principal(A, m.a, 'a'); principal(B, m.b, 'b');
      this.passe(S.TRANSITION, scene, { uA: A, uB: B, uU: m.avance, uAsp: W / H, uNom: numeroTransition[m.nom] ?? 0 });
    }
    const visibles = p.calques.filter((c) => t >= c.debut && t < finClip(c));
    const ordre = (c) => (c.genre === 'effet' ? 1 : c.genre === 'texte' ? 2 : 0);
    for (const c of visibles.sort((a, b) => ordre(a) - ordre(b))) {
      const local = t - c.debut;
      if (c.genre === 'effet') {
        const r = this.traiter('fx-scene', { tex: scene.tex, l: W, h: H }, c, local);
        if (r.tex !== scene.tex) this.passe(S.COPIE, scene, { uTex: r, uRot: 0, uRect: [0, 0, 1, 1] });
      } else if (c.genre === 'texte' || c.genre === 'autocollant') this.poser(scene, c, this.imageTexte(c, local, apparence(c, local).lettres), local, 'texte');
      else { const img = images(c, local); if (img) this.poser(scene, c, img, local, 'calque'); }
    }
    this.passe(S.FINAL, null, { uTex: scene, uNet: nettete });
    for (const [id, x] of this.textes) if (x.vu < this.numero - 60) { this.gl.deleteTexture(x.tex); this.textes.delete(id); }
  }
}

const MESURE = S.COPIE.replace('sortie = texture(uTex,p);', 'sortie = vec4(vec3(min(1.,texture(uTex,p).z*2.)),1.);');
export { dureeClip };
