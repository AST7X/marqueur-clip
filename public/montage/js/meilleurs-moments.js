// « Meilleurs moments » : une longue partie entre, plusieurs petits montages prêts à poster en sortent. La partie entière n'est jamais gardée sur l'appareil.
import * as P from './projet.js';
import { h, icone, bouton, choix, message, reste, choisirFichiers, TACTILE } from './ui.js';
import { naitre } from './elan.js';
import { medias, importer, adresse, ecrireProjet, supprimerProjet, fichesDe } from './medias.js';
import { ecran } from './preparation.js';
import { cadrer } from './cadrage.js';
import { instantanes } from './parcours.js';
import { trouverKills, poserKills, fermerLecture } from './kills.js';
import { AMBIANCES, killsDuMontage } from './effets-kills.js';
import { mettreAmbiance } from './panneau-kills.js';
import { cartesAmbiances } from './apercu-kill.js';
import { ecouterMusique, poserMusique, passagesForts } from './montage-auto.js';
import { calerMontage } from './rythme-montage.js';
import { chargerPolicesDe } from './polices.js';
import { ecouterTout } from './son.js';
import { choisirMoments, sansDoublon } from './moments.js';
import { extraire } from './extraire.js';

const CHOIX = 'braise-moments', NOTES = 'braise-moments-vus', TRANCHE = 60, MARGE = 5, donnees = (id) => medias.get(id), lire = (k, sinon) => { try { return JSON.parse(localStorage.getItem(k)) ?? sinon; } catch { return sinon; } }, ecrire = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage plein */ } };
/** Ce qui a déjà été trouvé dans ce fichier : la recherche reprend là si la page a été fermée. */
const note = (f) => lire(NOTES, []).find((x) => x.nom === f.name && x.taille === f.size) ?? { nom: f.name, taille: f.size, jusqua: 0, kills: [] };
const noter = (n) => ecrire(NOTES, [n, ...lire(NOTES, []).filter((x) => x.nom !== n.nom || x.taille !== n.taille)].slice(0, 3));

