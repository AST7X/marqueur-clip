// La frise : pistes, clips, défilement, zoom, glisser et raccourcir.
import { STICKERS } from './stickers.js';
import { h, icone } from './ui.js';
import { medias, apercus } from './medias.js';
import * as P from './projet.js';

// Une teinte par type de contenu, sourde pour laisser la place aux images. Le fond en est tiré en CSS.
export const COULEURS = { video: '#d8c7b0', image: '#d8c7b0', calque: '#8cc0e4', calques: '#8cc0e4', autocollant: '#8cc0e4', texte: '#b9adf2', effet: '#ee9db0', son: '#8fd0a6' };
const HAUT = { principale: 64, calques: 40, texte: 30, effet: 30, son: 44 };

export class Frise {
  constructor(app) {
    this.app = app; this.zoom = 70; this.attendu = 0;
    this.boite = document.querySelector('#frise'); this.fond = document.querySelector('#pistes'); this.regle = document.querySelector('#regle');
    this.boite.addEventListener('scroll', () => this.defile());
    const stop = () => app.pause(); this.boite.addEventListener('wheel', (e) => {
      stop();
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomer(this.zoom * Math.exp(-e.deltaY * 0.01)); }
      else if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && this.boite.scrollHeight <= this.boite.clientHeight + 2) { e.preventDefault(); this.boite.scrollLeft += e.deltaY; }
    }, { passive: false });
    this.boite.addEventListener('pointerdown', (e) => { stop(); this.vide(e); });
    // Pincer pour zoomer
    let ecart = 0, z0;
    this.boite.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { ecart = Math.abs(e.touches[0].clientX - e.touches[1].clientX) || 1; z0 = this.zoom; } }, { passive: true });
    this.boite.addEventListener('touchmove', (e) => { if (e.touches.length === 2 && ecart) { if (e.cancelable) e.preventDefault(); this.zoomer(z0 * Math.abs(e.touches[0].clientX - e.touches[1].clientX) / ecart); } }, { passive: false });
    new ResizeObserver(() => { if (this.p) { this.dessiner(); this.placer(); } }).observe(this.boite);
  }
  get p() { return this.app.p; }
  get marge() { return this.boite.clientWidth / 2; }
  zoomer(z) { this.zoom = P.borner(z, 4, 400); this.dessiner(); this.placer(); }
  toutVoir() { this.zoomer((this.boite.clientWidth * 0.8) / Math.max(1, P.dureeProjet(this.p))); }
  /** Cale le défilement sur l'instant courant. */
  placer() { this.attendu = Math.round(this.app.t * this.zoom); this.boite.scrollLeft = this.attendu; }
  defile() {
    this.peindreBientot();
    if (Math.abs(this.boite.scrollLeft - this.attendu) <= 1.5 || !this.p) return;
    this.attendu = this.boite.scrollLeft;
    this.app.pause(); this.app.aller(this.boite.scrollLeft / this.zoom, false);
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
    const p = this.p; if (!p) return;
    const total = P.dureeProjet(p);
    this.fond.style.width = `${total * this.zoom + this.marge * 2}px`;
    this.fond.style.setProperty('--marge', `${this.marge}px`);
    const rangees = [], groupe = (clips, genre, ic, nom) => {
      const { place, nombre } = P.lignes(clips);
      for (let l = 0; l < nombre; l++) {
        const r = h(`div.rangee.r-${genre}`, { style: `height:${HAUT[genre]}px` }, h('span.nom-piste', { title: nom, style: `--c:${COULEURS[genre] ?? COULEURS.video}` }, icone(ic)));
        for (const c of clips) if (place.get(c.id) === l) r.append(this.clip(c, HAUT[genre]));
        rangees.push(r);
      }
    };
    groupe(p.calques.filter((c) => c.genre === 'texte'), 'texte', 'texte', 'Textes');
    groupe(p.calques.filter((c) => c.genre === 'effet'), 'effet', 'effets', 'Effets sur toute l’image');
    groupe(p.calques.filter((c) => c.genre !== 'texte' && c.genre !== 'effet'), 'calques', 'calque', 'Images par-dessus');
    const m = h('div.rangee.r-principale', { style: `height:${HAUT.principale}px` }, h('span.nom-piste', { title: 'Vidéo principale', style: `--c:${COULEURS.video}` }, icone('film')));
    p.principale.forEach((c, i) => {
      m.append(this.clip(c, HAUT.principale));
      // Masqué autour du clip choisi, pour laisser ses poignées accessibles
      if (i < p.principale.length - 1 && ![c.id, p.principale[i + 1].id].includes(this.app.sel)) m.append(h(`button.jonction${c.transition ? '.pleine' : ''}`, { type: 'button', title: 'Transition', 'aria-label': `Transition après le clip ${i + 1}`, style: `left:${this.marge + P.finClip(c) * this.zoom}px`, onclick: () => { this.app.selectionner(c.id); this.app.aller(P.finClip(c)); this.app.panneau('transition'); } }, icone(c.transition ? 'transition' : 'plus')));
    });
    m.append(h('button.ajout', { type: 'button', 'aria-label': 'Ajouter une vidéo', style: `left:${this.marge + (p.principale.at(-1) ? P.finClip(p.principale.at(-1)) : 0) * this.zoom + 12}px`, onclick: () => this.app.importer('principale') }, icone('plus'), h('span', {}, 'Ajouter')));
    rangees.push(m);
    groupe(p.sons, 'son', 'musique', 'Sons');
    this.fond.replaceChildren(...rangees);
    this.peindre();
  }
  clip(c, haut) {
    const m = medias.get(c.media), genre = c.genre === 'video' || c.genre === 'image' ? (P.pisteDe(this.p, c.id) === 'calques' ? 'calque' : 'video') : c.genre, choisi = this.app.sel === c.id;
    const nom = c.sticker ? c.texte?.replaceAll('\n', ' ') || STICKERS.get(c.sticker)?.nom || 'Sticker' : c.genre === 'texte' || c.genre === 'autocollant' ? c.texte : c.genre === 'effet' ? c.nom : m?.nom ?? '';
    const e = h(`div.clip${choisi ? '.choisi' : ''}`, { tabindex: '0', role: 'button', 'aria-label': `${nom}, ${P.duree(P.dureeClip(c))}`, 'aria-pressed': String(choisi), 'data-id': c.id, style: `left:${this.marge + c.debut * this.zoom}px;width:${Math.max(6, P.dureeClip(c) * this.zoom)}px;--c:${COULEURS[genre]}` });
    if (m) { e.append(h('canvas')); if (!m.vignettes && !m.ondes) apercus(m, () => { this.peindreBientot(); this.app.rendreBientot(); }); }
    if (genre !== 'video') e.append(h('span.titre', {}, c.suivi || c.masque?.cles ? icone('suivre') : null, nom));
    const marques = [c.vitesse !== 1 && `${String(+c.vitesse.toFixed(2)).replace('.', ',')}×`, c.courbe && 'courbe', c.detourage && 'détouré', c.stab > 0 && 'stable', c.flouMouv && 'flou de mouvement', c.filtre && 'filtre', c.effets.length && c.genre !== 'effet' && 'effet', c.volume === 0 && m?.son && 'muet'].filter(Boolean);
    if (genre === 'video' && marques.length) e.append(h('span.marques', {}, marques.join(', ')));
    if (!c.suivi) for (const k of c.cles) e.append(h('i.cle', { style: `left:${k.t * this.zoom}px` }));
    for (const s of c.rythme ?? []) { if (s < c.de || s > c.a) continue; e.append(h('i.temps', { style: `left:${((s - c.de) / c.vitesse) * this.zoom}px` })); }
    if (choisi) e.append(h('span.poignee.gauche', { 'data-bord': 'g' }), h('span.poignee.droite', { 'data-bord': 'd' }), h('span.duree', {}, `${P.dureeClip(c).toFixed(1).replace('.', ',')} s`));
    e.addEventListener('pointerdown', (ev) => this.saisir(ev, c, e));
    e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); this.app.selectionner(c.id); } });
    return e;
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
    const debutant = structuredClone(c), piste = P.pisteDe(this.p, c.id), aimants = this.aimants(c), m = medias.get(c.media);
    let bouge = false, cible = null;
    const glisser = (f) => {
      const dx = f.clientX - x0;
      if (!bouge) { if (Math.abs(dx) < 5) return; if (tactile && !choisi) return fin(f, true); bouge = true; e.classList.add('bouge'); if (!choisi) app.sel = c.id; }
      f.preventDefault?.();
      const dt = dx / this.zoom;
      if (bord) this.rogner(c, debutant, bord, dt, piste, aimants, m);
      else if (piste === 'principale') {
        e.style.transform = `translateX(${dx}px)`;
        const t = this.tempsA(f.clientX), autres = this.p.principale.filter((x) => x.id !== c.id);
        cible = autres.filter((x) => t > x.debut + P.dureeClip(x) / 2).length;
        const repere = this.repere ??= h('div.repere'); const avant = autres[cible - 1]; e.parentNode.append(repere);
        repere.style.left = `${this.marge + (avant ? P.finClip(avant) : 0) * this.zoom}px`;
        return;
      } else {
        let t = Math.max(0, debutant.debut + dt); const d = P.dureeClip(c), a = this.aimanter(t, aimants), b = this.aimanter(t + d, aimants) - d;
        c.debut = Math.max(0, a !== t ? a : b);
      }
      e.style.left = `${this.marge + c.debut * this.zoom}px`; e.style.width = `${P.dureeClip(c) * this.zoom}px`;
      const du = e.querySelector('.duree'); if (du) du.textContent = `${P.dureeClip(c).toFixed(1).replace('.', ',')} s`;
      if (bord) this.peindreBientot();
      app.rendreBientot();
    };
    const fin = (f, abandon) => {
      removeEventListener('pointermove', glisser); removeEventListener('pointerup', fin); removeEventListener('pointercancel', annuler);
      this.repere?.remove();
      if (abandon) return;
      if (!bouge) { if (Math.abs(this.boite.scrollLeft - s0) < 5) app.selectionner(choisi && !bord ? null : c.id); return; }
      if (cible !== null) { const l = this.p.principale; l.splice(l.indexOf(c), 1); l.splice(cible, 0, c); }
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
  peindreBientot() { if (!this.prevu) { this.prevu = true; requestAnimationFrame(() => { this.prevu = false; this.peindre(); }); } }
  peindre() {
    const p = this.p; if (!p) return;
    const vue = this.boite.scrollLeft, large = this.boite.clientWidth, dpr = Math.min(2, devicePixelRatio || 1);
    for (const e of this.fond.querySelectorAll('.clip')) {
      const x0 = parseFloat(e.style.left), w = parseFloat(e.style.width);
      // Le nom et la durée restent visibles quand le clip dépasse de l'écran, à côté de l'icône de la piste
      e.style.setProperty('--dg', `${P.borner(vue + 30 - x0, 0, Math.max(0, w - 90))}px`); e.style.setProperty('--dd', `${P.borner(x0 + w - vue - large, 0, Math.max(0, w - 90))}px`);
      const toile = e.querySelector('canvas'), c = toile && P.trouver(p, e.dataset.id), choisi = e.dataset.id === this.app.sel; if (!c) continue;
      // Une largeur d'écran d'avance de chaque côté ; on ne repeint que si on en sort ou si le clip change
      const m = medias.get(c.media), marge = large * 0.75, g = Math.max(0, Math.floor(vue - x0 - marge)), d = Math.min(w, Math.ceil(vue + large - x0 + marge));
      if (d <= g) { if (toile.width) toile.width = 0; e.peint = null; continue; }
      const cle = [this.zoom, w, c.de, c.a, c.vitesse, c.volume, m?.vignettes?.liste.length, m?.ondes?.version, JSON.stringify([c.courbe, c.volumes, choisi, c.fonduE, c.fonduS])].join('|');
      if (e.peint?.cle === cle && e.peint.g <= Math.max(0, vue - x0 - 40) && e.peint.d >= Math.min(w, vue + large - x0 + 40)) continue;
      e.peint = { cle, g, d };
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
    const r = this.regle, x = r.getContext('2d'); r.width = Math.round(large * dpr); r.height = 22 * dpr; x.scale(dpr, dpr);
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
