// Moteur de rendu WebGL2, partagé par l'aperçu et l'export.
import * as S from './shaders.js';
import { apparence, principaleA, masqueA, placesCamera, morceauCamera, dureeClip, finClip, vitesseA, tempsSource, REGLAGES_NEUTRES } from './projet.js';
import { dessinerTexte, cleTexte, etatTexte } from './texte.js';
import { prete } from './polices.js';
import { valeursRoues, rouesUtiles, courbesUtiles, tableCourbes } from './etalonnage.js';
import { correction } from './stabilisation.js';
import { medias } from './medias.js';
import { rendreIA, veutRelief, reconstruire } from './rendu.js';
import { reliefA } from './relief.js';
import { styleVif } from './apercu-vif.js';
import { nettoyer } from './propre.js';
import { lumiereDe } from './ambiance.js';
import { estimer, tailleEstimee } from './relief-vite.js';

export const FUSIONS = { normal: 0, produit: 1, ecran: 2, ajout: 3, incrustation: 4, sombre: 5, clair: 6, difference: 7, douce: 8, eclat: 9, brulage: 10, dure: 11, exclusion: 12, retrait: 13, teinte: 14 };
const FORMES = { cercle: 1, rectangle: 2, lineaire: 3, bande: 4, coeur: 5, etoile: 6, triangle: 7, losange: 8, hexagone: 9 };
const NEUTRES = Object.keys(REGLAGES_NEUTRES), connus = new Set(S.EFFETS.map((e) => e[0])), variantes = new Map();
/** Programme de couleurs qui contient juste ce que demande ce clip. */
function variante(o) { const cle = JSON.stringify(o); if (!variantes.has(cle)) variantes.set(cle, S.shaderEffet(o)); return variantes.get(cle); }
const rvb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

/** Vrai si ce clip change d'une image à l'autre même quand sa vidéo ne bouge pas : effet animé, grain, flou de mouvement. */
const remue = (c) => !!(c.flouMouv?.force || c.flouMouv?.trainee || c.reglages?.grain || (c.filtre && S.FILTRES[c.filtre.nom]?.grain) || c.effets?.some((e) => S.EFFETS_VIVANTS.has(e.nom)));
/** Empreinte de l'image du montage à l'instant t : tant qu'elle reste la même, la redessiner donnerait exactement les mêmes points. null : quelque chose bouge sans arrêt. images : l'image de chaque clip, comme pour rendre(). */
export function empreinte(p, t, images) {
  const m = principaleA(p, t); if (m?.b) return null; const l = [...(m ? [m.a] : []), ...p.calques.filter((c) => t >= c.debut && t < finClip(c))]; if (l.some((c) => remue(c) || (c.detourage && medias.get(c.media)?.genre === 'image'))) return null;
  let film = false; const e = l.map((c) => {
    const u = t - c.debut, x = [c.id, apparence(c, u), correction(c, u), c.masque && masqueA(c.masque, u)]; if (c.genre === 'effet') return x; if (c.genre === 'texte' || c.genre === 'autocollant') return [...x, etatTexte(c, u), prete(c.police)];
    const i = images(c, u); film ||= c.genre === 'video'; return i ? [...x, i.version, !!i.pret, i.masque ? i.cleMasque : 0] : x;
  }); return JSON.stringify([e, p.finition > 0 && !film && Math.floor(t * 30)]); // le grain du Style TikTok change à chaque image de la vidéo ; sans vidéo, 30 fois par seconde
}

export class Moteur {
  constructor(toile) {
    this.toile = toile;
    const gl = this.gl = toile.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Ce navigateur ne propose pas WebGL 2, nécessaire au montage. Mets-le à jour ou essaie Chrome.');
    this.flottant = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    gl.bindVertexArray(gl.createVertexArray());
    this.progs = new Map(); this.cibles = new Map(); this.textes = new Map(); this.couples = new Map(); this.traces = new Map(); this.luts = new Map(); this.courbes = new Map(); this.lots = new Map(); this.rendus = new Map(); this.coteFlux = 512; this.mele = false; this.direct = false; // direct : le style tient en une étape, pour une lecture fluide
    this.zone = null;
    this.finesse = 1; // moins de 1 pendant la lecture et les gestes : le style des clips est calculé plus petit que l'écran, puis en entier à l'arrêt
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
  passe(source, cible, valeurs, vue = null) {
    const gl = this.gl, p = this.prog(source);
    gl.useProgram(p.id);
    let unite = 0;
    for (const [nom, v] of Object.entries(valeurs)) {
      const u = p.u[nom]; if (!u?.ou) continue;
      switch (u.type) {
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_2D, v?.tex ?? v ?? this.vide); gl.uniform1i(u.ou, unite++); break;
        case gl.SAMPLER_3D: gl.activeTexture(gl.TEXTURE0 + unite); gl.bindTexture(gl.TEXTURE_3D, v); gl.uniform1i(u.ou, unite++); break;
        case gl.FLOAT: u.tableau ? gl.uniform1fv(u.ou, v) : gl.uniform1f(u.ou, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.ou, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.ou, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.ou, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.ou, false, v); break;
        default: u.tableau ? gl.uniform1iv(u.ou, v) : gl.uniform1i(u.ou, v);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, cible?.fbo ?? null);
    if (vue) gl.viewport(...vue); else gl.viewport(0, 0, cible?.l ?? this.l, cible?.h ?? this.h);
    const z = !vue && cible && this.zone, coupe = z && cible.l === z.l && cible.h === z.h;
    if (coupe) { gl.enable(gl.SCISSOR_TEST); gl.scissor(...z.r); } else if (cible && !vue && !this.mele) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); // tout est redessiné : inutile de relire l'ancienne image
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (coupe) gl.disable(gl.SCISSOR_TEST);
  }
  /** Ajoute aux couleurs déjà là au lieu de les remplacer. */
  meler(oui, ...regle) { const gl = this.gl; this.mele = oui; if (oui) { gl.enable(gl.BLEND); gl.blendFunc(...regle); } else gl.disable(gl.BLEND); }
  /** Vrai quand la puce a fini l'image d'avant. En commander une autre plus tôt ne ferait que prendre du retard sur la vidéo. */
  pret() {
    const gl = this.gl, f = this.jalon; if (!f) return true; if (!gl.isContextLost() && gl.getSyncParameter(f, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - this.jalonA < 500) return false;
    gl.deleteSync(f); this.jalon = null; return true;
  }
  poserJalon() { const gl = this.gl; if (this.jalon) gl.deleteSync(this.jalon); this.jalon = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); this.jalonA = performance.now(); gl.flush(); }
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
    c = { l, h, mip, tex: this.creerTexture(l, h, null, format, mip), fbo: gl.createFramebuffer() };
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

