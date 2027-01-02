// La vidéo de l'accueil : une voiture qui roule dans un tunnel, au ralenti. Faite à 120 images par seconde et montrée deux fois moins vite,
// elle laisse voir ce que changent 30, 60 et 120 même sur un écran ordinaire : à 30, une image sur quatre est montrée, et ça saccade.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { TACTILE } from './ui.js';

const IPS = 60, TOURS = 12; // images montrées par seconde ; tours mis bout à bout : sur téléphone, la voiture s'arrête avant la fin
const VEILLE = TACTILE ? 12000 : 60000; // sans qu'on touche l'écran, la voiture s'arrête : un téléphone laissé sur l'accueil ne doit pas chauffer

/** Le fichier ne contient qu'un tour, d'une seconde. Ses images sont répétées dans une vidéo plus longue, sans rien recompresser : en revenant au début, certains navigateurs marquent un arrêt. */
async function enBoucle(b) {
  const e = new MB.Input({ source: new MB.BlobSource(b), formats: MB.ALL_FORMATS });
  try {
    const v = await e.getPrimaryVideoTrack(), l = []; for await (const q of new MB.EncodedPacketSink(v).packets()) l.push(q);
    const cible = new MB.BufferTarget(), sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target: cible }), piste = new MB.EncodedVideoPacketSource(v.codec), meta = { decoderConfig: await v.getDecoderConfig() }; sortie.addVideoTrack(piste); await sortie.start();
    for (let k = 0; k < TOURS; k++) for (const [i, q] of l.entries()) await piste.add(q.clone({ timestamp: (k * l.length + i) / IPS, duration: 1 / IPS }), k || i ? undefined : meta);
    await sortie.finalize(); return new Blob([cible.buffer], { type: 'video/mp4' });
  } finally { e.dispose(); }
}

/** video : la lecture à 120. toile : posée dessus à 30 et 60, elle ne change qu'une image sur quatre ou sur deux. */
export function plaque(video, toile) {
  const x = toile.getContext('2d', { alpha: false }), calme = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData;
  let ips = 120, visible = false, film = null, adresse = '', minuteur = 0, garde = 0, essais = 0, montree = -1, suivie = false;
  const charger = () => (film ??= (async () => { const r = await fetch(video.dataset.film, { priority: 'low' }); if (!r.ok) throw new Error(r.status); const b = await r.blob(); return enBoucle(b).catch(() => b); })().catch(() => { film = null; })); // sans réseau, la photo reste
  const suivre = () => { if (suivie || ips === 120) return; suivie = true; if (video.requestVideoFrameCallback) video.requestVideoFrameCallback((_, m) => image(m.mediaTime)); else requestAnimationFrame(() => image(video.currentTime)); };
  function image(t) {
    suivie = false; if (ips === 120 || !video.videoWidth) return; const n = Math.floor(Math.round(t * IPS) / (120 / ips));
    if (n !== montree) { montree = n; if (toile.width !== video.videoWidth) { toile.width = video.videoWidth; toile.height = video.videoHeight; } x.drawImage(video, 0, 0); toile.hidden = false; }
    if (!video.paused) suivre();
  }
  async function rouler() {
    clearTimeout(minuteur); if (!visible || document.hidden) return; minuteur = setTimeout(() => video.pause(), VEILLE); if (!video.paused) return;
    const f = await charger(); if (!f || !visible || document.hidden) return; if (!video.src) { URL.revokeObjectURL(adresse); video.src = adresse = URL.createObjectURL(f); }
    clearTimeout(garde); garde = setTimeout(() => { if (video.src && video.readyState < 2 && essais++ < 4) { rendre(); rouler(); } }, 1500 * (essais + 1)); // lecteur resté bloqué au chargement (vu dans WebKit) : un neuf
    await video.play().catch(() => {}); // lecture refusée (téléphone en économie d'énergie) : la photo reste, le prochain toucher la lance
  }
  const arreter = () => { clearTimeout(minuteur); clearTimeout(garde); video.pause(); }, rendre = () => { arreter(); if (video.src) { video.removeAttribute('src'); video.load(); toile.hidden = true; } };
  video.addEventListener('play', suivre);
  // Dans le montage, le lecteur est rendu : un téléphone n'en a que quelques-uns
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { if (!calme) rouler(); } else if (video.offsetParent) arreter(); else rendre(); }).observe(video);
  addEventListener('pagehide', rendre); addEventListener('pageshow', (e) => { if (e.persisted && !calme) rouler(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) arreter(); else if (!calme) rouler(); });
  for (const e of ['click', 'scroll']) addEventListener(e, () => { if (visible && !calme) rouler(); }, { passive: true });
  return { cadence(v) { ips = v; montree = -1; if (v === 120) toile.hidden = true; else if (video.readyState > 1) image(video.currentTime); rouler(); } };
}
