// Relief estimé à côté de la page, pendant la lecture : l'image à l'écran n'attend jamais ce calcul.
import { carteVive } from './relief-vite.js';
onmessage = ({ data: { n, px, l, h } }) => { try { const r = carteVive(new Uint8ClampedArray(px), l, h); postMessage({ n, r }, [r.buffer]); } catch (e) { postMessage({ n, erreur: String(e?.message ?? e) }); } };