/** Cherche les kills d'une longue vidéo, par tranches d'une minute. avance(part, kills trouvés). S'arrête sans erreur si signal le demande. */
export async function chercherKills(m, avance, signal) {
  const n = note(m.fichier), long = m.duree > 180; // sur une longue partie, on regarde une image complète sur deux secondes au plus : un kill reste écrit plus longtemps que ça
  while (n.jusqua < m.duree - 0.05 && !signal?.aborted) {
    const de = n.jusqua, a = m.duree - de < TRANCHE * 1.3 ? m.duree : de + TRANCHE;
    try { const l = await trouverKills(m, de, a, { signal, pas: long ? 1.6 : undefined, repos: TACTILE && long ? 0.25 : 0, suivi: (v) => avance((de + v * (a - de)) / m.duree, n.kills.length) }); n.kills.push(...sansDoublon(n.kills, l, de)); n.jusqua = a; noter(n); } catch (e) { if (signal?.aborted) break; throw e; }
  }
  fermerLecture(); return n.kills;
}
/** Relit finement les passages choisis : deux kills très rapprochés ont pu passer entre deux images. Change kills sur place ; renvoie vrai s'il y en a de nouveaux. */
async function affiner(m, l, kills, avance, signal) {
  const avant = kills.length, pris = l.filter((x) => x.kills.length); if (m.duree <= 180) return false;
  for (const [i, x] of pris.entries()) { if (signal?.aborted) break; try { const hors = kills.filter((k) => k.t < x.de || k.t > x.a), neufs = sansDoublon(hors.filter((k) => k.t < x.de), await trouverKills(m, x.de, x.a, { signal, refaire: true, repos: TACTILE ? 0.25 : 0, suivi: (v) => avance((i + v) / pris.length) }), x.de); if (neufs.length >= x.kills.length) kills.splice(0, Infinity, ...[...hors, ...neufs].sort((a, b) => a.t - b.t)); } catch (e) { if (signal?.aborted) break; console.warn('Relecture', e); } }
  fermerLecture(); return kills.length !== avant;
}
/** Une image du clip à l'instant t, recadrée au format du montage. */
async function affiche(m, t, R) {
  const c = h('canvas', { width: R < 1 ? 270 : 360, height: Math.round(R < 1 ? 270 / R : 360 / R) }), b = m.bandes ?? { g: 0, d: 0, h: 0, b: 0 };
  await instantanes(m, [Math.min(m.duree - 0.1, t)], (s) => { const L = s.displayWidth, H = s.displayHeight, k = Math.max(c.width / (L * (1 - b.g - b.d)), c.height / (H * (1 - b.h - b.b))); s.draw(c.getContext('2d'), c.width / 2 - (L * (1 + b.g - b.d) * k) / 2, c.height / 2 - (H * (1 + b.h - b.b) * k) / 2, L * k, H * k); }).catch((e) => console.warn('Affiche', e)); return c;
}
/** Range le montage d'un moment parmi ceux de l'appareil. */
async function ranger(r) { const p = r.p; p.modifie = Date.now(); p.medias = [...new Set(P.tousLesClips(p).map((c) => c.media).filter(Boolean))]; await ecrireProjet({ ...p, apercu: r.affiche.toDataURL('image/jpeg', 0.75), duree: P.dureeProjet(p), fiches: await fichesDe(p.medias) }); }
async function habiller(r, ambiance) { const p = r.p, k = killsDuMontage(p, donnees); if (k.length && AMBIANCES[ambiance]) { await mettreAmbiance(p, ambiance, r.taille, k.length > 1); if (r.cale) calerMontage(p, donnees); await chargerPolicesDe(p); } r.kills = k.length; }
/** Fabrique le montage d'un moment x de la vidéo m. o : { format, ambiance, musique, ecoute, kills, entier }. */
async function fabriquer(m, x, o) {
  const nom = `${x.nom} à ${P.duree(x.fort)}`; let f = o.entier, d = 0;
  if (!f) try {
    const r = await extraire(m, Math.max(0, x.de - MARGE), Math.min(m.duree, x.a + MARGE), `${nom}.mp4`); f = await importer(r.fichier, { nom }); d = r.de; if (f.duree < x.a - d - 1) throw new Error('Morceau trop court'); await poserKills(f, o.kills.filter((k) => k.t > d && k.t < d + f.duree).map((k) => ({ ...k, t: k.t - d })));
  } catch (e) { console.warn('Découpe impossible, la vidéo entière est gardée', e); f = o.entier = await importer(m.fichier); d = 0; await poserKills(f, o.kills); }
  const p = P.nouveauProjet(nom.slice(0, 60)); P.changerFormat(p, o.format); p.principale.push(P.nouveauClip('video', { media: f.id, de: Math.max(0, x.de - d), a: Math.min(f.duree, x.a - d), volume: o.musique ? 0.7 : 1 })); P.enchainer(p); await cadrer(p);
  if (o.musique) poserMusique(p, o.musique, o.ecoute, P.dureeProjet(p), { mesure: 4 }); const R = P.rapport(p, medias), r = { p, m: f, nom: x.nom, fort: x.fort, cale: !!o.ecoute?.rythme, taille: [Math.round(1080 * Math.max(1, R)), Math.round(1080 / Math.min(1, R))], R, prise: true };
  r.affiche = await affiche(f, x.fort - d + 0.25, R); await habiller(r, o.ambiance); if (r.cale && !r.kills) calerMontage(p, donnees); await ranger(r); return r;
}

/** Fenêtre de départ. outils : { ouvrir(montage), exporter(montages, { petit, ips }), fini() }. */
export function dialogueMoments(outils, fichier = null) {
  const o = { nombre: 5, long: 30, format: '9:16', ambiance: 'melange', ...lire(CHOIX, {}) }; if (o.ambiance && !AMBIANCES[o.ambiance]) o.ambiance = 'melange'; let partie = fichier, musique = null; const zPartie = h('div.auto-musique'), zMusique = h('div.auto-musique');
  const choisi = (ic, f, enlever) => h('div.auto-son', {}, icone(ic), h('span', {}, f.name), h('button.rond', { type: 'button', 'aria-label': `Enlever ${f.name}`, onclick: enlever }, icone('fermer')));
  const maj = () => {
    zPartie.replaceChildren(partie ? choisi('film', partie, () => { partie = null; maj(); }) : bouton('Choisir ta partie', async () => { partie = (await choisirFichiers('video/*,.mov,.mp4,.mkv,.webm'))[0] ?? partie; maj(); }, { ic: 'film', classe: 'plein' }));
    zMusique.replaceChildren(musique ? choisi('musique', musique, () => { musique = null; maj(); }) : bouton('Ajouter une musique', async () => { musique = (await choisirFichiers('audio/*,video/*'))[0] ?? musique; maj(); }, { ic: 'musique' })); creer.disabled = !partie;
  };
  const creer = bouton('Trouver', () => { ecrire(CHOIX, { nombre: o.nombre, long: o.long, format: o.format, ambiance: o.ambiance }); d.close(); lancer(partie, musique, o, outils); }, { classe: 'principal', ic: 'kills' });
  const d = h('dialog.fenetre.auto', { onclose: () => d.remove() }, h('h2', {}, 'Meilleurs moments'), h('p', {}, 'Mets une longue partie. Braise trouve tes kills et en fait plusieurs petits clips prêts à poster.'), zPartie,
    h('div.auto-reglages', {}, h('h3', {}, 'Nombre de clips'), choix([[3, '3'], [5, '5'], [10, '10'], [0, 'Tous']], o.nombre, (v) => { o.nombre = v; }), h('h3', {}, 'Durée au plus'), choix([[15, '15 s'], [30, '30 s'], [60, '1 min']], o.long, (v) => { o.long = v; }), h('h3', {}, 'Format'), choix([['9:16', '9:16', 'TikTok'], ['1:1', '1:1', 'Carré'], ['16:9', '16:9', 'YouTube']], o.format, (v) => { o.format = v; }, { classe: 'cadrage' }),
    h('h3', {}, 'Effets sur les kills'), choix([['melange', 'Mélange'], ['choc', 'Image choc'], ['cinema', 'Cinéma'], ['discret', 'Discret'], ['', 'Aucun']], ['melange', 'choc', 'cinema', 'discret', ''].includes(o.ambiance) ? o.ambiance : 'melange', (v) => { o.ambiance = v; }, { classe: 'large' }), h('h3', {}, 'Musique, si tu veux')), zMusique,
    h('div.actions', {}, bouton('Annuler', () => d.close(), { classe: 'discret' }), creer)); document.body.append(d); maj(); naitre(d);
}

