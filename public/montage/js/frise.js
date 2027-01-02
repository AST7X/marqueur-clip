// La frise : pistes, clips, défilement, zoom, glisser et raccourcir.
import { STICKERS } from './stickers.js';
import { h, icone } from './ui.js';
import { medias, apercus } from './medias.js';
import * as P from './projet.js';
import { killsDe } from './kills-donnees.js';

// Une teinte par type de contenu, sourde pour laisser la place aux images. Le fond en est tiré en CSS.
export const COULEURS = { video: '#d8c7b0', image: '#d8c7b0', calque: '#8cc0e4', calques: '#8cc0e4', autocollant: '#8cc0e4', texte: '#b9adf2', effet: '#ee9db0', son: '#8fd0a6' };
const HAUT = { principale: 64, calques: 40, texte: 30, effet: 30, son: 44 };

/** Met ces enfants dans cet ordre, sans toucher à ceux qui y sont déjà : un clip qu'on déplace dans la page perdrait le doigt posé dessus. */
function poserEnfants(boite, l) { const garde = new Set(l); for (const e of [...boite.childNodes]) if (!garde.has(e)) e.remove(); l.forEach((e, i) => { if (boite.childNodes[i] !== e) boite.insertBefore(e, boite.childNodes[i] ?? null); }); }

