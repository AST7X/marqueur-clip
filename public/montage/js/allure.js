// Allure de l'aperçu : pendant la lecture, le style des clips est calculé juste assez petit pour que la vidéo reste fluide. À l'arrêt, il est refait en entier.
// Le dernier palier est à part : le style y tient en une seule étape (apercu-vif.js), car sur un téléphone c'est le nombre d'étapes qui coûte, pas la taille de l'image.
export const PALIERS = [1, 0.84, 0.7, 0.58, 0.48, 0.4, 1], DIRECT = PALIERS.length - 1;
export class Allure {
  /** fixe : le palier ne bouge pas. simple : l'appareil ne suit pas avec les matières, on ne garde que les couleurs. */
  constructor(n = 0, fixe = false) { this.n = n; this.fixe = fixe; this.echecs = {}; }
  get finesse() { return PALIERS[this.n]; }
  get direct() { return this.n === DIRECT; }
  /** Début de lecture : les premières images, plus lentes, ne comptent pas. */
  debut(ici) { this.de = ici + 500; this.tics = this.faits = this.lourdes = 0; }
  /** À chaque rafraîchissement de l'écran : `fait` si une image a été dessinée, `lourd` si elle demandait un vrai calcul. ips : cadence de la vidéo. Renvoie vrai si le palier change. */
  tic(ici, fait, lourd, ips) {
    if (ici < this.de) return false; this.tics++; if (fait) { this.faits++; if (lourd) this.lourdes++; } const d = (ici - this.de) / 1000; if (d < 0.7) return false;
    const vues = this.faits / d, voulu = Math.min(60, Math.max(24, ips), this.tics / d), juste = vues >= voulu * 0.9, avant = this.n, utile = this.lourdes > 0;
    if (this.direct) { this.lentes = utile && vues < voulu * 0.8 ? (this.lentes ?? 0) + 1 : 0; if (this.lentes > 1) this.simple = true; } if (this.fixe) { this.de = ici; this.tics = this.faits = this.lourdes = 0; return false; }
    if (utile && !juste && this.n < PALIERS.length - 1 && (this.n === DIRECT - 1 ? vues < 24 : vues < 27 || this.n < 3)) { this.echecs[this.n] = ici; this.n++; this.bonnes = 0; } // sous 0,58, on ne descend plus que pour garder 27 images par seconde
    else if (juste && this.n > 0 && (this.bonnes = (this.bonnes ?? 0) + 1) >= 4 && ici - (this.echecs[this.n - 1] ?? -1e9) > (this.direct ? 300000 : 20000)) { this.n--; this.bonnes = 0; }
    this.de = ici; this.tics = this.faits = this.lourdes = 0; return this.n !== avant;
  }
}

/** Ce que fait la main : tant qu'elle touche l'écran, les calculs de fond et les détails attendent. */
export const main = { bas: 0, vu: -1e9 };
if (globalThis.document) {
  const vu = () => { main.vu = performance.now(); }, o = { capture: true, passive: true };
  addEventListener('pointerdown', () => { main.bas = 1; vu(); }, o); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { main.bas = 0; vu(); }, o);
  for (const e of ['scroll', 'wheel', 'input', 'touchmove', 'keydown']) addEventListener(e, vu, o);
}
/** Vrai si l'écran a été touché il y a moins de `ms` millisecondes. */
export const enMain = (ms) => performance.now() - main.vu < ms;