async function lancer(fichier, musique, o, outils) {
  let annule = false, veille; const arret = new AbortController(), e = ecran('Recherche de tes meilleurs moments', { saut: 'Arrêter là et garder ce qui est trouvé', annuler: () => { annule = true; arret.abort(); e.fermer(); message('Recherche arrêtée. Si tu remets la même vidéo, elle reprendra là.', { duree: 6000 }); } }); e.signal.addEventListener('abort', () => arret.abort());
  const veiller = async () => { if (!document.hidden) try { veille = await navigator.wakeLock?.request('screen'); } catch { /* l'écran pourra s'éteindre */ } }; veiller(); document.addEventListener('visibilitychange', veiller); const r = []; let m = null;
  try {
    e.avance(0, 'Ouverture de ta partie'); m = await importer(fichier, { temporaire: true }); if (m.genre !== 'video') throw new Error('Choisis une vidéo.'); navigator.storage?.persist?.(); e.sauter(true); let t0 = 0, p0 = 0;
    const kills = await chercherKills(m, (v, n) => { if (!t0) { t0 = performance.now(); p0 = v; } const s = (performance.now() - t0) / 1000, r = s > 4 && v - p0 > 0.004 ? (s * (1 - v)) / (v - p0) : null; e.avance(0.02 + v * 0.8, [n ? `${n > 1 ? `${n} kills trouvés` : '1 kill trouvé'}` : 'Braise lit ce que le jeu écrit à l’écran', r !== null && reste(r)].filter(Boolean).join(', ')); }, arret.signal);
    if (annule) return; const regle = { nombre: o.nombre, long: o.long }, choisir = (forts) => choisirMoments({ duree: m.duree, kills: kills.map((k) => k.t), forts }, regle); let l = choisir();
    await affiner(m, l, kills, (v) => e.avance(0.82 + v * 0.04, 'Je relis tes meilleurs moments image par image'), arret.signal); if (annule) return; e.sauter(false); l = choisir();
    if (l.length < Math.min(3, o.nombre || 3) && m.son) { e.avance(0.86, 'Écoute des passages les plus forts'); const s = await ecouterTout(m, 0.1, { signal: arret.signal.aborted ? undefined : arret.signal, max: Infinity, suivi: (v) => e.avance(0.86 + v * 0.01) }).catch(() => null); if (annule) return; if (s) l = choisir(passagesForts(s)); }
    if (!l.length) throw new Error('Je n’ai trouvé ni kill ni passage fort dans cette vidéo.');
    const son = musique ? await importer(musique).catch(() => null) : null, op = { ...o, kills, musique: son?.son ? son : null, ecoute: null, entier: null }; if (op.musique) { e.avance(0.87, 'Écoute de la musique'); op.ecoute = await ecouterMusique(op.musique, o.long); }
    for (const [i, x] of l.entries()) { if (annule) return; e.avance(0.88 + (0.12 * i) / l.length, `Création de tes clips, ${i + 1} sur ${l.length}`); r.push(await fabriquer(m, x, op)); }
    e.avance(1); e.fermer(); resultats(r, o, outils, kills.length); if (r.some((x) => x.m.nonEnregistre)) message('Il n’y a plus assez de place pour garder ces clips : exporte-les avant de fermer la page.', { erreur: true });
  } catch (x) { if (annule) return; console.error(x); e.fermer(); message(x.message || 'Cette vidéo n’a pas pu être lue.', { erreur: true }); } finally { document.removeEventListener('visibilitychange', veiller); veille?.release?.().catch(() => {}); if (m) { URL.revokeObjectURL(m.url); medias.delete(m.id); } outils.fini(); }
}