export class Frise {
  constructor(app) {
    this.app = app; this.zoom = 70; this.attendu = 0; this.elements = new Map(); this.rangees = new Map();
    this.boite = document.querySelector('#frise'); this.fond = document.querySelector('#pistes'); this.regle = document.querySelector('#regle');
    this.boite.addEventListener('scroll', () => this.defile());
    const stop = () => app.pause(); this.boite.addEventListener('wheel', (e) => {
      stop();
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomerBientot((this.zoomVoulu ?? this.zoom) * Math.exp(-e.deltaY * 0.01)); }
      else if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && this.boite.scrollHeight <= this.boite.clientHeight + 2) { e.preventDefault(); this.boite.scrollLeft += e.deltaY; }
    }, { passive: false });
    this.boite.addEventListener('pointerdown', (e) => { stop(); this.vide(e); });
    // Pincer pour zoomer
    let ecart = 0, z0;
    this.boite.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { ecart = Math.abs(e.touches[0].clientX - e.touches[1].clientX) || 1; z0 = this.zoom; } }, { passive: true });
    this.boite.addEventListener('touchmove', (e) => { if (e.touches.length === 2 && ecart) { if (e.cancelable) e.preventDefault(); this.zoomerBientot(z0 * Math.abs(e.touches[0].clientX - e.touches[1].clientX) / ecart); } }, { passive: false });
    new ResizeObserver(() => { if (this.p) { this.dessiner(); this.placer(); } }).observe(this.boite);
  }
  get p() { return this.app.p; }
  get marge() { return this.boite.clientWidth / 2; }
  zoomer(z) { this.zoomVoulu = undefined; this.zoom = P.borner(z, 4, 400); this.dessiner(); this.placer(); }
  /** Zoom au doigt : une seule mise à jour par image affichée. */
  zoomerBientot(z) { const prevu = this.zoomVoulu !== undefined; this.zoomVoulu = P.borner(z, 4, 400); if (!prevu) requestAnimationFrame(() => { if (this.zoomVoulu !== undefined && this.p) this.zoomer(this.zoomVoulu); }); }
  toutVoir() { this.zoomer((this.boite.clientWidth * 0.8) / Math.max(1, P.dureeProjet(this.p))); }
  /** Cale le défilement sur l'instant courant. */
  placer() {
    const x = this.app.t * this.zoom; this.attendu = Math.round(x); this.boite.scrollLeft = this.attendu; this.decaler(this.attendu - x);
  }
  /** Le défilement ne connaît que des points entiers : la fraction qui manque passe par un décalage, pour que la frise glisse sans à-coups. */
  decaler(x) { const k = this.fond.clientWidth > 9000 ? 0 : Math.round(x * 3) / 3 || 0; if (k !== this.decalage) { this.decalage = k; this.fond.style.transform = k ? `translate3d(${k}px,0,0)` : ''; } }
  defile() {
    this.peindreBientot(false); const x = this.boite.scrollLeft;
    if (Math.abs(x - this.attendu) <= 1.5 || !this.p) return;
    this.attendu = x; this.decaler(0); if (this.tenu) return; // on tire un clip : la frise suit le doigt, la tête de lecture se cale à la fin
    this.app.pause(); this.app.aller(x / this.zoom, false);
  }
  /** Clic dans le vide : la tête de lecture vient là, la sélection s'enlève. */
  vide(e) {
    if (e.target.closest('.clip,.jonction,button')) return;
    const x0 = e.clientX, s0 = this.boite.scrollLeft;
    const fin = (f) => { removeEventListener('pointerup', fin); removeEventListener('pointercancel', annule); if (Math.abs(f.clientX - x0) < 5 && Math.abs(this.boite.scrollLeft - s0) < 5) { this.app.selectionner(null); this.app.aller(this.tempsA(f.clientX)); } };
    const annule = () => removeEventListener('pointerup', fin);
    addEventListener('pointerup', fin); addEventListener('pointercancel', annule, { once: true });
  }
  tempsA(x) { const r = this.boite.getBoundingClientRect(); return Math.max(0, (x - r.left + this.boite.scrollLeft - this.marge) / this.zoom); }

  dessiner() {
    const p = this.p; if (!p) return; if (this.projet !== p.id) { this.projet = p.id; this.elements.clear(); this.rangees.clear(); this.fond.replaceChildren(); }
    const total = P.dureeProjet(p), marge = this.marge, vus = new Set(), avant = this.glisser && new Map([...this.elements].map(([id, x]) => [id, x.gauche])); this.glisser = false; this.vus = vus; this.large = marge;
    this.fond.style.width = `${total * this.zoom + marge * 2}px`;
    this.fond.style.setProperty('--marge', `${marge}px`);
    const rangees = [], groupe = (clips, genre, ic, nom) => {
      const { place, nombre } = P.lignes(clips);
      for (let l = 0; l < nombre; l++) {
        rangees.push(this.rangee(`${genre}-${l}`, () => h(`div.rangee.r-${genre}`, { style: `height:${HAUT[genre]}px` }, h('span.nom-piste', { title: nom, style: `--c:${COULEURS[genre] ?? COULEURS.video}` }, icone(ic))), clips.filter((c) => place.get(c.id) === l).map((c) => this.clip(c, HAUT[genre]))));
      }
    };
    groupe(p.calques.filter((c) => c.genre === 'texte'), 'texte', 'texte', 'Textes');
    groupe(p.calques.filter((c) => c.genre === 'effet'), 'effet', 'effets', 'Effets sur toute l’image');
    groupe(p.calques.filter((c) => c.genre !== 'texte' && c.genre !== 'effet'), 'calques', 'calque', 'Images par-dessus');
    const m = [];
    p.principale.forEach((c, i) => {
      m.push(this.clip(c, HAUT.principale));
      // Masqué autour du clip choisi, pour laisser ses poignées accessibles
      if (i < p.principale.length - 1 && ![c.id, p.principale[i + 1].id].includes(this.app.sel)) m.push(h(`button.jonction${c.transition ? '.pleine' : ''}`, { type: 'button', title: 'Transition', 'aria-label': `Transition après le clip ${i + 1}`, style: `left:${this.marge + P.finClip(c) * this.zoom}px`, onclick: () => { this.app.selectionner(c.id); this.app.aller(P.finClip(c)); this.app.panneau('transition'); } }, icone(c.transition ? 'transition' : 'plus')));
    });
    m.push(h('button.ajout', { type: 'button', 'aria-label': 'Ajouter une vidéo', style: `left:${this.marge + (p.principale.at(-1) ? P.finClip(p.principale.at(-1)) : 0) * this.zoom + 12}px`, onclick: () => this.app.importer('principale') }, icone('plus'), h('span', {}, 'Ajouter')));
    rangees.push(this.rangee('principale', () => h('div.rangee.r-principale', { style: `height:${HAUT.principale}px` }, h('span.nom-piste', { title: 'Vidéo principale', style: `--c:${COULEURS.video}` }, icone('film'))), m));
    groupe(p.sons, 'son', 'musique', 'Sons');
    poserEnfants(this.fond, rangees); for (const id of [...this.elements.keys()]) if (!vus.has(id)) this.elements.delete(id);
    if (avant && !matchMedia('(prefers-reduced-motion: reduce)').matches) for (const [id, x] of this.elements) { const g = avant.get(id), d = g - x.gauche; if (g === undefined) x.e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); else if (Math.abs(d) > 1 && Math.abs(d) < 4000) x.e.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
    this.peindre();
  }
  /** Rangée gardée d'une fois sur l'autre : seuls les clips qui changent sont refaits. */
  rangee(cle, creer, enfants) { let r = this.rangees.get(cle); if (!r) this.rangees.set(cle, r = creer()); poserEnfants(r, [r.firstChild, ...enfants]); return r; }
  clip(c, haut) {
    const m = medias.get(c.media), genre = c.genre === 'video' || c.genre === 'image' ? (P.pisteDe(this.p, c.id) === 'calques' ? 'calque' : 'video') : c.genre, choisi = this.app.sel === c.id;
    const nom = c.sticker ? c.texte?.replaceAll('\n', ' ') || STICKERS.get(c.sticker)?.nom || 'Sticker' : c.genre === 'texte' || c.genre === 'autocollant' ? c.texte : c.genre === 'effet' ? c.nom : m?.nom ?? '';
    const marques = [c.vitesse !== 1 && `${String(+c.vitesse.toFixed(2)).replace('.', ',')}×`, c.courbe && (c.courbeRythme ? 'rythme' : 'courbe'), c.detourage && 'détouré', c.stab > 0 && 'stable', c.flouMouv && 'flou de mouvement', c.filtre && 'filtre', c.effets.length && c.genre !== 'effet' && 'effet', c.volume === 0 && m?.son && 'muet'].filter(Boolean);
    const ici = c.genre === 'video' && genre === 'video' ? killsDe(m, c.de, c.a) : [], cle = JSON.stringify([genre, nom, choisi, haut, marques, !!m, c.suivi || c.masque?.cles ? 1 : 0, c.suivi ? 0 : c.cles.map((k) => k.t), c.rythme ? [c.rythme, c.de, c.a, c.vitesse] : 0, c.cles.length || c.rythme ? this.zoom : 0, ici.map((k) => k.t), c.courbeKill ? c.courbe : 0]); this.vus.add(c.id);
    const connu = this.elements.get(c.id); if (connu?.cle === cle) { connu.c = c; connu.saut = 0; this.tailler(connu); return connu.e; }
    const x = { c, cle }, e = x.e = h(`div.clip${choisi ? '.choisi' : ''}`, { tabindex: '0', role: 'button', 'aria-pressed': String(choisi), 'data-id': c.id, style: `--c:${COULEURS[genre]}` });
    if (m) { const vieille = connu?.toile; e.append(x.toile = vieille ?? h('canvas')); if (vieille) x.peint = connu.peint; if (!m.vignettes && !m.ondes) apercus(m, () => { this.peindreBientot(); this.app.rendreBientot(); }); }
    if (genre !== 'video') e.append(h('span.titre', {}, c.suivi || c.masque?.cles ? icone('suivre') : null, nom));
    if (genre === 'video' && marques.length) e.append(h('span.marques', {}, marques.join(', ')));
    if (!c.suivi) for (const k of c.cles) e.append(h('i.cle', { style: `left:${k.t * this.zoom}px` }));
    for (const s of c.rythme ?? []) { if (s < c.de || s > c.a) continue; e.append(h(`i.temps${c.forts?.includes(s) ? '.fort' : ''}`, { style: `left:${((s - c.de) / c.vitesse) * this.zoom}px` })); }
    x.kills = ici.map((k) => { const i = h('i.kill', {}, icone('crane')); e.append(i); return { i, t: k.t }; });
    if (choisi) e.append(h('span.poignee.gauche', { 'data-bord': 'g' }), h('span.poignee.droite', { 'data-bord': 'd' }), x.duree = h('span.duree'));
    e.addEventListener('pointerdown', (ev) => this.saisir(ev, x.c, e));
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); this.app.selectionner(c.id); } });
    this.elements.set(c.id, x); this.tailler(x); return e;
  }
  /** Place et largeur d'un clip dans la frise. */
  tailler(x) {
    const { c, e } = x, d = P.dureeClip(c), g = this.large + (c.debut + (x.saut ?? 0)) * this.zoom, l = Math.max(6, d * this.zoom); if (g !== x.gauche) { x.gauche = g; e.style.left = `${g}px`; } if (l !== x.largeur) { x.largeur = l; e.style.width = `${l}px`; }
    if (d !== x.d) { x.d = d; e.setAttribute('aria-label', `${e.querySelector('.titre')?.textContent ?? medias.get(c.media)?.nom ?? ''}, ${P.duree(d)}`); if (x.duree) x.duree.textContent = `${d.toFixed(1).replace('.', ',')} s`; }
    for (const k of x.kills ?? []) { const p = P.tempsFrise(c, k.t) * this.zoom; if (p !== k.p) { k.p = p; k.i.style.left = `${p}px`; k.i.hidden = p < 0 || p > l + 1; } }
  }

  // ---------- Glisser ----------
  aimants(c) {
    const l = [0, this.app.t, ...(this.p.reperes ?? [])];
    for (const x of P.tousLesClips(this.p)) { if (x.id === c.id) continue; l.push(x.debut, P.finClip(x)); for (const s of x.rythme ?? []) if (s >= x.de && s <= x.a) l.push(x.debut + (s - x.de) / x.vitesse); }
    return l;
  }
  aimanter(t, liste) { let m = t, d = 8 / this.zoom; for (const a of liste) if (Math.abs(a - t) < d) { d = Math.abs(a - t); m = a; } return m; }
  saisir(ev, c, e) {
    if (ev.button) return;
    const { app } = this, choisi = app.sel === c.id, tactile = ev.pointerType !== 'mouse', bord = ev.target.dataset?.bord, x0 = ev.clientX, s0 = this.boite.scrollLeft;
    app.pause();
    const debutant = structuredClone(c), piste = P.pisteDe(this.p, c.id), aimants = this.aimants(c), m = medias.get(c.media), principale = piste === 'principale', debuts = new Map(this.p.principale.map((x) => [x, x.debut]));
    let bouge = false, cible = null, der = null, prevu = 0, vite = 0, ecart = 0;
    const suivre = () => {
      prevu = 0; if (!der) return; const r = this.boite.getBoundingClientRect(), x = der.clientX;
      // Près d'un bord de l'écran, la frise défile toute seule
      const pousse = x > r.right - 44 ? (x - r.right + 44) / 44 : x < r.left + 44 ? (x - r.left - 44) / 44 : 0; vite += (Math.max(-1.6, Math.min(1.6, pousse)) - vite) * 0.2; if (Math.abs(vite) > 0.02) { this.boite.scrollLeft += vite * 11; prevu = requestAnimationFrame(suivre); }
      const dx = ecart = x - x0 + this.boite.scrollLeft - s0, dt = dx / this.zoom;
      if (bord) {
        this.rogner(c, debutant, bord, dt, piste, aimants, m); const y = this.elements.get(c.id), saut = principale && bord === 'g' ? P.dureeClip(debutant) - P.dureeClip(c) : 0;
        if (principale) { let apres = false; for (const q of this.p.principale) { if (q === c) apres = true; q.debut = apres ? debuts.get(q) + (q === c ? 0 : P.dureeClip(c) - P.dureeClip(debutant)) : debuts.get(q); const z = this.elements.get(q.id); if (z) { z.saut = apres ? saut : 0; this.tailler(z); } } } // les clips d'après suivent tout de suite ; à gauche, c'est le bord droit qui reste en place
        else if (y) this.tailler(y); this.fond.style.width = `${Math.max(P.dureeProjet(this.p), P.finClip(c)) * this.zoom + this.marge * 2}px`; this.peindreBientot();
      } else if (principale) {
        e.style.transform = `translateX(${dx}px)`;
        const t = this.tempsA(x), autres = this.p.principale.filter((q) => q.id !== c.id);
        cible = autres.filter((q) => t > q.debut + P.dureeClip(q) / 2).length;
        const repere = this.repere ??= h('div.repere'); const avant = autres[cible - 1]; if (repere.parentNode !== e.parentNode) e.parentNode.append(repere);
        repere.style.left = `${this.marge + (avant ? P.finClip(avant) : 0) * this.zoom}px`; return;
      } else {
        const t = Math.max(0, debutant.debut + dt), d = P.dureeClip(c), a = this.aimanter(t, aimants), b = this.aimanter(t + d, aimants) - d;
        c.debut = Math.max(0, a !== t ? a : b); const y = this.elements.get(c.id); if (y) this.tailler(y);
      }
      app.rendreBientot();
    };
    const glisser = (f) => {
      if (!bouge) { if (Math.abs(f.clientX - x0) < 5) return; if (tactile && !choisi) return fin(f, true); bouge = this.tenu = true; e.classList.add('bouge'); if (!choisi) app.sel = c.id; }
      f.preventDefault?.(); der = f; prevu ||= requestAnimationFrame(suivre); // une mise à jour par image affichée, même si le doigt en envoie plus
    };
    const fin = (f, abandon) => {
      removeEventListener('pointermove', glisser); removeEventListener('pointerup', fin); removeEventListener('pointercancel', annuler);
      if (prevu) { cancelAnimationFrame(prevu); if (bouge && der) { vite = 0; suivre(); cancelAnimationFrame(prevu); } prevu = 0; } der = null; this.tenu = false; e.classList.remove('bouge');
      this.repere?.remove(); this.repere = null;
      if (abandon && !bouge) return;
      if (!bouge) { if (Math.abs(this.boite.scrollLeft - s0) < 5) app.selectionner(choisi && !bord ? null : c.id); return; }
      if (this.boite.scrollLeft !== s0) app.aller(this.boite.scrollLeft / this.zoom);
      if (cible !== null) { e.style.transform = ''; const y = this.elements.get(c.id); if (y) y.gauche += ecart; const l = this.p.principale; l.splice(l.indexOf(c), 1); l.splice(cible, 0, c); }
      app.change();
      app.selectionner(c.id);
    };
    const annuler = () => fin(null, true);
    addEventListener('pointermove', glisser, { passive: false }); addEventListener('pointerup', fin); addEventListener('pointercancel', annuler);
  }
  rogner(c, o, bord, dt, piste, aimants, m) {
    const temporel = m && m.genre !== 'image', mini = 0.1, d0 = P.dureeClip(o), v = (o.a - o.de) / d0;
    const origine = piste === 'principale' ? c.debut : o.debut;
    if (bord === 'd') {
      const cible = piste === 'principale' ? d0 + dt : this.aimanter(o.debut + d0 + dt, aimants) - o.debut;
      c.a = Math.max(o.de + mini * v, o.de + cible * v); if (temporel) c.a = Math.min(c.a, m.duree);
    } else {
      let dd = piste === 'principale' ? dt : this.aimanter(origine + dt, aimants) - origine;
      dd = Math.min(dd, d0 - mini);
      if (temporel) dd = Math.max(dd, -o.de / v);
      if (piste !== 'principale') { dd = Math.max(dd, -o.debut); c.debut = o.debut + dd; }
      if (temporel) c.de = o.de + dd * v; else c.a = o.a - dd * v;
      c.cles = o.cles.map((k) => ({ ...k, t: Math.max(0, k.t - dd) }));
      if (o.volumes?.length) c.volumes = o.volumes.map((q) => ({ ...q, t: Math.max(0, q.t - dd) }));
      if (o.masque?.cles) c.masque = { ...c.masque, cles: o.masque.cles.map((q) => ({ ...q, t: q.t - dd })) };
      if (o.mots) c.mots = o.mots.map((w) => ({ ...w, t0: w.t0 - dd, t1: w.t1 - dd }));
    }
  }

  // ---------- Vignettes, ondes et règle ----------
  /** tout : les clips ont changé. Sinon la frise a seulement défilé, et seuls ceux qui entrent à l'écran sont à peindre. */
  peindreBientot(tout = true) { this.tout ||= tout; if (!this.prevu) { this.prevu = true; requestAnimationFrame(() => { this.prevu = false; const t = this.tout; this.tout = false; this.peindre(t); }); } }
  peindre(tout = true) {
    const p = this.p; if (!p) return;
    const vue = this.boite.scrollLeft, large = this.boite.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
    for (const y of this.elements.values()) {
      const { e, c, gauche: x0, largeur: w, toile } = y, dg = Math.round(P.borner(vue + 30 - x0, 0, Math.max(0, w - 90))), dd = Math.round(P.borner(x0 + w - vue - large, 0, Math.max(0, w - 90)));
      // Le nom et la durée restent visibles quand le clip dépasse de l'écran, à côté de l'icône de la piste
      if (dg !== y.dg) { y.dg = dg; e.style.setProperty('--dg', `${dg}px`); } if (dd !== y.dd) { y.dd = dd; e.style.setProperty('--dd', `${dd}px`); }
      if (!toile) continue; const choisi = c.id === this.app.sel;
      // Une largeur d'écran d'avance de chaque côté ; on ne repeint que si on en sort ou si le clip change
      const m = medias.get(c.media), marge = large * 0.75, g = Math.max(0, Math.floor(vue - x0 - marge)), d = Math.min(w, Math.ceil(vue + large - x0 + marge));
      if (d <= g) { if (toile.width) toile.width = 0; y.peint = null; continue; }
      const dedans = y.peint && y.peint.g <= Math.max(0, vue - x0 - 40) && y.peint.d >= Math.min(w, vue + large - x0 + 40); if (!tout && dedans) continue;
      const cle = [this.zoom, w, c.de, c.a, c.vitesse, c.volume, c.media, m?.vignettes?.liste.length, m?.ondes?.version, JSON.stringify([c.courbe, c.volumes, choisi, c.fonduE, c.fonduS])].join('|');
      if (dedans && y.peint.cle === cle) continue;
      y.peint = { cle, g, d };
      const H = e.clientHeight, W = d - g;
      toile.style.left = `${g}px`; toile.style.width = `${W}px`; toile.width = Math.round(W * dpr); toile.height = Math.round(H * dpr);
      const x = toile.getContext('2d'); x.scale(dpr, dpr);
      const v = m?.vignettes, visuel = c.genre !== 'son' && v?.liste.length, ho = visuel ? (m.son && c.genre === 'video' && H > 50 ? 16 : 0) : H;
      if (visuel) {
        const hv = H - ho, lv = Math.max(8, (hv * v.l) / v.h);
        for (let i = Math.floor(g / lv); i * lv < d; i++) {
          const s = P.tempsSource(c, ((i + 0.5) * lv) / this.zoom), im = v.liste[P.borner(Math.floor(s / v.pas) || 0, 0, v.liste.length - 1)];
          if (im) x.drawImage(im, i * lv - g, 0, lv, hv);
        }
      }
      if (m?.ondes && ho) {
        const { parS, o } = m.ondes; x.fillStyle = COULEURS.son; if (visuel) { x.fillStyle = '#17130f'; x.fillRect(0, H - ho, W, ho); x.fillStyle = COULEURS.video; }
        for (let i = 0; i < W; i += 2) {
          const s = P.tempsSource(c, (g + i) / this.zoom), k = Math.floor(s * parS), n = Math.max(1, Math.floor((2 / this.zoom) * parS * c.vitesse)); let a = 0;
          for (let j = 0; j < Math.min(n, 60); j++) a = Math.max(a, o[k + j] ?? 0);
          const hh = Math.max(1, Math.min(1, a * P.volumeA(c, (g + i) / this.zoom)) * (ho - (visuel ? 3 : 18))); x.fillRect(i, H - hh - (visuel ? 0 : 2), 1.3, hh);
        }
      }
      // Volume : la ligne montre les points posés et les fondus
      if (m?.son && (c.volumes?.length || c.fonduE || c.fonduS)) {
        const n = P.dureeClip(c), y = (t) => H - 3 - Math.min(1, (P.volumeA({ ...c, volume: 1 }, t) / 1.5) * Math.min(1, c.fonduE ? t / c.fonduE : 1, c.fonduS ? (n - t) / c.fonduS : 1)) * (ho - 8);
        x.strokeStyle = '#fffaf4'; x.lineWidth = 1.5; x.beginPath(); for (let i = 0; i <= W; i += 3) x.lineTo(i, y(P.borner((g + i) / this.zoom, 0, n))); x.stroke();
        x.fillStyle = '#ffb26b'; for (const q of c.volumes ?? []) { x.beginPath(); x.arc(q.t * this.zoom - g, y(q.t), 3.2, 0, 7); x.fill(); }
      }
    }
    // Règle
    const r = this.regle, x = r.getContext('2d'), rl = Math.round(large * dpr); if (r.width !== rl) { r.width = rl; r.height = 22 * dpr; } x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, large, 22);
    const pas = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * this.zoom >= 62) ?? 1200;
    x.font = '500 10.5px "Mona Sans", sans-serif'; x.textBaseline = 'middle';
    for (let t = Math.max(0, Math.floor((vue - this.marge) / this.zoom / pas) * pas); ; t += pas) {
      const px = this.marge + t * this.zoom - vue; if (px > large) break;
      x.fillStyle = '#a79d92'; x.fillText(pas < 1 ? `${t.toFixed(pas < 0.5 && pas !== 0.1 ? 2 : 1).replace('.', ',')} s` : P.duree(t), px + 5, 8);
      x.fillStyle = '#4a433c'; x.fillRect(px, 3, 1, 19); for (let i = 1; i < 5; i++) x.fillRect(px + (i * pas * this.zoom) / 5, 18, 1, 4);
    }
    x.fillStyle = '#ffb26b'; for (const t of p.reperes ?? []) { const px = this.marge + t * this.zoom - vue; if (px < -8 || px > large + 8) continue; x.beginPath(); x.moveTo(px - 5, 10); x.lineTo(px + 5, 10); x.lineTo(px + 5, 16); x.lineTo(px, 22); x.lineTo(px - 5, 16); x.fill(); }
  }
}
