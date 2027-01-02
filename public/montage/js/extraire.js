// Sort un petit fichier d'une longue vidéo sans la recalculer : images et son sont recopiés tels quels, la qualité ne bouge pas.
import * as MB from '../vendor/mediabunny-1.66.8-2.js';
import { ouvrirEntree, pisteSon } from './medias.js';
import { Memoire } from './export.js';

/** Recopie le passage de..a (secondes) dans un nouveau fichier. Il commence à l'image complète d'avant : renvoie { fichier, de } avec le vrai début. */
export async function extraire(m, de, a, nom, signal) {
  const e = ouvrirEntree(m), memoire = new Memoire(), sortie = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: false }), target: new MB.StreamTarget(new WritableStream({ write: (x) => memoire.poser(x) }), { chunked: true, chunkSize: 4 << 20 }) });
  try {
    const v = await e.getPrimaryVideoTrack(), images = new MB.EncodedPacketSink(v), premiere = (await images.getKeyPacket(Math.max(de, await v.getFirstTimestamp()))) ?? (await images.getFirstPacket()); if (!premiere) throw new Error('Vidéo vide');
    const t0 = premiere.timestamp, piste = new MB.EncodedVideoPacketSource(await v.getCodec()), s = m.son ? await pisteSon(e) : null, codec = s && await s.getCodec(), son = codec && sortie.format.getSupportedAudioCodecs().includes(codec) ? new MB.EncodedAudioPacketSource(codec) : null; if (s && !son) throw new Error(`Son ${codec} non recopié`);
    sortie.addVideoTrack(piste, { rotation: await v.getRotation() }); if (son) sortie.addAudioTrack(son); await sortie.start();
    // Une image d'avant la première image complète ne peut pas être lue seule : elle est laissée
    const copier = async (puits, p, source, meta) => { let un = true; while (p && p.timestamp < a + 0.6 && !(p.type === 'key' && p.timestamp >= a)) { if (signal?.aborted) throw new Error('Arrêté'); if (p.timestamp >= t0 - 1e-4) { await source.add(p.clone({ timestamp: Math.max(0, p.timestamp - t0) }), un ? meta : undefined); un = false; } p = await puits.getNextPacket(p); } source.close(); };
    const sons = son && new MB.EncodedPacketSink(s); await Promise.all([copier(images, premiere, piste, { decoderConfig: await v.getDecoderConfig() }), son && copier({ getNextPacket: (p) => sons.getNextPacket(p) }, (await sons.getPacket(t0)) ?? (await sons.getFirstPacket()), son, { decoderConfig: await s.getDecoderConfig() })]);
    await sortie.finalize(); return { fichier: new File([memoire.fichier], nom, { type: 'video/mp4' }), de: t0 };
  } catch (x) { await sortie.cancel?.().catch(() => {}); throw x; } finally { e.dispose(); }
}