/** Page des clips trouvés : les regarder, changer leurs effets, en ouvrir un, ou tout exporter. */
function resultats(l, o, outils, trouves) {
  const q = { petit: 1080, ips: 60 }, liste = h('div.liste-moments'), exp = bouton('', () => { const pris = l.filter((r) => r.prise); d.close(); outils.exporter(pris.map((r) => r.p), q); }, { classe: 'principal', ic: 'telecharger' }), effets = h('div'); let film = null;
  const compter = () => { const n = l.filter((r) => r.prise).length; exp.querySelector('span:last-child').textContent = n > 1 ? `Exporter les ${n} clips` : 'Exporter ce clip'; exp.disabled = !n; };
  const regarder = (r, z) => {
    if (film) { const avant = film; film = null; avant.fin(); if (avant.r === r) return; } const c = r.p.principale[0], v = h('video', { playsinline: '' }); v.src = adresse(r.m); v.currentTime = c.de; const fin = () => { v.pause(); v.remove(); v.removeAttribute('src'); z.classList.remove('joue'); if (film?.r === r) film = null; };
    v.ontimeupdate = () => { if (v.currentTime > c.a) fin(); }; v.onended = v.onerror = fin; film = { r, fin }; z.append(v); z.classList.add('joue'); v.play().catch(fin);
  };
  const carte = (r) => {
    const z = h('button.affiche', { type: 'button', 'aria-label': `Regarder ${r.p.nom}`, style: `aspect-ratio:${r.R}`, onclick: () => regarder(r, z) }, r.affiche, h('span.lire', {}, icone('jouer'))), prise = h('button.prise', { type: 'button', 'aria-pressed': 'true', 'aria-label': `Exporter ${r.p.nom}`, onclick: () => { r.prise = !r.prise; prise.setAttribute('aria-pressed', String(r.prise)); compter(); } }, icone('ok'));
    const e = h('div.moment', {}, h('div', {}, z, prise), h('strong', {}, r.nom), h('small', {}, [`${Math.round(P.dureeProjet(r.p))} s`, `à ${P.duree(r.fort)}`].join(', ')), h('div.actions', {}, bouton('Modifier', () => { d.close(); outils.ouvrir(r.p); }), h('button.rond', { type: 'button', 'aria-label': `Supprimer ${r.p.nom}`, onclick: async () => { l.splice(l.indexOf(r), 1); e.remove(); await supprimerProjet(r.p.id); if (!l.length) d.close(); else compter(); } }, icone('supprimer')))); return e;
  };
  const avecKills = l.find((r) => r.kills), cartes = (nom) => { const k = killsDuMontage(avecKills.p, donnees)[0]; effets.replaceChildren(cartesAmbiances(avecKills.m, k.k.t, nom, async (n) => { o.ambiance = n; cartes(n); for (const r of l) { await habiller(r, n); await ranger(r); } message(`Effets « ${AMBIANCES[n].nom} » posés sur tes clips.`); })); };
  const n = l.length, d = h('dialog.fenetre.auto.moments', { onclose: () => { film?.fin(); d.remove(); outils.fini(); } }, h('h2', {}, n > 1 ? `${n} clips prêts` : 'Ton clip est prêt'), h('p', {}, trouves ? `${trouves > 1 ? `${trouves} kills trouvés` : '1 kill trouvé'}. Tes clips sont aussi dans « Tes montages ».` : 'Aucun kill écrit à l’écran : j’ai pris les passages les plus forts.'), liste,
    avecKills && h('details', { ontoggle: (ev) => { if (ev.currentTarget.open && !effets.firstChild) cartes(o.ambiance); } }, h('summary', {}, 'Changer les effets des kills'), effets), h('div.auto-reglages', {}, h('h3', {}, 'Qualité'), choix([['1080', '1080p 60'], ['2160', '4K 60'], ['120', '4K 120']], '1080', (v) => { Object.assign(q, v === '1080' ? { petit: 1080, ips: 60 } : { petit: 2160, ips: v === '120' ? 120 : 60 }); }), h('p.aide', {}, '1080p 60 est de loin le plus rapide à créer. Passe en 4K si tu veux le maximum.')),
    h('div.actions', {}, bouton('Fermer', () => d.close(), { classe: 'discret' }), exp)); liste.append(...l.map(carte)); document.body.append(d); compter(); naitre(d);
}
