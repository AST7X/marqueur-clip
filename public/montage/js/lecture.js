// Aperçu : images prises dans des éléments <video>, son planifié par morceaux.
// L'horloge avance à la vitesse de la montre de l'appareil. La vidéo garde sa vitesse normale : c'est l'horloge qui glisse vers elle et vers le son, de 2,5 % au plus.
// Changer la vitesse d'une vidéo ou la faire sauter la bloque un moment dans Safari : on ne le fait que si elle est vraiment loin.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { medias, relire, adresse, ouvrirEntree } from './medias.js';
import { melanger, wav, CADENCE } from './son.js';
import { tempsSource, vitesseA, finClip, dureeProjet, principaleA, borner } from './projet.js';
import { masquePersonne } from './detourage.js';
import { masqueDecoupe } from './decoupe.js';
import { empreinte } from './moteur.js';
import { TACTILE } from './ui.js';
import { copiePour, rouvrirCopie } from './prerendu.js';
import { imageOrigine } from './nette.js';

const GARDES = TACTILE ? 3 : 6; // vidéos gardées ouvertes : les rouvrir prend plus d'une seconde sur un téléphone
const dodo = (ms) => new Promise((r) => setTimeout(r, ms));

export class Lecteur {
  constructor(moteur, auChangement, auProbleme = () => {}) {
    this.moteur = moteur; this.auChangement = auChangement; this.auProbleme = auProbleme;
    this.auManque = () => {}; this.videos = new Map(); this.images = new Map(); this.libres = []; this.visibles = new Set(); this.numero = 0; this.version = 0;
    this.t = 0; this.numeroPaire = 0; this.compte = 0; this.joue = false; this.attente = null; this.p = null; this.bilan = { sauts: 0, vitesses: 0, images: 0 };
  }
  // ---------- Images ----------
  fournir = (clip, local) => {
    const m = medias.get(clip.media); if (!m) return null;
    if (m.genre === 'image') {
      let x = this.images.get(m.id);
      if (!x) this.images.set(m.id, x = { tex: this.moteur.envoyer(null, m.image, true), l: m.largeur, h: m.hauteur, source: m.image, version: `i${m.id}` });
      return clip.detourage ? { ...x, masque: this.masque(clip, x, m.image, 'image') } : x;
    }
    const fin = Math.max(0, m.duree - 0.5 / borner(m.ips || 30, 10, 60)), brut = tempsSource(clip, local), s = borner(brut, 0, fin), x = this.video(clip, m, s), v = x.el, ici = performance.now();
    x.vu = ici; x.numero = this.numero; x.voulu = s; x.instant = this.t; x.clip = clip; x.vitesse = vitesseA(clip, local);
    x.fin = fin; const tenue = !this.joue && x.tex && x.tenue !== undefined && Math.abs(x.tenue - s) < 0.004; if (!this.joue && !tenue) x.tenue = undefined; // à la pause, l'image affichée reste : la vidéo, elle, s'arrête parfois un peu plus loin
    x.fige = brut < 0 || brut > fin; // autour d'une transition, la première ou la dernière image reste affichée
    if (v.readyState < 1 && ici - x.ouvert > 4000) this.reparer(x);
    if (this.joue && !x.fige) this.suivre(x, fin); else { if (!v.paused) v.pause(); if (!tenue && (!this.joue || Math.abs(v.currentTime - s) > 0.1)) this.chercher(x, s); }
    if (!tenue && v.readyState >= 2 && v.videoWidth && !(v.seeking && x.tex) && (x.temps !== v.currentTime || !x.tex)) {
      const net = clip.flouMouv?.force > 0, exact = this.joue && ici - (x.precisVu ?? -1e9) < 250 ? x.precis : v.currentTime; x.temps = v.currentTime;
      if (!x.tex || x.exact !== exact || !this.joue || x.pret !== x.copie) { // la même image n'est pas renvoyée deux fois à la puce
        if (net && x.tex && x.exact !== undefined && Math.abs(exact - x.exact) > 0.004) { [x.tex, x.texAvant] = [x.texAvant ?? null, x.tex]; x.avant = x.exact; } // l'image d'avant sert à mesurer le mouvement
        x.tex = this.moteur.envoyer(x.tex, v); x.pret = x.copie; x.version = ++this.compte; x.exact = x.image = x.s = exact; x.l = v.videoWidth; x.h = v.videoHeight;
        if (clip.detourage) x.masque = this.masque(clip, x, v, exact);
      }
    } else if (clip.detourage && x.tex && !x.masque) x.masque = this.masque(clip, x, v, x.exact);
    // Tant que la bonne image n'est pas arrivée, la vignette la plus proche vaut mieux que du noir ou une image d'ailleurs
    const pas = m.vignettes?.pas ?? 1;
    if (!clip.detourage && (!x.tex || Math.abs(x.image - s) > Math.max(this.joue ? 1.5 : 0.4, pas * 0.8))) { const r = this.secours(x, m, s); if (r) return r; }
    if (clip.flouMouv?.force > 0 && x.tex) x.voisin = this.voisin(clip, m, x, s); else x.voisin = null;
    const nette = x.tex && this.nette(m, x, s); return nette ? { ...x, pret: false, tex: nette.tex, l: nette.l, h: nette.h, version: nette.version } : x.tex ? x : null;
  };
  /** En pause : l'image exacte de la vidéo d'origine, en pleine définition, remplace celle de la version légère dès qu'elle est lue. */
  nette(m, x, s) {
    if (this.joue || (!m.legere && !x.pret && !(x.depuis && performance.now() - x.depuis > 500))) return null; // sans version légère, l'original n'est lu à part que si la vidéo reste coincée
    if (x.pleine && Math.abs(x.pleine.s - s) < 0.002) return x.pleine;
    if (x.attendue !== s) { x.attendue = s; x.rates = 0; this.demanderNette(m, x, s, 90); }
    return null;
  }
  /** Une image à la fois. Si la lecture échoue, on recommence un peu plus tard, en laissant de la mémoire. */
  demanderNette(m, x, s, delai) {
    x.enRoute = true; clearTimeout(x.minuteur); const la = () => x.attendue === s, utile = () => !this.joue && la() && x.el.braise === x;
    x.minuteur = setTimeout(() => { this.suite = (this.suite ?? Promise.resolve()).then(async () => {
      if (utile()) { const f = await imageOrigine(m, (x.tenue === undefined ? s : x.exact) + 1e-3, x.rates); if (utile()) { x.pleine = { s, tex: this.moteur.envoyer(x.pleine?.tex ?? null, f, true), l: f.width, h: f.height, version: ++this.compte }; x.enRoute = false; this.auChangement(); } f.width = 1; }
      if (la() && x.enRoute) { x.enRoute = false; x.attendue = undefined; } // partie avant d'être montrée : elle sera redemandée au retour
    }).catch((e) => { console.warn('Image d’origine', e); if (!la()) return; if (++x.rates < 6 && utile()) { this.auManque(); this.demanderNette(m, x, s, 300 * 2 ** x.rates); } else x.enRoute = false; this.auChangement(); }); }, delai);
  }
  /** Vrai tant que la vraie image d'un clip affiché est en train d'arriver. */
  affineEncore() { return !this.joue && [...this.videos].some(([id, x]) => this.visibles.has(id) && x.enRoute && x.rates < 2); }
  /** Image voisine de celle affichée, pour le flou de mouvement : la précédente en lecture, la suivante (décodée à part) en pause. */
  voisin(clip, m, x, s) {
    if (this.joue || (x.tenue !== undefined && x.texAvant && !x.copie)) { const dt = x.avant - x.exact; return x.texAvant && Math.abs(dt) < 0.2 ? { tex: x.texAvant, l: x.l, h: x.h, dt, cle: `${m.id}|${x.exact}|${x.avant}` } : null; }
    const p = x.paire; if (p && Math.abs(p.s - s) < 0.002) return p.dt ? { tex: p.tex, l: p.l, h: p.h, dt: p.dt, cle: `${m.id}|p${p.n}` } : null;
    if (!x.cherche) { x.cherche = true; this.decoderPaire(m, x, s).catch((e) => { console.warn('Flou de mouvement', e); x.paire = { s, tex: x.paire?.tex, dt: 0 }; }).finally(() => { x.cherche = false; this.auChangement(); }); }
    return null;
  }
  async decoderPaire(m, x, s) {
    this.puits ??= new Map(); let z = this.puits.get(m.id);
    if (!z) { if (this.puits.size > 1) { const [id, vieux] = this.puits.entries().next().value; this.puits.delete(id); vieux.e.dispose(); } const e = ouvrirEntree(m, true); this.puits.set(m.id, z = { e, sink: new MB.VideoSampleSink(await e.getPrimaryVideoTrack()) }); }
    const l = []; for await (const q of z.sink.samples(Math.max(0, s), Math.min(m.duree + 1, s + 0.3))) { l.push([q.timestamp, l.length === 1 ? q : (q.close(), null)]); if (l.length === 2) break; }
    const p = { s, tex: x.paire?.tex ?? null, dt: 0, n: ++this.numeroPaire }; if (l.length === 2) { const [t1, q] = l[1], f = document.createElement('canvas'), k = Math.min(1, 1280 / Math.max(q.displayWidth, q.displayHeight)); f.width = Math.round(q.displayWidth * k); f.height = Math.round(q.displayHeight * k); q.draw(f.getContext('2d'), 0, 0, f.width, f.height); q.close(); p.tex = this.moteur.envoyer(p.tex, f); p.l = f.width; p.h = f.height; p.dt = t1 - l[0][0]; f.width = 1; }
    x.paire = p;
  }
  /** Se résout quand la première image est affichée et le son prêt, au plus tard après `max` millisecondes. */
  async pret(max = 5000) {
    const fin = performance.now() + max, visible = () => [...this.videos].filter(([id]) => this.visibles.has(id)).every(([, x]) => x.tex && !x.el.seeking && x.el.readyState >= 3);
    this.preparer(); while (performance.now() < fin && !visible()) await dodo(40);
    await Promise.race([this.prep?.buf, dodo(Math.max(0, fin - performance.now()))]);
  }
  secours(x, m, s) {
    const v = m.vignettes, i = v && Math.min(Math.round(m.duree / v.pas) - 1, Math.floor(s / v.pas)); if (!v?.liste[i]) return null;
    x.sec ??= {}; if (x.sec.i !== i || x.sec.media !== m.id) { x.sec.tex = this.moteur.envoyer(x.sec.tex, v.liste[i]); Object.assign(x.sec, { i, media: m.id, l: v.l, h: v.h, version: ++this.compte, basse: true }); } // basse : trop petite pour le réseau de netteté, qui en ferait des traits hachés
    return x.sec;
  }
  /** En pause : va à l'image demandée. On compare à la dernière demande, car l'appareil arrondit la position obtenue. */
  chercher(x, s) {
    const v = x.el; if (v.readyState < 1 || v.seeking) return;
    if (x.demande === undefined && Math.abs(v.currentTime - s) < 0.02) x.demande = s;
    if (x.demande !== undefined && Math.abs(x.demande - s) <= 0.004) return;
    x.demande = s; x.depuis = performance.now(); v.currentTime = s; clearTimeout(x.garde2); x.garde2 = setTimeout(() => { if (v.seeking && v.braise === x && !this.joue) this.auChangement(); }, 600);
  }
  /** En lecture : garde la vidéo calée sur l'horloge, en ajustant un peu sa vitesse, en sautant seulement si elle est loin. */
  suivre(x, fin) {
    const v = x.el, ici = performance.now(), vitesse = borner(x.vitesse, 0.0625, 16); x.demande = undefined;
    if (v.readyState < 1 || (v.ended && x.voulu > fin - 0.3)) return;
    if (v.paused && !v.seeking && Math.abs(v.currentTime - x.voulu) > 0.3) v.currentTime = x.voulu; // clip repris ailleurs
    if (v.paused && ici - (x.essai ?? -1e9) > 400) { x.essai = ici; x.depart = v.currentTime; v.play().then(() => { x.refus = false; }, (e) => { if (e.name === 'NotAllowedError') x.refus = true; }); }
    if (x.refus) { if (!v.seeking && Math.abs(v.currentTime - x.voulu) > 0.03) v.currentTime = x.voulu; return; } // lecture interdite (économie d'énergie) : image par image
    if (v.seeking && x.saut && ici - x.saut > 2500 && ici - (x.relance ?? -1e9) > 4000) { x.relance = x.ouvert = ici; x.demande = undefined; v.src = x.url ?? adresse(medias.get(x.media)); v.load(); v.currentTime = x.voulu; x.essai = undefined; return; } // saut qui ne finit jamais : on rouvre la vidéo
    if (v.currentTime !== x.courant) { x.courant = v.currentTime; x.frais = ici; } else if (ici - x.frais < 1500) return; // Safari ne rafraîchit pas toujours la position : on n'agit que sur une position fraîche
    if (v.seeking || v.readyState < 2 || this.attente !== null) return;
    const ecart = x.voulu - v.currentTime, loin = Math.abs(ecart);
    if (loin > Math.max(0.6, vitesse * 0.4) && ici - (x.saut ?? -1e9) > 900) { x.saut = x.depuis = ici; this.bilan.sauts++; v.currentTime = Math.min(fin, x.voulu + vitesse * (x.latence ?? 0.15)); return; } // vise un peu devant : le saut prend du temps
    if (ici - (x.reglage ?? -1e9) > 350) { const avant = x.corrige; x.corrige = loin > (x.corrige ? 0.04 : 0.13); if (avant !== x.corrige) x.reglage = ici; }
    const r = borner(vitesse * (x.corrige ? 1 + Math.sign(ecart) * (loin > 0.3 ? 0.25 : 0.1) : 1), 0.0625, 16);
    if (Math.abs(v.playbackRate - r) > 0.005) { this.bilan.vitesses++; try { v.playbackRate = r; } catch {} }
  }
  masque(clip, x, source, s) { // s : instant de l'image dans le fichier (« image » pour une photo)
    const cle = `${s}|${clip.decoupe ?? ''}`;
    if (x.cleMasque !== cle) {
      const toile = (clip.decoupe && masqueDecoupe(clip, Number(s) || 0)) || masquePersonne(source, () => this.auChangement());
      if (!toile) return null;
      x.texMasque = this.moteur.envoyer(x.texMasque, toile); x.cleMasque = cle;
    }
    return x.texMasque;
  }

