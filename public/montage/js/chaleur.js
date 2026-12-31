// Ménager le téléphone : les longs calculs de fond laissent des temps de repos, et ralentissent d'eux-mêmes quand il chauffe. Le résultat est le même, au point près.
import { TACTILE } from './ui.js';

const milieu = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
/** part : repos donné à chaque fois, en proportion du calcul (0,7 = 70 ms de repos pour 100 ms de travail). */
export class Rythme {
  constructor(part = 0, actif = TACTILE) { this.part = part; this.actif = actif; this.l = []; this.froid = Infinity; this.total = 0; }
  /** Repos à prendre après un calcul de `ms` millisecondes. Un téléphone chaud calcule plus lentement : au-delà de 25 % de retard sur son meilleur rythme, le repos s'allonge. */
  repos(ms) {
    if (!this.actif) return 0; let part = this.part; this.l.push(ms); if (this.l.length > 9) this.l.shift();
    if (this.l.length > 4) { const m = milieu(this.l); this.froid = Math.min(this.froid, m); part += Math.min(1.2, Math.max(0, m / this.froid - 1.25) * 1.6); }
    const r = Math.min(4000, ms * part); this.total += r; return r;
  }
}
/** Attend `ms` millisecondes, ou moins si le travail est annulé. */
export const souffler = (ms, signal) => new Promise((ok) => { if (!(ms > 0) || signal?.aborted) return ok(); const fin = () => { clearTimeout(t); signal?.removeEventListener('abort', fin); ok(); }, t = setTimeout(fin, ms); signal?.addEventListener('abort', fin); });
