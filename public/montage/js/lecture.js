// Aperçu : images prises dans des éléments <video>, son planifié par morceaux, horloge calée sur le son.
import { medias } from './medias.js';
import { melanger, CADENCE } from './son.js';
import { tempsSource, vitesseA, finClip, dureeProjet, borner } from './projet.js';
import { masquePersonne } from './detourage.js';

export class Lecteur {
  constructor(moteur, auChangement) {
    this.moteur = moteur; this.auChangement = auChangement;
    this.videos = new Map(); this.images = new Map(); this.t = 0; this.joue = false; this.p = null;
  }
  // ---------- Images ----------
  fournir = (clip, local) => {
    const m = medias.get(clip.media); if (!m) return null;
    if (m.genre === 'image') {
      let x = this.images.get(m.id);
      if (!x) this.images.set(m.id, x = { tex: this.moteur.envoyer(null, m.image, true), l: m.largeur, h: m.hauteur, source: m.image });
      return clip.detourage ? { ...x, masque: this.masque(clip, x, m.image, 'image') } : x;
    }
    const s = borner(tempsSource(clip, local), 0, Math.max(0, m.duree - 0.001)), x = this.video(clip, m);
    x.vu = performance.now();
    const v = x.el, hors = clip.debut + local < clip.debut || clip.debut + local > finClip(clip);
    if (this.joue && !(hors && (s <= 0 || s >= m.duree - 0.01))) {
      const vitesse = vitesseA(clip, local), ecart = s - v.currentTime;
      const r = borner(vitesse * (1 + borner(ecart, -0.25, 0.25)), 0.0625, 16);
      if (Math.abs(v.playbackRate - r) > 0.01) v.playbackRate = r;
      if (v.paused) v.play().catch(() => {});
      if (Math.abs(ecart) > Math.max(0.25, vitesse * 0.2) && !v.seeking) v.currentTime = s;
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - s) > 0.004 && !v.seeking) v.currentTime = s;
      x.voulu = s;
    }
    if (v.readyState >= 2 && !(v.seeking && x.tex)) {
      if (x.temps !== v.currentTime || !x.tex) {
        x.tex = this.moteur.envoyer(x.tex, v); x.l = v.videoWidth; x.h = v.videoHeight; x.temps = v.currentTime;
        if (clip.detourage) x.masque = this.masque(clip, x, v, v.currentTime);
      } else if (clip.detourage && !x.masque) x.masque = this.masque(clip, x, v, v.currentTime);
    }
    return x.tex ? x : null;
  };
  masque(clip, x, source, cle) {
    if (x.cleMasque !== cle) {
      const toile = masquePersonne(source, () => this.auChangement());
      if (!toile) return null;
      x.texMasque = this.moteur.envoyer(x.texMasque, toile); x.cleMasque = cle;
    }
    return x.texMasque;
  }
  video(clip, m) {
    let x = this.videos.get(clip.id);
    if (x && x.media !== m.id) { this.oublier(clip.id); x = null; }
    if (!x) {
      const el = document.createElement('video');
      Object.assign(el, { muted: true, playsInline: true, preload: 'auto', src: m.url }); el.setAttribute('playsinline', '');
      x = { el, media: m.id, vu: performance.now() };
      const maj = () => { if (!this.joue) { if (x.voulu !== undefined && Math.abs(el.currentTime - x.voulu) > 0.004 && !el.seeking) el.currentTime = x.voulu; this.auChangement(); } };
      el.addEventListener('seeked', maj); el.addEventListener('loadeddata', maj);
      this.videos.set(clip.id, x);
    }
    return x;
  }
  oublier(id) {
    const x = this.videos.get(id); if (!x) return;
    x.el.pause(); x.el.removeAttribute('src'); x.el.load();
    if (x.tex) this.moteur.gl.deleteTexture(x.tex); if (x.texMasque) this.moteur.gl.deleteTexture(x.texMasque);
    this.videos.delete(id);
  }
  /** Prépare les clips qui arrivent et met en pause ou ferme ceux qui ne servent plus. */
  entretenir() {
    const t = this.t, maintenant = performance.now();
    for (const c of [...this.p.principale, ...this.p.calques]) {
      const m = medias.get(c.media);
      if (m?.genre === 'video' && c.debut > t && c.debut < t + 1.5 && !this.videos.has(c.id)) { const x = this.video(c, m); x.el.currentTime = c.de; x.vu = maintenant + 1600; }
    }
    for (const [id, x] of this.videos) {
      if (x.vu < maintenant - 150 && !x.el.paused) x.el.pause();
      if (x.vu < maintenant - 4000) this.oublier(id);
    }
  }
  toutOublier() { this.pause(); for (const id of [...this.videos.keys()]) this.oublier(id); for (const x of this.images.values()) this.moteur.gl.deleteTexture(x.tex); this.images.clear(); }
  dessiner() { if (this.p) this.moteur.rendre(this.p, Math.min(this.t, Math.max(0, dureeProjet(this.p) - 0.001)), this.fournir); }

  // ---------- Lecture ----------
  async jouer() {
    if (this.joue || !dureeProjet(this.p)) return;
    if (this.t >= dureeProjet(this.p) - 0.03) this.t = 0;
    this.ctx ??= new AudioContext({ sampleRate: CADENCE, latencyHint: 'playback' });
    this.joue = true; const jeton = this.jeton = {};
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 400))]);
    if (this.jeton !== jeton) return;
    this.sources = new Set(); this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination);
    const t0 = this.t, premier = await this.morceau(t0, t0 + 0.6);
    if (this.jeton !== jeton) return;
    const depart = this.ctx.currentTime + 0.06; this.origine = depart - t0;
    this.planifier(premier, depart); this.alimenter(jeton, t0 + 0.6);
  }
  morceau(a, b) { return melanger(this.p, a, b).catch((e) => { console.warn('Son', e); return new AudioBuffer({ length: Math.round((b - a) * CADENCE), sampleRate: CADENCE, numberOfChannels: 2 }); }); }
  planifier(buf, quand) {
    const s = this.ctx.createBufferSource(), ici = this.ctx.currentTime; s.buffer = buf; s.connect(this.gain); this.sources.add(s);
    s.onended = () => this.sources?.delete(s);
    if (quand >= ici) s.start(quand); else if (ici - quand < buf.duration) s.start(0, ici - quand);
  }
  async alimenter(jeton, t) {
    const fin = dureeProjet(this.p);
    while (this.jeton === jeton && t < fin) {
      if (t - this.t > 2.5) { await new Promise((r) => setTimeout(r, 80)); continue; }
      const buf = await this.morceau(t, t + 1);
      if (this.jeton !== jeton) return;
      this.planifier(buf, this.origine + t); t += 1;
    }
  }
  pause() {
    if (!this.joue) return;
    this.joue = false; this.jeton = null; this.origine = undefined;
    this.gain?.disconnect(); for (const s of this.sources ?? []) { try { s.stop(); } catch {} }
    this.sources = null;
    for (const x of this.videos.values()) x.el.pause();
  }
  /** À appeler à chaque image pendant la lecture ; renvoie false quand le montage est fini. */
  avancer() {
    if (this.origine === undefined) return true;
    this.t = Math.max(this.t, this.ctx.currentTime - this.origine - (this.ctx.outputLatency || 0));
    const fin = dureeProjet(this.p);
    if (this.t >= fin) { this.t = fin; this.pause(); return false; }
    return true;
  }
}