  // ---------- Lecteurs vidéo ----------
  /** Lecteur d'un clip. Reprend si possible un lecteur déjà ouvert sur le même fichier : les coupes passent sans à-coup. */
  video(clip, m, s) {
    let x = this.videos.get(clip.id);
    if (x && x.media !== m.id) { this.oublier(clip.id); x = null; }
    const src = this.source(clip, m); if (x) { if (x.source !== src.cle) this.changer(x, src, m); else x.change = 0; return x; }
    let proche; const dispo = (id) => !this.visibles.has(id) && !(this.videos.get(id).garde > performance.now());
    for (const [id, y] of this.videos) if (y.source === src.cle && dispo(id) && (!proche || Math.abs(y.el.currentTime - s) < Math.abs(proche[1].el.currentTime - s))) proche = [id, y];
    if (proche && (this.videos.size >= GARDES || Math.abs(proche[1].el.currentTime - s) < 0.5)) {
      this.videos.delete(proche[0]); x = proche[1]; x.demande = undefined; this.videos.set(clip.id, x); return x;
    }
    while (this.videos.size >= GARDES) {
      const vieux = [...this.videos].filter(([id]) => dispo(id)).sort((a, b) => a[1].vu - b[1].vu)[0]; if (!vieux) break;
      this.oublier(vieux[0]);
    }
    const el = this.libres.pop() ?? this.creer(), ici = performance.now();
    x = el.braise = { el, media: m.id, source: src.cle, url: src.url, copie: !!src.url, vu: ici, ouvert: ici, voulu: s, image: NaN, pannes: 0 };
    el.src = src.url ?? adresse(m); el.load(); this.videos.set(clip.id, x); this.suivreImages(el);
    return x;
  }
  /** Fichier à lire pour ce clip : la copie où son style est déjà calculé, si elle existe, sinon la vidéo elle-même. */
  source(clip, m) { return (this.copies?.() && copiePour(clip, m, this.p)) || { cle: m.id, url: null }; }
  /** Passe d'un fichier à l'autre : jamais en pleine lecture, sauf si le style vient de changer. À l'arrêt, un court délai laisse passer « avant / après ». */
  changer(x, src, m) {
    const ici = performance.now(); if (this.joue ? !x.copie : x.copie && ici - (x.change ||= ici) < 700) { if (!this.joue) { clearTimeout(x.garde3); x.garde3 = setTimeout(this.auChangement, 720); } return; }
    Object.assign(x, { source: src.cle, url: src.url, copie: !!src.url, change: 0, demande: undefined, tenue: undefined, temps: NaN, ouvert: ici, essai: undefined, pannes: 0 }); x.el.src = src.url ?? adresse(m); x.el.load();
  }
  /** Les éléments <video> resservent : sur iPhone, seuls ceux touchés par un appui sur Lire ont le droit de démarrer. */
  creer() {
    const el = document.createElement('video'); Object.assign(el, { muted: true, defaultMuted: true, playsInline: true, preload: 'auto', disableRemotePlayback: true }); el.setAttribute('playsinline', ''); el.setAttribute('muted', ''); el.tabIndex = -1; el.setAttribute('aria-hidden', 'true');
    document.querySelector('#lecteurs')?.append(el); // Safari bloque ou ralentit une vidéo qui n'est pas posée dans la page
    const pret = () => {
      const x = el.braise; if (!x) return; x.temps = NaN;
      if (x.depuis) { x.latence = borner(((x.latence ?? 0.15) + (performance.now() - x.depuis) / 1000) / 2, 0.02, 0.8); x.depuis = 0; }
      if (!this.joue && x.voulu !== undefined) this.chercher(x, x.voulu);
      this.auChangement();
      // Safari annonce la fin du saut un peu avant que l'image soit disponible
      el.requestVideoFrameCallback?.(() => { x.temps = NaN; if (!this.joue) this.auChangement(); });
    };
    el.addEventListener('loadedmetadata', pret); el.addEventListener('loadeddata', pret); el.addEventListener('seeked', pret);
    el.addEventListener('error', () => el.braise && el.error && this.reparer(el.braise));
    return el;
  }
  /** Note l'instant exact de chaque image montrée par l'élément vidéo. */
  suivreImages(el) {
    if (el.suivi || !el.requestVideoFrameCallback) return; el.suivi = true;
    const tic = (_, i) => { if (el.braise) { el.braise.precis = i.mediaTime; el.braise.precisVu = performance.now(); } el.requestVideoFrameCallback(tic); }; el.requestVideoFrameCallback(tic);
  }
  /** iOS peut perdre l'accès au fichier quand l'appli passe en arrière-plan : on le rouvre. */
  async reparer(x) {
    const m = medias.get(x.media), { el } = x; if (!m || x.repare) return;
    if (x.copie) { // copie du style illisible : on la rouvre ; si rien n'y fait, on revient à la vidéo
      x.repare = true; x.ouvert = performance.now(); const { source } = x, url = await rouvrirCopie(m, source, ++x.pannes).catch(() => null); x.repare = false; if (el.braise !== x || x.source !== source) return;
      Object.assign(x, { source: url ? source : m.id, url, copie: !!url, pannes: url ? x.pannes : 0, ouvert: performance.now(), demande: undefined, essai: undefined, temps: NaN }); el.src = url ?? adresse(m); el.load(); return this.auChangement();
    }
    x.repare = true; x.ouvert = performance.now();
    if (++x.pannes > 4) { if (x.pannes === 5) this.auProbleme(m); x.repare = false; return; }
    await dodo(120 * x.pannes);
    try { if (x.pannes > 1) { await relire(m); m.legere = null; } else { m.url = URL.createObjectURL(m.fichier); m.urlLegere = null; } } // la version légère est abandonnée si elle pose problème
    catch (e) { console.warn('Relecture du fichier', e); }
    x.repare = false; x.ouvert = performance.now(); x.demande = undefined;
    if (el.braise === x) { el.src = adresse(m); el.load(); if (this.joue) x.essai = undefined; }
  }
  oublier(id) {
    const x = this.videos.get(id); if (!x) return; const { el } = x, gl = this.moteur.gl;
    clearTimeout(x.minuteur); clearTimeout(x.garde3); this.videos.delete(id); el.braise = null; el.pause(); el.removeAttribute('src'); el.load(); this.libres.push(el);
    for (const t of [x.tex, x.texMasque, x.sec?.tex, x.texAvant, x.paire?.tex, x.pleine?.tex]) if (t) gl.deleteTexture(t);
  }
  /** Ouvre d'avance les clips qui arrivent et arrête ceux qui ne sont plus à l'écran. */
  entretenir() {
    const { t, p } = this, ici = performance.now();
    if (this.joue) [p.principale, p.calques].forEach((piste, n) => piste.forEach((c, i) => {
      const m = medias.get(c.media), avant = n ? null : piste[i - 1], d = c.debut - (avant?.transition ? avant.transition.duree / 2 : 0);
      if (m?.genre !== 'video' || d <= t || d > t + 3 || this.videos.has(c.id)) return;
      if (avant && !avant.transition && avant.media === c.media && Math.abs(avant.a - c.de) < 0.05 && this.source(avant, m).cle === this.source(c, m).cle) return; // simple coupe : le même lecteur continue
      const s = borner(tempsSource(c, d - c.debut), 0, m.duree), x = this.video(c, m, s); x.voulu = s; x.vu = ici; x.garde = ici + 5000; this.chercher(x, s);
    }));
    for (const [id, x] of this.videos) if (!this.visibles.has(id) && !x.el.paused) x.el.pause();
  }
  toutOublier() { this.pause(); for (const id of [...this.videos.keys()]) this.oublier(id); for (const x of this.images.values()) this.moteur.gl.deleteTexture(x.tex); this.images.clear(); this.prep = null; for (const z of [...(this.puits?.values() ?? []), ...(this.originaux?.values() ?? [])]) z.e.dispose(); this.puits = this.originaux = null; }
  /** Après une perte de la puce graphique : toutes les images sont à renvoyer. */
  changerMoteur(moteur) { this.moteur = moteur; this.images.clear(); for (const x of this.videos.values()) Object.assign(x, { tex: null, texMasque: null, masque: null, cleMasque: null, tenue: undefined, sec: null, image: NaN, temps: NaN, texAvant: null, exact: undefined, paire: null, voisin: null, pleine: null, attendue: undefined }); this.auChangement(); }
  /** Au retour dans l'appli : redemande les images, Safari les a parfois vidées. */
  reveiller() { for (const x of this.videos.values()) { Object.assign(x, { demande: undefined, temps: NaN }); if (!x.enRoute && x.pleine?.s !== x.attendue) x.attendue = undefined; } this.auChangement(); }
  /** encore : la même image est déjà à l'écran, on ne la redessine que si quelque chose y a changé. Renvoie vrai si un dessin a été fait. */
  dessiner(encore = false) {
    if (!this.p || this.moteur.gl.isContextLost()) return false;
    const t = Math.min(this.t, Math.max(0, dureeProjet(this.p) - 0.001)), m = principaleA(this.p, t);
    this.numero++; this.visibles = new Set([m?.a.id, m?.b?.id, ...this.p.calques.filter((c) => t >= c.debut && t < finClip(c)).map((c) => c.id)].filter(Boolean));
    let images = this.fournir; if (encore) {
      const vues = new Map(), ici = performance.now(); images = (c, u) => { if (!vues.has(c.id)) vues.set(c.id, this.fournir(c, u)); return vues.get(c.id); };
      const { l, h, finesse, direct } = this.moteur, e = empreinte(this.p, t, images), vue = e && `${this.version}|${l}|${h}|${finesse}|${direct}|${e}`; if (vue && vue === this.vue && ici - this.vueA < 500) return false; this.vue = vue; this.vueA = ici;
    } else this.vue = null;
    this.moteur.rendre(this.p, t, images); return true;
  }