  // ---------- Mouvement fluide et flou de mouvement ----------
  /** Déplacement de chaque point entre A et B, vu depuis l'instant t (de 0 à 1) entre les deux. */
  flux(prefixe, A, B, t, cle, cote) {
    const k = cote / Math.max(A.l, A.h), l = Math.max(16, Math.round(A.l * k)), h = Math.max(16, Math.round(A.h * k));
    const a = this.cible(`${prefixe}-a`, l, h, 'RGBA8', true), b = this.cible(`${prefixe}-b`, l, h, 'RGBA8', true);
    if (this.couples.get(prefixe) !== cle) {
      const plein = { uRot: 0, uRect: [0, 0, 1, 1] }; this.couples.set(prefixe, cle);
      this.passe(S.COPIE, a, { uTex: A.tex, ...plein }); this.mip(a.tex);
      this.passe(S.COPIE, b, { uTex: B.tex, ...plein }); this.mip(b.tex);
    }
    let avant = null;
    for (let n = 5; n >= 0; n--) { // du plus grossier au demi-pixel
      const d = 2 ** n, z = Math.max(2, d), ln = Math.max(2, Math.round(l / z)), hn = Math.max(2, Math.round(h / z));
      const brut = this.cible(`${prefixe}-b${n}`, ln, hn, 'RGBA16F'), net = this.cible(`${prefixe}-n${n}`, ln, hn, 'RGBA16F');
      this.passe(S.FLUX, brut, { uA: a, uB: b, uAvant: avant, uT: t, uNiveau: n, uPas: [d / l, d / h], uPremier: !avant, uRayon: avant ? 1 : 2 });
      this.passe(S.FLUX_LISSE, net, { uAvant: brut });
      avant = net;
    }
    return avant;
  }
  /** Crée l'image située à la fraction t entre A et B ({tex, l, h} avec mipmaps). */
  interpoler(nom, A, B, t, cleCouple, prudent = false, style = (x) => x) {
    if (!this.flottant) return this.melanger(nom, style(A), style(B), t);
    const net = this.flux('flux', A, B, t, cleCouple, 512);
    if (this.couple !== cleCouple) { this.couple = cleCouple; this.coupure = this.coutMoyen(net) > 0.13; this.vif = prudent && this.ecart('flux-a', 'flux-b') > 15 / 255; }
    if (this.vif) return style(A); // mouvement trop rapide : la vraie image d'avant vaut mieux qu'une image inventée
    if (this.coupure) return style(t < 0.5 ? A : B); // changement de plan : surtout ne rien mélanger
    const a = style(A), b = style(B), fin = a !== A && Math.max(a.l, a.h) < 2100, r = this.cible(nom, a.l, a.h, 'RGBA8', fin);
    this.passe(S.FLUX_RENDU, r, { uA: a, uB: b, uFlux: net, uT: t, uNet: a !== A }); if (fin) this.mip(r.tex); r.flux = net;
    return r;
  }
  /** Flou de mouvement : étale l'image le long du déplacement mesuré avec l'image voisine (img.voisin). */
  flouMouvement(nom, img, clip, t, version = 0) {
    const f = clip.flouMouv, v = img.voisin, q = img.origine ?? img; if (!f?.force || f.image === false || !v?.tex || !this.flottant || Math.abs(v.dt) < 1e-4 || Math.abs(v.dt) > 0.25) return img;
    const K = (f.force * (img.stylee ? 0.045 : 0.1) * Math.abs(vitesseA(clip, t))) / v.dt, cle = `${clip.id}|${v.cle}|${K.toFixed(4)}`, r = this.cible(`${nom}-mouv`, img.l, img.h, 'RGBA8', true), grand = Math.max(img.l, img.h) > 2100; // en 4K, le flou est calculé en plus petit : ce qui bouge n'a plus de détail fin
    if (r.cle !== cle || r.source !== img.tex || r.version !== version || r.zone !== `${this.zone?.r}`) {
      const F = v.flux ?? this.flux('mouv', q, v, 0, `${clip.id}|${v.cle}`, this.coteFlux), asp = img.l / img.h, l = Math.max(4, Math.round(F.l / 6)), h = Math.max(4, Math.round(F.h / 6));
      const m1 = this.cible('mouv-m1', l, h, 'RGBA16F'), m2 = this.cible('mouv-m2', l, h, 'RGBA16F');
      this.passe(S.VITESSE_MAX, m1, { uFlux: F, uPas: [1 / F.l, 1 / F.h], uAsp: asp, uVoisins: false });
      this.passe(S.VITESSE_MAX, m2, { uFlux: m1, uPas: [1 / l, 1 / h], uAsp: asp, uVoisins: true });
      const u = { uTex: img, uFlux: F, uMax: m2, uK: K, uAsp: asp, uBorne: 0.16 };
      if (grand) { const k = 1920 / Math.max(img.l, img.h), p = this.cible(`${nom}-mouvp`, Math.round(img.l * k), Math.round(img.h * k), 'RGBA8', true); this.passe(S.FLOU_MOUVEMENT, p, u); this.mip(p.tex); this.passe(S.FLOU_POSE, r, { ...u, uFlou: p }); } else this.passe(S.FLOU_MOUVEMENT, r, u);
      Object.assign(r, { cle, source: img.tex, version, zone: `${this.zone?.r}` }); this.mip(r.tex);
    }
    return { tex: r.tex, l: r.l, h: r.h, masque: img.masque, version: img.version };
  }
  /** Traînée : ce qui vient de passer s'efface peu à peu derrière le mouvement. */
  trainee(img, clip, t) {
    const k = clip.flouMouv?.trainee; if (!k) return img;
    const q = Math.min(1, (Math.max(this.l, this.h) * 1.1) / Math.max(img.l, img.h)), l = Math.max(2, Math.round(img.l * q)), h = Math.max(2, Math.round(img.h * q));
    let e = this.traces.get(clip.id); if (!e) this.traces.set(clip.id, e = { t: NaN, n: 0 }); e.vu = this.numero;
    const dt = t - e.t, suite = dt > 1e-6 && dt < 0.3 && e.l === l && e.h === h; if (Math.abs(dt) <= 1e-6 && e.l === l && e.h === h && e.tex === img.tex) return this.cible(`trace${e.n}-${clip.id}`, l, h);
    const avant = this.cible(`trace${e.n}-${clip.id}`, l, h); e.n ^= 1; const r = this.cible(`trace${e.n}-${clip.id}`, l, h);
    this.passe(S.TRAINEE, r, { uTex: img, uAvant: avant, uReste: suite ? 0.94 * Math.exp(-dt / (0.02 + 0.3 * k)) : 0 }); Object.assign(e, { t, l, h, tex: img.tex });
    return r;
  }
  melanger(nom, A, B, t) {
    const gl = this.gl, r = this.cible(nom, A.l, A.h), v = { uRot: 0, uRect: [0, 0, 1, 1] };
    this.passe(S.COPIE, r, { uTex: A, ...v });
    gl.blendColor(0, 0, 0, t); this.meler(true, gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    this.passe(S.COPIE, r, { uTex: B, ...v }); this.meler(false);
    return r;
  }
  /** Écart de lumière moyen entre deux images de travail, de 0 à 1. */
  ecart(a, b) {
    const gl = this.gl, c = this.cible('ecart', 16, 16), px = new Uint8Array(1024); this.passe(S.ECART, c, { uA: this.cibles.get(a), uB: this.cibles.get(b) });
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo); gl.readPixels(0, 0, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, px); let s = 0; for (let i = 0; i < 1024; i += 4) s += px[i]; return s / 256 / 255 / 2;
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
    const r = { ...REGLAGES_NEUTRES, ...clip.reglages }, f = clip.filtre, F = f && S.FILTRES[f.nom], k = f?.force ?? 0, z = clip.etalon;
    const effets = (clip.effets ?? []).filter((e) => connus.has(e.nom)).slice(0, 4), roues = rouesUtiles(z?.roues) || !!z?.accord, courbes = courbesUtiles(z?.courbes), hsl = !!z?.hsl?.some((v) => v.some(Boolean)), isoler = !!z?.isoler, lut = z?.lut && this.lut(z.lut.media), personne = !!(clip.detourage && img.masque);
    const actif = effets.length || F || clip.fondVert || personne || roues || courbes || hsl || isoler || lut || NEUTRES.some((n) => r[n]);
    if (!actif) return img;
    const q = Math.min(1, Math.max(this.l, this.h) * 1.5 / Math.max(img.l, img.h)), l = Math.max(2, Math.round(img.l * q)), h = Math.max(2, Math.round(img.h * q));
    let source = img;
    if (r.flou > 0) source = this.flouter(`${nom}-flou`, img, r.flou * 0.02);
    const c = this.cible(nom, l, h), force = [0, 0, 0, 0]; effets.forEach((e, i) => { force[i] = e.force; });
    const o = (v) => (F?.[v] ?? 0) * k, teinte = (v) => (F?.[v] ?? [0, 0, 0]).map((x) => x * k), net = r.nettete + o('nettete'), i = z?.isoler, d = { mode: 'enlever', force: 0.5, contour: 0, contourCouleur: '#ffffff', couleur: '#ffb26b', ...clip.fondPers };
    this.passe(variante({ effets: effets.map((e) => e.nom), bruit: r.bruit > 0, peau: r.peau > 0, nettete: net > 0, cle: !!clip.fondVert, personne, roues, courbes, hsl, isoler, lut: !!lut }), c, {
      uTex: source, uMasque: img.masque, uTaille: [l, h], uTemps: t, uForce: force, uOpaque: clip.genre === 'effet', uBruit: r.bruit,
      uExpo: r.exposition + o('lum') * 1.5, uContraste: r.contraste * 0.8 + o('contraste'), uSat: Math.max(-1, r.saturation + o('sat')),
      uTemp: r.temperature + o('temp'), uTeinte: r.teinte, uLumieres: r.lumieres, uOmbres: r.ombres, uNettete: net,
      uDelave: r.delave * 0.4 + o('delave'), uVignette: r.vignette + o('vignette'), uGrain: r.grain + o('grain'), uPeau: r.peau,
      uTO: teinte('o'), uTL: teinte('l'),
      ...(clip.fondVert && { uCouleurCle: rvb(clip.fondVert.couleur), uTolCle: [clip.fondVert.tolerance ?? 0.4, clip.fondVert.douceur ?? 0.3], uCleBord: [clip.fondVert.ombre ?? 0, clip.fondVert.nettoyer ?? 0, clip.fondVert.fondu ?? 0] }),
      ...((roues || z?.accord) && accorder(valeursRoues(z.roues), z.accord)), ...(courbes && { uCourbes: this.textureCourbes(z.courbes) }), ...(hsl && { uHSL: z.hsl.flat() }), ...(lut && { uLut: lut.tex, uLutP: [z.lut.force ?? 1, lut.n] }),
      ...(isoler && { uQ: teinteDe(i.couleur), uQT: [i.tolerance, i.douceur, i.voir ? 2 : i.gris ? 1 : 0, i.inverse ? 1 : 0], uQR: [i.teinte, i.saturation, i.exposition, i.temperature] }),
      ...(personne && { uPers: [d.mode === 'enlever' ? 1 : 0, d.mode === 'flou' ? d.force : 0, d.contour, d.mode === 'sombre' ? d.force : 0], uPersC: rvb(d.contourCouleur), uPersF: [...rvb(d.couleur), d.mode === 'couleur' ? 1 : 0], uFlouT: d.mode === 'flou' ? this.flouter(`${nom}-pers`, img, 0.01 + d.force * 0.05) : null }),
    });
    return c;
  }
  textureCourbes(courbes) {
    const cle = JSON.stringify(courbes); let t = this.courbes.get(cle); if (t) return t;
    if (this.courbes.size > 12) { const [v, x] = this.courbes.entries().next().value; this.gl.deleteTexture(x); this.courbes.delete(v); }
    this.courbes.set(cle, t = this.creerTexture(256, 1, tableCourbes(courbes))); return t;
  }
  /** Texture 3D d'une LUT importée (média de genre « lut »). */
  lut(id) {
    const l = medias.get(id)?.lut; if (!l) return null; let x = this.luts.get(id); if (x) return x;
    const gl = this.gl, tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, tex); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, l.n, l.n, l.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, l.donnees);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    this.luts.set(id, x = { tex, n: l.n }); return x;
  }
  /** Flou doux. Travaille sur une image d'autant plus petite que le flou est grand. */
  flouter(nom, img, rayon, max = 1600) {
    const cote = Math.min(max, TAILLES_FLOU.find((t) => t >= Math.min(1500, 5 / rayon)) ?? 1600), k = Math.min(1, cote / Math.max(img.l, img.h)), l = Math.max(2, Math.round(img.l * k)), h = Math.max(2, Math.round(img.h * k));
    const a = this.cible(`${nom}1`, l, h), b = this.cible(`${nom}2`, l, h), asp = l / h;
    this.passe(S.COPIE, a, { uTex: img, uRot: 0, uRect: [0, 0, 1, 1] });
    for (let i = 0; i < (this.direct ? 1 : 2); i++) { // en lecture fluide, un seul tour, un peu plus large
      const r = this.direct ? rayon * 0.28 : rayon / 4 / (i + 1); this.passe(S.FLOU, b, { uTex: a, uPas: [r / asp, 0] });
      this.passe(S.FLOU, a, { uTex: b, uPas: [0, r] });
    }
    return a;
  }

  /** Places de la caméra et du jeu dans la scène quand le clip est en mode facecam, ou null. entier : la vidéo est montrée telle quelle, pour y désigner la caméra. */
  places(clip) { return clip.camera && !this.entier ? placesCamera(clip.camera, this.l, this.h) : null; }
  /** Remet l'image d'origine dans le cadre de la caméra : le style ne touche que le jeu, le visage du joueur reste naturel. */
  laisser(r, orig, k) {
    if (r.tex === orig.tex) return; for (const c of this.cibles.values()) if (c.tex === r.tex) { const x = Math.floor(k.x * c.l), y = Math.floor(k.y * c.h); this.zone = { l: c.l, h: c.h, r: [x, y, Math.ceil((k.x + k.l) * c.l) - x, Math.ceil((k.y + k.h) * c.h) - y] }; this.passe(S.COPIE, c, { uTex: orig, uRot: 0, uRect: [0, 0, 1, 1] }); this.zone = null; if (c.mip) this.mip(c.tex); return; }
  }
  /** Rectangle occupé par un clip dans la scène, en pixels (sert aussi à la sélection dans l'aperçu). */
  boite(clip, t, l, h) {
    const W = this.l, H = this.h, film = clip.genre === 'video' || clip.genre === 'image'; if (this.entier && film) { const k = Math.min(W / l, H / h); return { cx: W / 2, cy: H / 2, l: l * k, h: h * k, rot: 0, opacite: 1, flou: 0, volet: [1, 1], retourne: [false, false] }; }
    const e = apparence(clip, t), r = clip.recadrage, Z = film && this.places(clip)?.jeu;
    const cl = l * (1 - r.g - r.d), ch = h * (1 - r.h - r.b);
    let k;
    if (Z) { // facecam : le jeu remplit toujours toute sa place, sans jamais découvrir le fond
      k = Math.max(Z.l / cl, Z.h / ch); const L = cl * k * e.echelle, T = ch * k * e.echelle, tenir = (v, de, long, taille) => (e.rot || taille < long ? v : Math.min(de + taille / 2, Math.max(de + long - taille / 2, v)));
      return { cx: tenir(Z.x + Z.l / 2 + W * (e.x + clip.camera.decal), Z.x, Z.l, L), cy: tenir(Z.y + Z.h / 2 + H * e.y, Z.y, Z.h, T), l: L * Math.abs(e.ex), h: T * Math.abs(e.ey), rot: e.rot * Math.PI / 180, opacite: e.opacite, flou: e.flou, volet: e.volet, retourne: [e.ex < 0, e.ey < 0] };
    }
    if (clip.genre === 'texte' || clip.genre === 'autocollant') k = 1;
    else k = this.plein?.has(clip.id) ? Math.max(W / cl, H / ch) : Math.min(W / cl, H / ch);
    return { cx: W * (0.5 + e.x), cy: H * (0.5 + e.y), l: cl * k * e.echelle * Math.abs(e.ex), h: ch * k * e.echelle * Math.abs(e.ey), rot: e.rot * Math.PI / 180, opacite: e.opacite, flou: e.flou, volet: e.volet, retourne: [e.ex < 0, e.ey < 0] };
  }
  /** Positions prises par le clip pendant que l'obturateur est ouvert, ou null s'il ne bouge pas. */
  gestes(clip, t, img, b) {
    const f = clip.flouMouv; if (!f?.force || f.gestes === false || !(clip.cles.length || clip.animE || clip.animS || clip.animB)) return null;
    const T = f.force / 14, d = dureeClip(clip), a = Math.max(0, t - T / 2), z = Math.min(d, t + T / 2), n = 16, l = [];
    for (let i = 0; i < n; i++) l.push(this.boite(clip, a + ((z - a) * (i + 0.5)) / n, img.l, img.h));
    const ecart = Math.max(...l.map((x) => Math.max(Math.abs(x.cx - b.cx) + Math.abs(x.l - b.l) / 2, Math.abs(x.cy - b.cy) + Math.abs(x.h - b.h) / 2, Math.abs(x.rot - b.rot) * Math.max(b.l, b.h) / 2)));
    return ecart > 1 ? l : null;
  }

  poser(cible, clip, img, t, nom) {
    const gl = this.gl, texte = clip.genre === 'texte' || clip.genre === 'autocollant';
    const b = this.boite(clip, t, img.l, img.h), G = this.gestes(clip, t, img, b);
    if (!G && (b.opacite <= 0 || b.l < 0.5 || b.h < 0.5)) return;
    const rendu = !texte && !img.pret && (clip.rendu ?? this.renduPartout), stab = texte ? null : correction(clip, t); let im = img;
    if (rendu || (!texte && clip.flouMouv?.force > 0)) {
      const vrai = Math.max(b.l / Math.max(1, img.l * (1 - clip.recadrage.g - clip.recadrage.d)), b.h / Math.max(1, img.h * (1 - clip.recadrage.h - clip.recadrage.b))), agrandi = img.paire && clip.cles.length ? 2 ** (Math.ceil(Math.log2(vrai) * 4) / 4) : vrai; this.lourd = true;
      // Le style d'abord, le flou ensuite : les brins d'herbe et les feuilles filent avec le mouvement
      const styler = (x, s = null) => {
        let ag = agrandi; if (rendu?.fidele > 0 && clip.genre === 'video') { const y = nettoyer(this, nom, x, Math.max(x.l, x.h) * agrandi * Math.min(1, this.finesse + 0.01), medias.get(clip.media)?.affichage); ag *= x.l / y.l; x = y; } // les carrés d'une vidéo trop compressée partent avant le style
        if ((this.direct || x.basse) && rendu && clip.rendu && clip.genre === 'video') { const v = styleVif(this, `vf-${nom}`, x, clip, medias.get(clip.media), ag, s ?? x.s ?? tempsSource(clip, t)); if (v) { if (clip.camera) this.laisser(v, x, clip.camera); return v; } if (x.basse) return x; }
        const base = this.reduire(`pt-${nom}`, x, ag); if (!rendu) return base; const la = clip.genre === 'image' ? 0 : s ?? x.s ?? tempsSource(clip, t), relief = veutRelief(rendu) ? x.relief ?? reliefA(clip.media, la) : null; if (!relief && x.s !== undefined && clip.genre === 'video' && veutRelief(rendu)) this.manques?.push({ media: clip.media, s: la, img: x }); const plan = relief ?? (this.vite && this.finesse >= 1 && veutRelief(rendu) ? this.estimation(x, medias.get(clip.media), la) : null); this.zone = !G && !stab && !b.rot && !clip.effets?.length && !(img.paire && clip.cles.length) ? this.visible(clip, b, base) : null;
        const r = rendreIA(this, `ia-${nom}`, base, rendu, (ag * x.l) / base.l, clip.genre === 'image' ? clip.media : x.version ? `${clip.id}|${x.version}${clip.camera ? `|${clip.camera.x}|${clip.camera.y}|${clip.camera.l}|${clip.camera.h}` : ''}` : null, plan, x, rendu.ambiance > 0 || rendu.fidele > 0 ? lumiereDe(medias.get(clip.media)) : null); this.zone = null; if (clip.camera) this.laisser(r, x, clip.camera); return r;
      };
      im = img.paire && rendu ? this.creerStylee(clip, img, nom, agrandi, styler) : styler(img); if (!this.direct && !img.basse) im = this.flouMouvement(`fx-${nom}`, { tex: im.tex, l: im.l, h: im.h, masque: im.masque, version: im.version, voisin: img.voisin, origine: img, stylee: !!rendu }, clip, t, img.version); // plus léger sur un clip stylé : l'herbe et les feuilles restent lisibles
    }
    im = this.traiter(`fx-${nom}`, im, clip, t);
    if (!texte) im = this.trainee(im, clip, t);
    if (b.flou > 0.01) im = this.flouter(`anim-${nom}`, im, b.flou * (texte ? 0.22 : 0.05));
    const Z = texte ? null : this.places(clip); if (!Z) return this.coller(cible, clip, im, G ?? [b], texte, stab, b, t);
    const dans = (z) => { this.zone = { l: cible.l, h: cible.h, r: [z.x, z.y, z.l, z.h] }; }; dans(Z.jeu); this.coller(cible, clip, im, G ?? [b], texte, stab, b, t); this.zone = null;
    // La caméra vient de la même image que le jeu : rien n'est décodé en plus, et elle reste toujours en rythme
    const q = morceauCamera(clip.camera, Z.camera.l / Z.camera.h, im.l, im.h), l = q.l * im.l; let vue = im, r = { g: q.x, h: q.y, d: 1 - q.x - q.l, b: 1 - q.y - q.h };
    if (!this.direct && this.finesse >= 1 && Z.camera.l > l * 1.3) { const m = 6, w = Math.ceil(l), e = Math.ceil(q.h * im.h), c = this.cible(`cam-${nom}`, w + 2 * m, e + 2 * m); this.passe(S.COPIE, c, { uTex: im, uRot: 0, uRect: [q.x - m / im.l, q.y - m / im.h, c.l / im.l, c.h / im.h] }); const x = reconstruire(this, `camx-${nom}`, c); if (x) { vue = x; r = { g: m / c.l, h: m / c.h, d: 1 - (m + l) / c.l, b: 1 - (m + q.h * im.h) / c.h }; } }
    const pose = { cx: Z.camera.x + Z.camera.l / 2, cy: Z.camera.y + Z.camera.h / 2, l: Z.camera.l, h: Z.camera.h, rot: 0, opacite: b.opacite, volet: [1, 1], retourne: [false, false] };
    dans(Z.camera); this.coller(cible, { recadrage: r, coins: clip.camera.place === 'dessus' ? 0.07 : 0 }, vue, [pose], false, null, pose, t); this.zone = null;
  }
  /** Image créée entre deux images de la vidéo (img.paire) : chaque vraie image n'est stylée qu'une fois, puis les deux sont fondues le long du mouvement. */
  creerStylee(clip, img, nom, agrandi, styler) {
    const { a, b, u, cle, prudent } = img.paire, garder = (x) => {
      const n = `st-${nom}-${x.numero % 2}`, k = `${clip.id}|${x.numero}|${agrandi.toFixed(3)}|${JSON.stringify([clip.rendu, clip.camera])}`, c = this.cibles.get(n); if (c?.cle === k) return c;
      const s = styler(x, x.t), fin = Math.max(s.l, s.h) < 2100, r = this.cible(n, s.l, s.h, 'RGBA8', fin); this.passe(S.COPIE, r, { uTex: s, uRot: 0, uRect: [0, 0, 1, 1] }); if (fin) this.mip(r.tex); r.cle = k; return r;
    };
    if (u <= 0) return { ...garder(a), masque: a.masque }; if (u >= 1) return { ...garder(b), masque: b.masque };
    const r = this.interpoler(`stm-${nom}`, a, b, u, cle, prudent, garder); if (this.vif || this.coupure) img.voisin = null; else if (r.flux && img.voisin) img.voisin.flux = r.flux; return { tex: r.tex, l: r.l, h: r.h, masque: (u < 0.5 ? a : b).masque };
  }
  /** Copie d'une image de la puce, pour la mesurer. */
  photographier(img, l, h) { const { gl } = this, c = this.cible('photo', l, h), d = new Uint8ClampedArray(l * h * 4); this.meler(false); this.passe(S.REDUIRE, c, { uTex: img, uPas: [1 / l, 1 / h] }); gl.bindFramebuffer(gl.FRAMEBUFFER, c.fbo); gl.readPixels(0, 0, l, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer)); for (let o = 3; o < d.length; o += 4) d[o] = 255; return new ImageData(d, l, h); }
  /** Relief estimé de l'image affichée, en attendant celui qui est mesuré. Gardé tant que l'image ne change pas. */
  estimation(x, m, s) {
    const cle = x.version ?? x.tex, l = this.estimes ??= []; let e = l.find((v) => v.cle === cle && v.hud === m?.affichage); if (!e) { const [L, H] = tailleEstimee(x.l, x.h); l.unshift(e = { cle, hud: m?.affichage, z: estimer(this.photographier(x, L, H).data, L, H, s, m?.affichage ?? null) }); l.length = Math.min(l.length, 4); }
    return { z: e.z, s, k: 0, u: 0 };
  }
  /** Image ramenée à la taille où le style est calculé : celle de l'écran en aperçu, 1920 points au plus à l'export. Au-delà, on paierait des points que personne ne voit. */
  reduire(nom, img, agrandi) {
    const cote = Math.max(img.l, img.h), vise = Math.ceil(Math.max(480, Math.min(1920, cote * agrandi * this.finesse)) / 64) * 64, k = vise / cote; if (k > 0.93) return img;
    const l = Math.max(2, Math.round(img.l * k)), h = Math.max(2, Math.round(img.h * k)), r = this.cible(nom, l, h, 'RGBA8', true), cle = img.version && `${img.version}|${l}`; if (!cle || r.cle !== cle) { this.passe(S.REDUIRE, r, { uTex: img, uPas: [1 / l, 1 / h] }); this.mip(r.tex); r.cle = cle; }
    return { tex: r.tex, l, h, masque: img.masque, voisin: img.voisin, version: img.version };
  }
  /** Partie de l'image vraiment montrée, avec une marge : en 9:16, les deux tiers d'une vidéo large sont hors de l'écran. */
  visible(clip, b, im) {
    const r = clip.recadrage, bout = (centre, taille, ecran, miroir, de, large) => { let u = Math.max(0, Math.min(1, 0.5 - centre / taille)), v = Math.max(0, Math.min(1, (ecran - centre) / taille + 0.5)); if (miroir) [u, v] = [1 - v, 1 - u]; return [de + u * large, de + v * large]; };
    const Z = this.places(clip)?.jeu ?? { x: 0, y: 0, l: this.l, h: this.h }, [x0, x1] = bout(b.cx - Z.x, b.l, Z.l, !clip.miroirH !== !b.retourne[0], r.g, 1 - r.g - r.d), [y0, y1] = bout(b.cy - Z.y, b.h, Z.h, !clip.miroirV !== !b.retourne[1], r.h, 1 - r.h - r.b), m = 0.08, X0 = Math.max(0, x0 - m), X1 = Math.min(1, x1 + m), Y0 = Math.max(0, y0 - m), Y1 = Math.min(1, y1 + m);
    if (X1 <= X0 || Y1 <= Y0 || (X1 - X0) * (Y1 - Y0) > 0.85) return null; const x = Math.floor(X0 * im.l), y = Math.floor(Y0 * im.h); return { l: im.l, h: im.h, r: [x, y, Math.ceil(X1 * im.l) - x, Math.ceil(Y1 * im.h) - y] };
  }
  /** Colle une image traitée sur la scène, avec masque, coins, bordure et fusion. */
  coller(cible, clip, im, poses, texte, stab, b, t) {
    const gl = this.gl, r = clip.recadrage, m = masqueA(clip.masque, t), fusion = FUSIONS[clip.melange] ?? 0, P = [], R = [];
    for (const x of poses) { P.push(x.cx, x.cy, Math.max(0.5, x.l), Math.max(0.5, x.h)); R.push(x.rot, Math.max(0, Math.min(1, x.opacite))); }
    let fond = null;
    if (fusion) {
      fond = this.cible('copie', cible.l, cible.h);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, cible.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fond.fbo);
      gl.blitFramebuffer(0, 0, cible.l, cible.h, 0, 0, cible.l, cible.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    } else this.meler(true, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.passe(poses.length > 1 ? S.CALQUE_GESTE : S.CALQUE, cible, {
      uTex: im, uFond: fond, uTexTaille: [im.l, im.h], uScene: [this.l, this.h], uPose: P, uTour: R, uN: poses.length, uOpacite: 1, uVolet: b.volet,
      uMiroir: [!clip.miroirH !== !b.retourne[0] ? 1 : 0, !clip.miroirV !== !b.retourne[1] ? 1 : 0], uCadre: [r.g, r.h, 1 - r.g - r.d, 1 - r.h - r.b], uFusion: fusion,
      uForme: m ? FORMES[m.forme] ?? 0 : 0, uMasqueP: m ? [m.x, m.y, m.l, m.h] : [0, 0, 1, 1], uMasqueQ: m ? [m.rot * Math.PI / 180, m.douceur, m.inverse ? 1 : 0] : [0, 0, 0],
      uCoins: [clip.coins ?? 0, clip.bord ?? 0], uBordC: rvb(clip.bordCouleur ?? '#ffffff'), uStabilise: !!stab, uStab: stab ?? [0, 0, 0, 1], uFin: !texte && b.l > im.l * 1.05,
    });
    this.meler(false);
  }

  imageTexte(clip, t) {
    const petit = Math.min(this.l, this.h), etat = etatTexte(clip, t), cle = cleTexte(clip, petit, this.l, etat);
    let x = this.textes.get(clip.id);
    if (x?.cle !== cle) {
      const toile = dessinerTexte(clip, petit, this.l, this.h, etat, x?.toile);
      x = { cle, toile, l: toile.width, h: toile.height, utile: toile.utile, tex: this.envoyer(x?.tex, toile) };
      this.textes.set(clip.id, x);
    }
    x.vu = this.numero;
    return x;
  }

  /** Dessine le projet à l'instant t. `images(clip, temps)` fournit {tex, l, h, masque} ou null. */
  rendre(p, t, images, { nettete = 0, rendu = null } = {}) {
    this.renduPartout = rendu; this.lourd = false; this.zone = null;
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
      this.passe(S.shaderTransition(m.nom), scene, { uA: A, uB: B, uU: m.avance, uAsp: W / H });
    }
    const visibles = this.entier ? [] : p.calques.filter((c) => t >= c.debut && t < finClip(c));
    const ordre = (c) => (c.genre === 'effet' ? 1 : c.genre === 'texte' ? 2 : 0);
    for (const c of visibles.sort((a, b) => ordre(a) - ordre(b))) {
      const local = t - c.debut;
      if (c.genre === 'effet') {
        const r = this.traiter('fx-scene', { tex: scene.tex, l: W, h: H }, c, local);
        if (r.tex === scene.tex) continue;
        if (!c.masque && c.opacite >= 1) this.passe(S.COPIE, scene, { uTex: r, uRot: 0, uRect: [0, 0, 1, 1] });
        else { const b = { cx: W / 2, cy: H / 2, l: W, h: H, rot: 0, opacite: c.opacite, volet: [1, 1], retourne: [false, false] }; this.coller(scene, { ...c, melange: 'normal', miroirH: false, miroirV: false }, r, [b], false, null, b, local); }
      } else if (c.genre === 'texte' || c.genre === 'autocollant') this.poser(scene, c, this.imageTexte(c, local), local, 'texte');
      else { const img = images(c, local); if (img) this.poser(scene, c, img, local, 'calque'); }
    }
    let fin = scene;
    if (p.finition > 0) { // couleurs et netteté des vidéos TikTok, sur l'image entière
      const petit = this.cible('fin-c', 480, Math.max(2, Math.round((480 * H) / W))), k = Math.min(W, H) / W; this.passe(S.CLAIRS, petit, { uTex: scene }); fin = this.cible('fin', W, H);
      this.passe(S.FINITION, fin, { uTex: scene, uFlou: this.flouter('fin-f', scene, 0.0075 * k), uLueur: this.flouter('fin-l', petit, 0.05 * k), uForce: p.finition, uTaille: [W, H], uGraine: (this.numero % 89) / 89 }); nettete = Math.max(nettete, 0.6 * p.finition);
    }
    this.passe(S.FINAL, null, { uTex: fin, uNet: nettete });
    for (const [id, x] of this.textes) if (x.vu < this.numero - 60) { this.gl.deleteTexture(x.tex); this.textes.delete(id); }
    for (const [id, x] of this.traces) if (x.vu < this.numero - 60) { this.libererCible(`trace0-${id}`); this.libererCible(`trace1-${id}`); this.traces.delete(id); }
  }
}

/** Ajoute l'accord avec un autre clip (gain et décalage par couleur) aux roues. */
const accorder = (v, a) => { if (a) { v.uGain = v.uGain.map((x, i) => x * a.g[i]); v.uOffset = v.uOffset.map((x, i) => x + a.o[i]); } return v; };
const TAILLES_FLOU = [240, 360, 540, 810, 1200, 1600];
/** Teinte (0 à 1), saturation et valeur d'une couleur #rrggbb. */
const teinteDe = (hex) => { const [r, v, b] = rvb(hex), M = Math.max(r, v, b), d = M - Math.min(r, v, b); const t = !d ? 0 : M === r ? ((v - b) / d + 6) % 6 : M === v ? (b - r) / d + 2 : (r - v) / d + 4; return [t / 6, M ? d / M : 0, M]; };
const MESURE = S.COPIE.replace('sortie = texture(uTex,p);', 'sortie = vec4(vec3(min(1.,texture(uTex,p).z*2.)),1.);');
export { dureeClip };