  // ---------- Lecture ----------
  /** À appeler directement dans l'appui : c'est ce qui autorise le son et la vidéo sur iPhone. */
  jouer() {
    const fin = dureeProjet(this.p); if (this.joue || !fin) return;
    if (this.t >= fin - 0.03) this.t = 0;
    if (this.ctxMort) { this.ctx?.close().catch(() => {}); this.ctx = null; this.ctxMort = false; }
    try {
      if (navigator.audioSession) navigator.audioSession.type = 'playback'; // sinon l'interrupteur silencieux de l'iPhone coupe le son
      this.ctx ??= new AudioContext({ sampleRate: CADENCE, latencyHint: 'playback' });
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch (e) { console.warn('Son indisponible', e); this.ctx = null; }
    this.joue = true; this.attente = performance.now(); this.bilan = { debut: this.attente, sauts: 0, vitesses: 0, images: 0 }; for (const x of this.videos.values()) { x.essai = undefined; x.refus = false; }
    this.hp ??= [new Audio(), new Audio()]; for (const a of this.hp) a.load(); // l'appui les autorise à jouer plus tard, si le son principal est en panne
    while (this.libres.length < 2) this.libres.push(this.creer());
    for (const el of this.libres) el.load(); // autorise aussi les lecteurs des clips suivants
    this.dessiner(); this.relancerSon(); this.auDepart?.();
  }
  /** Vrai quand les vidéos à l'écran avancent vraiment. */
  parti(ici) {
    const l = [...this.videos.values()].filter((x) => x.numero === this.numero && !x.fige), depuis = ici - this.attente;
    if (depuis > 2500) return true;
    if (!l.every((x) => x.refus || (!x.el.paused && !x.el.seeking && x.el.readyState >= 3 && x.el.currentTime !== x.depart))) return false;
    const x = l[0]; if (x && !x.refus) this.t += borner((x.el.currentTime - x.voulu) / Math.max(0.1, x.vitesse), 0, 1.5); // part de l'image déjà atteinte
    return true;
  }
  /** Lecteur du clip principal, s'il montre vraiment la vidéo. */
  get pilote() { for (const x of this.videos.values()) if (x.numero === this.numero && x.clip && !x.fige && !x.refus && x.tex && this.p.principale.includes(x.clip)) return x; return null; }
  /** Images par seconde de la vidéo la plus rapide à l'écran. */
  get cadence() { let n = 30; for (const x of this.videos.values()) if (x.numero === this.numero) n = Math.max(n, medias.get(x.media)?.ips ?? 30); return n; }
  /** À appeler à chaque image pendant la lecture ; renvoie false quand le montage est fini. */
  avancer() {
    const ici = performance.now();
    if (this.attente !== null) { if (!this.parti(ici)) return true; this.attente = null; this.horloge = ici; Object.assign(this.bilan, { depart: ici, t: this.t, precis: this.pilote?.precis }); }
    this.bilan.images++;
    const passe = (ici - this.horloge) / 1000, dt = Math.min(0.5, passe); let t = this.t + dt, glisse = 0; this.horloge = ici;
    if (this.origine !== undefined) {
      const c = this.ctx.currentTime; if (c !== this.dernierSon) { this.dernierSon = c; this.sonVu = ici; }
      if (this.ctx.state === 'running' && ici - this.sonVu < 250) { const e = c - this.origine - this.latence - t; if (e > 0.25 && passe > 0.3) t += e; else if (Math.abs(e) <= 0.25) glisse = borner(e * 0.15, -0.02 * dt, 0.02 * dt); else this.relancerSon(); } // le son dérive : c'est lui qu'on recale
      else if (ici - this.sonVu > 700) this.relancerSon(); // son interrompu (appel, autre appli) : la vidéo continue, le son reviendra
    }
    const x = this.pilote, v = x?.el; if (v && !v.paused && !v.seeking && x.vitesse > 0.05 && v.currentTime !== x.vuA) { x.vuA = v.currentTime; const e = x.instant + (v.currentTime - x.voulu) / x.vitesse - this.t; if (Math.abs(e) < 0.5) x.glisse = e; }
    if (x?.glisse) { const g = borner(x.glisse * 0.1, -0.025 * dt, 0.025 * dt); glisse += g; x.glisse = Math.abs(x.glisse) < 0.004 ? 0 : x.glisse - g; }
    this.t = Math.max(this.t, t + borner(glisse, -0.025 * dt, 0.025 * dt));
    const fin = dureeProjet(this.p);
    if (this.t >= fin) { this.t = fin; this.pause(); return false; }
    return true;
  }
  pause() {
    if (!this.joue) return;
    const x = this.pilote; if (x && this.t < dureeProjet(this.p) - 0.02 && Math.abs(x.image - x.voulu) < 1.5 * Math.max(1, x.vitesse)) this.t = borner(x.instant + (x.image - x.voulu) / Math.max(0.05, x.vitesse), x.clip.debut, finClip(x.clip) - 0.01); // on s'arrête sur l'image qu'on voit
    for (const y of this.videos.values()) y.tenue = y.numero === this.numero && y.tex && y.clip && !y.fige && Math.abs(y.image - y.voulu) < 0.5 ? borner(tempsSource(y.clip, this.t - y.clip.debut), 0, y.fin) : undefined;
    const b = this.bilan, s = (performance.now() - b.depart) / 1000; if (s > 1.5) this.dernierBilan = `compteur ${Math.round(((this.t - b.t) / s) * 100)} %, vidéo ${x?.precis > b.precis ? Math.round(((x.precis - b.precis) / s / Math.max(0.05, x.vitesse)) * 100) : '?'} %, départ ${Math.round(b.depart - b.debut)} ms, ${Math.round(b.images / s)} images par seconde, ${b.vitesses} changements de vitesse, ${b.sauts} sauts, son ${this.fige ? 'de secours' : this.origine === undefined ? 'absent' : 'normal'}`;
    this.joue = false; this.attente = null; this.couperSon(); this.ctx?.suspend().catch(() => {}); // un son laissé en marche se fige quand on passe par une autre appli
    for (const x of this.videos.values()) { x.el.pause(); x.demande = undefined; }
  }

  // ---------- Son ----------
  morceau(a, b) { return melanger(this.p, a, b).catch((e) => { console.warn('Son', e); return new AudioBuffer({ length: Math.round((b - a) * CADENCE), sampleRate: CADENCE, numberOfChannels: 2 }); }); }
  /** Mélange d'avance le son qui suit la tête de lecture, pour qu'il parte avec l'image. */
  preparer() {
    if (this.joue || !this.p) return; const fin = dureeProjet(this.p), t = this.t >= fin - 0.03 ? 0 : this.t;
    if (!fin || (this.prep?.t === t && this.prep.version === this.version)) return;
    this.prep = { t, version: this.version, buf: this.morceau(t, t + 0.8) };
  }
  couperSon() {
    this.jeton = null; this.origine = undefined; this.gain?.disconnect();
    for (const s of this.sources ?? []) { try { s.stop(); } catch {} } this.sources = null; for (const a of this.hp ?? []) a.pause();
  }
  /** L'horloge du son avance-t-elle vraiment ? Safari annonce parfois « running » avec un son figé (bug WebKit 263627). */
  async tourne(ctx) { const c = ctx.currentTime, fin = performance.now() + 400; while (performance.now() < fin) { if (ctx.currentTime !== c) return true; await dodo(15); } return false; }
  /** Son de secours : deux lecteurs ordinaires se relaient, par morceaux calculés d'avance. */
  async sonDeSecours(jeton) {
    const vivant = () => this.jeton === jeton && this.joue, fin = dureeProjet(this.p);
    const charger = async (a, d, dur) => { const f = Math.min(fin, d + dur), url = URL.createObjectURL(new Blob([wav(await this.morceau(d, f))], { type: 'audio/wav' })); if (a.src) URL.revokeObjectURL(a.src); a.src = url; a.load(); return { a, d, f }; };
    let n = 0, pret = charger(this.hp[0], this.t + 0.3, 4);
    while (pret && vivant()) {
      const { a, d, f } = await pret; if (!vivant()) return; pret = f < fin - 0.05 ? charger(this.hp[++n % 2], f, 12) : null;
      if (this.t < d) await dodo((d - this.t) * 1000); if (!vivant()) return;
      const caler = () => { const e = this.t - d - a.currentTime; if (Math.abs(e) > 0.08 && !a.seeking) a.currentTime = borner(this.t - d, 0, f - d); }; caler(); await a.play().catch((e) => console.warn('Son de secours', e));
      for (let k = 0; vivant() && this.t < f - 0.01; k++) { await dodo(Math.min(400, Math.max(5, (f - this.t) * 1000))); if (k % 5 === 0 && this.t < f - 0.5) caler(); }
    }
  }
  relancerSon() { this.couperSon(); if (this.ctx) this.sonoriser(this.jeton = {}).catch((e) => console.warn('Son', e)); }
  planifier(buf, quand) {
    const s = this.ctx.createBufferSource(), ici = this.ctx.currentTime; if (ici - quand >= buf.duration) return;
    s.buffer = buf; s.connect(this.gain); this.sources.add(s); s.onended = () => this.sources?.delete(s);
    if (quand >= ici) s.start(quand); else s.start(0, ici - quand);
  }
  async sonoriser(jeton) {
    const { ctx } = this, vivant = () => this.jeton === jeton, fin = dureeProjet(this.p), pret = this.prep?.t === this.t && this.prep.version === this.version ? this.prep.buf : null;
    let t = this.t, buf = await (pret ?? this.morceau(t, t + 0.8)), suite = t + 0.8;
    for (let n = 0; vivant() && (this.attente !== null || ctx.state !== 'running'); n++) {
      if (n % 25 === 24 && ctx.state !== 'running') { ctx.resume().catch(() => {}); if (n > 60) this.ctxMort = true; } // un nouveau moteur audio sera créé au prochain appui
      await dodo(20);
    }
    if (!vivant()) return; const bon = await this.tourne(ctx); if (!vivant()) return;
    if (!bon) { if (this.fige) this.ctxMort = true; this.fige = true; return this.sonDeSecours(jeton); } // la prochaine pause l'arrête et la prochaine lecture le relance ; s'il reste figé, on en crée un neuf
    this.ctxMort = this.fige = false; this.sources = new Set(); this.gain = ctx.createGain(); this.gain.connect(ctx.destination);
    const ici = this.t + (performance.now() - this.horloge) / 1000; this.latence = borner(ctx.outputLatency || 0, 0, 0.5);
    this.sonVu = performance.now(); this.dernierSon = ctx.currentTime; this.origine = ctx.currentTime - this.latence - ici;
    this.planifier(buf, this.origine + t); t = suite;
    while (vivant() && t < fin) {
      if (t - this.t > 2.5) { await dodo(80); continue; }
      if (t < this.t) t = this.t + 0.3; // appareil trop lent : on saute au présent plutôt que de rester en retard
      buf = await this.morceau(t, t + 1); if (!vivant()) return;
      this.planifier(buf, this.origine + t); t += 1;
    }
  }
}
