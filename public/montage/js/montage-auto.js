// Montage auto : des clips, une musique, un modèle, et le montage est fait. Tout reste modifiable ensuite.
import * as P from './projet.js';
import { h, icone, bouton, choix, interrupteur, message, choisirFichiers } from './ui.js';
import { naitre } from './elan.js';
import { medias, importer } from './medias.js';
import { ecran, preparerMedias } from './preparation.js';
import { cadrer } from './cadrage.js';
import { trouverKills, fermerLecture } from './kills.js';
import { killsDe } from './kills-donnees.js';
import { AMBIANCES, TEXTE_KILL, elements, killsDuMontage } from './effets-kills.js';
import { mesure, departMusique, planifier } from './plan-montage.js';
import { tempsDe } from './rythme-montage.js';
import { ecouterTout, bruitage, BRUITAGES } from './son.js';
import { TEXTE_BASE } from './texte.js';
import { calqueSticker } from './stickers.js';
import { chargerPolicesDe } from './polices.js';
import { INTROS, FINS, marque, poserMarque } from './marque.js';

/** avant et apres : temps de musique gardés autour de chaque moment fort. dessin : longueur des morceaux dans la petite image du modèle. */
export const MODELES_AUTO = {
  rythme: { nom: 'Kills en rythme', aide: 'Chaque kill tombe sur un temps fort de la musique', avant: 4, apres: 4, pas: 4, ambiance: 'nerveux', transitions: ['fouette', 'zoom', 'blanc'], passage: 0.32, filtre: ['blockbuster', 0.45], compteur: true, format: '9:16', vise: 30, dessin: [4, 4, 4, 4, 4] },
  top: { nom: 'Top 5', aide: 'Tes 5 meilleurs moments, du 5e au 1er', avant: 5, apres: 4, max: 5, ordre: 'crescendo', ambiance: 'discret', transitions: ['zoomtourne'], passage: 0.4, numeros: true, filtre: ['vif', 0.4], format: '9:16', vise: 0, dessin: [4, 4, 4, 4, 5] },
  clutch: { nom: 'Le clutch', aide: 'Un seul moment, avec la tension avant', avant: 10, apres: 6, un: true, ambiance: 'cinema', ralenti: true, attente: true, filtre: ['cinema', 0.5], format: '9:16', vise: 0, dessin: [14] },
  cinema: { nom: 'Bande-annonce', aide: 'Ralentis, bandes noires, fondus', avant: 5, apres: 5, ambiance: 'cinema', ralenti: true, bandes: true, transitions: ['noir'], passage: 0.7, filtre: ['blockbuster', 0.6], format: '16:9', vise: 45, dessin: [6, 7, 6] },
  drole: { nom: 'Best of drôle', aide: 'Stickers, zooms et bruits idiots', avant: 5, apres: 4, ambiance: 'drole', transitions: ['rebond', 'pois'], passage: 0.35, filtre: ['vif', 0.5], format: '9:16', vise: 45, dessin: [5, 4, 5, 4] },
  rafale: { nom: 'Rafale', aide: 'Coupes très courtes, ça va vite', avant: 2, apres: 2, ambiance: 'discret', transitions: ['fouette', 'fouetteV', 'glitch'], passage: 0.22, filtre: ['net', 0.5], compteur: true, format: '9:16', vise: 15, dessin: [2, 2, 2, 2, 2, 2, 2] },
  souvenirs: { nom: 'Souvenirs', aide: 'Pour tout le reste : vacances, soirées, photos', avant: 3, apres: 3, sansKills: true, ambiance: null, transitions: ['fondu', 'surexpose', 'lumiere'], passage: 0.7, filtre: ['dore', 0.55], format: '9:16', vise: 30, dessin: [3, 3, 3, 3, 3] },
};
const COURT = { son: new Map() };
/** Le bruitage demandé, fabriqué une seule fois par montage. */
async function bruit(cle) { const deja = COURT.son.get(cle); if (deja && medias.has(deja)) return medias.get(deja); const m = await importer(await bruitage(cle), { nom: BRUITAGES[cle] }); COURT.son.set(cle, m.id); return m; }
/** Fabrique d'avance les bruitages d'une liste d'éléments. */
export async function preparerSons(l) { const r = new Map(); for (const k of new Set(l.map((x) => x.son).filter(Boolean))) r.set(k, await bruit(k)); return r; }
/** Transforme les éléments simples en clips du montage. */
export async function poserElements(p, l, [L, H], plus = {}) {
  const sons = await preparerSons(l); // tout est prêt avant de toucher au montage
  for (const x of l) {
    if (x.son) { const m = sons.get(x.son), reste = (x.fin ?? Infinity) - x.debut, coupe = reste < m.duree; if (reste > 0.1) p.sons.push(P.nouveauClip('son', { media: m.id, debut: x.debut, a: Math.min(m.duree, reste), fonduS: coupe ? Math.min(0.3, reste / 2) : 0, volume: x.v ?? 1, ...plus })); continue; }
    if (x.sticker) { const c = P.nouveauClip('autocollant', { ...TEXTE_BASE, ombre: 0, ...calqueSticker(x.sticker, L, H), debut: x.debut, a: x.duree, ...plus }); Object.assign(c, { x: (x.cote ?? 0) * (L < H ? 0.2 : 0.26), y: L < H ? -0.2 : -0.22, rot: (x.cote ?? 0) * 8, animE: { nom: 'rebond', duree: 0.35 }, animS: { nom: 'zoom', duree: 0.18 } }); c.taille *= 0.9; p.calques.push(c); continue; }
    if (x.fx || x.filtre) { p.calques.push(P.nouveauClip('effet', { nom: x.nom, effets: Object.entries(x.fx ?? {}).map(([nom, force]) => ({ nom, force })), filtre: x.filtre ? { nom: x.filtre[0], force: x.filtre[1] } : null, debut: x.debut, a: x.duree, ...plus })); continue; }
    p.calques.push(P.nouveauClip('texte', { ...TEXTE_BASE, ...x.style, texte: x.texte, x: x.x ?? 0, y: x.y ?? 0, debut: x.debut, a: x.duree, animE: x.anim ? { nom: x.anim, duree: Math.min(0.4, x.duree / 2) } : null, animS: x.sortie ? { nom: x.sortie, duree: Math.min(0.3, x.duree / 3) } : null, animB: x.boucle ? { nom: x.boucle, duree: 1.2 } : null, ...plus }));
  }
}
/** Les passages les plus sonores d'un clip : [{ t, f }], f entre 0 et 1. */
export function passagesForts({ niveaux, pas }) {
  const tri = [...niveaux].sort((a, b) => a - b), moyen = tri[Math.floor(tri.length / 2)] ?? 0, haut = tri.at(-1) ?? 0, l = []; if (haut < 0.01) return l;
  niveaux.forEach((v, i) => { if (v > moyen * 1.35 && v === Math.max(...niveaux.slice(Math.max(0, i - 6), i + 7))) l.push({ t: i * pas, f: (v - moyen) / (haut - moyen || 1) }); }); return l;
}

/** Écoute une musique : { son (niveaux et frappes), rythme (ou null), temps et forts de tout le morceau }. Le tempo est mesuré là où elle est la plus forte. */
export async function ecouterMusique(musique, vise) {
  const son = await ecouterTout(musique, 1).catch(() => null); if (!son) return { son: null, rythme: null, temps: [], forts: [] };
  const long = Math.min(musique.duree, vise || 60), d = departMusique(son.niveaux, musique.duree, long, null), rythme = mesure(son.attaques.filter((t) => t >= d - 1 && t <= d + long + 1)) ?? mesure(son.attaques), { temps, forts } = tempsDe(son.frappes, 0, musique.duree);
  if (rythme) { const T = rythme.periode, f = forts.find((t) => t >= d) ?? 0; rythme.forte = rythme.phase + Math.round((f - rythme.phase) / T) * T; } return { son, rythme, temps, forts };
}
/** Pose une musique sous tout le montage, à partir de son meilleur passage. mesure : elle part sur un temps fort, tous les tant de temps. */
export function poserMusique(p, musique, { son, rythme, temps, forts }, fin, { mesure } = {}) {
  const air = rythme && mesure ? { periode: rythme.periode * mesure, phase: rythme.forte } : rythme;
  for (let t = 0, de = son ? departMusique(son.niveaux, musique.duree, fin, air) : 0; t < fin - 0.3; de = air?.phase ?? 0) { const long = Math.min(fin - t, musique.duree - de); if (long < 0.3) break; p.sons.push(P.nouveauClip('son', { media: musique.id, debut: t, de, a: de + long, rythme: [...temps], forts: [...forts], volume: 0.85, fonduE: t ? 0.05 : 0, fonduS: t + long > fin - 0.1 ? Math.min(1.2, fin / 6) : 0.05 })); t += long; }
}

/** Fabrique le montage. clips et musique sont des fichiers déjà ouverts. Renvoie { p, kills, forts }. */
export async function construire({ modele, clips, musique, vise, format, titre = '', compteur = false, signe = false, nom }, avance = () => {}, signal) {
  const M = MODELES_AUTO[modele], videos = clips.filter((m) => m.genre === 'video'), donnees = [], total = videos.reduce((s, m) => s + m.duree, 0) || 1; let fait = 0, rates = 0;
  for (const m of clips) {
    if (m.genre !== 'video') { if (m.genre === 'image') donnees.push({ media: m.id, genre: 'image', duree: 3 }); continue; }
    const dire = (v) => avance(((fait + m.duree * v) / total) * 0.8, M.sansKills ? 'Recherche des meilleurs passages' : `Recherche de tes kills dans « ${m.nom} »`); let kills = [], forts = [];
    if (!M.sansKills) try { kills = await trouverKills(m, 0, m.duree, { suivi: dire, signal }); } catch (e) { if (signal?.aborted) throw e; rates++; console.warn('Kills', e); }
    if (!kills.length && m.son) { const e = await ecouterTout(m, 0.1, { suivi: (v) => dire(M.sansKills ? v : 0.95 + v * 0.05), signal }).catch(() => null); if (e) forts = passagesForts(e); }
    donnees.push({ media: m.id, genre: 'video', duree: m.duree, kills: kills.map((k) => k.t), forts }); fait += m.duree;
  }
  fermerLecture(); avance(0.82, 'Écoute de la musique'); const ecoute = musique ? await ecouterMusique(musique, vise) : null, rythme = ecoute?.rythme ?? null;
  avance(0.9, 'Montage'); const T = rythme?.periode ?? 0.5, A = AMBIANCES[M.ambiance], plan = planifier({ clips: donnees, periode: T, vise, modele: { ...M, ralenti: M.ralenti ? A.ralenti : null } });
  if (!plan.morceaux.length) throw new Error('Tes clips sont trop courts pour en faire un montage.');
  const p = P.nouveauProjet(nom ?? M.nom); P.changerFormat(p, format);
  plan.morceaux.forEach((x, i) => { const c = P.nouveauClip(x.genre, { media: x.media, de: x.de, a: x.a, courbe: x.courbe, volume: musique ? 0.7 : 1 }); if (x.courbe) c.courbeKill = true; if (M.transitions && i < plan.morceaux.length - 1) c.transition = { nom: M.transitions[i % M.transitions.length], duree: M.passage }; if (x.genre === 'image') c.animB = { nom: 'zoomlent', duree: 4 }; p.principale.push(c); });
  P.enchainer(p); await cadrer(p); const fin = P.dureeProjet(p), R = P.rapport(p, medias), taille = [Math.round(1080 * Math.max(1, R)), Math.round(1080 / Math.min(1, R))];
  if (musique) poserMusique(p, musique, ecoute, fin, { mesure: M.pas });
  const kills = killsDuMontage(p, (id) => medias.get(id)), l = []; if (M.filtre) l.push({ filtre: M.filtre, nom: 'Couleurs du modèle', debut: 0, duree: fin }); if (M.bandes) l.push({ fx: { cinema: 0.75 }, nom: 'Bandes cinéma', debut: 0, duree: fin });
  if (titre.trim()) l.push({ texte: titre.trim(), debut: 0, duree: Math.min(fin, Math.max(1.6, 4 * T)), x: 0, y: M.numeros ? -0.12 : -0.26, anim: 'impact', sortie: 'zoom', style: { ...TEXTE_KILL, taille: titre.length > 16 ? 0.085 : 0.12, couleur: '#ffffff' } });
  if (M.attente) l.push({ sticker: 'attendsfin', debut: 0, duree: Math.max(1, (kills[0]?.t ?? fin * 0.6) - 0.05), bas: true });
  if (M.numeros) plan.morceaux.forEach((x, i) => { const n = plan.morceaux.length - i, c = p.principale[i]; l.push({ texte: `Top ${n}`, debut: c.debut + (i ? 0.12 : 0), duree: P.dureeClip(c) - (i ? 0.12 : 0) - 0.05, x: 0, y: -0.36, anim: 'impact', style: { ...TEXTE_KILL, taille: 0.1, couleur: n === 1 ? '#ffd23f' : '#ffffff' } }); });
  await poserElements(p, l.filter((x) => !x.bas), taille); for (const x of l.filter((y) => y.bas)) { const c = P.nouveauClip('autocollant', { ...TEXTE_BASE, ombre: 0, ...calqueSticker(x.sticker, ...taille), debut: x.debut, a: x.duree }); c.y = -0.36; p.calques.push(c); }
  if (M.ambiance) { await poserElements(p, elements(kills.map((k) => k.t), M.ambiance, { compteur: compteur && !M.numeros, fin }), taille, { kill: true }); p.kills = { ambiance: M.ambiance, compteur, ralenti: !!M.ralenti }; }
  if (signe && marque().pseudo.trim()) {
    const m = marque(), x = { intro: INTROS[m.intro] ? m.intro : 'impact', fin: FINS[m.fin] ? m.fin : 'suivre' }, r = await poserMarque(p, 'intro', x.intro, m, taille); await poserMarque(p, 'fin', x.fin, m, taille); p.marque = x;
    if (INTROS[x.intro].fond) { const s = p.sons.find((c) => !c.kill && !c.marque); if (s && s.de >= r.duree && Math.abs(s.debut - r.duree) < 0.01) { s.de -= r.duree; s.debut = 0; } } // la musique part dès l'intro, sans se décaler des coupes
  }
  P.enchainer(p); await chargerPolicesDe(p); avance(1); return { p, kills: kills.length, rates, rythme };
}

/** Petite partition d'un modèle : les morceaux en ivoire, ce que Braise ajoute en ambre. */
function partition(M) {
  const L = 264, H = 132, c = h('canvas', { width: L, height: H }), x = c.getContext('2d'), n = M.dessin.reduce((a, b) => a + b, 0), u = (L - 24) / n; let g = 12;
  x.strokeStyle = '#5d554c'; x.lineWidth = 2; for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(12 + i * u, 112); x.lineTo(12 + i * u, i % 4 ? 118 : 122); x.stroke(); }
  M.dessin.forEach((d, i) => {
    const l = d * u - 4, coup = g + l * (M.avant / (M.avant + M.apres)), haut = M.bandes ? 46 : 58, y = 40 + (58 - haut) / 2; x.fillStyle = `rgba(255,250,244,${0.2 + (0.5 * (i + 1)) / M.dessin.length})`; x.beginPath(); x.roundRect(g, y, l, haut, 5); x.fill();
    if (M.bandes) { x.fillStyle = '#000'; x.fillRect(g, y, l, 6); x.fillRect(g, y + haut - 6, l, 6); }
    if (M.numeros) { x.font = '700 24px "Mona Sans"'; x.textAlign = 'center'; x.fillStyle = '#000'; x.fillText(String(M.dessin.length - i), g + l * 0.27, y + haut / 2 + 9); }
    x.fillStyle = '#ffb26b'; x.strokeStyle = '#ffb26b';
    if (!M.sansKills) { x.beginPath(); if (M.ambiance === 'drole') { x.arc(coup, 24, 10, 0, 7); x.fill(); x.fillStyle = '#141210'; for (const s of [-4, 4]) { x.beginPath(); x.arc(coup + s, 22, 1.8, 0, 7); x.fill(); } x.beginPath(); x.arc(coup, 25, 5, 0.2, Math.PI - 0.2); x.fill(); } else { x.moveTo(coup, 12); x.lineTo(coup + 7, 24); x.lineTo(coup, 36); x.lineTo(coup - 7, 24); x.fill(); x.fillRect(coup - 1.5, y, 3, haut); } if (M.ralenti) { x.globalAlpha = 0.45; for (let k = 1; k < 5; k++) x.fillRect(coup + k * 7, y, 2.5, haut); x.globalAlpha = 1; } }
    else if (i) { x.globalAlpha = 0.85; x.beginPath(); x.moveTo(g - 14, y); x.lineTo(g + 10, y + haut / 2); x.lineTo(g - 14, y + haut); x.fill(); x.globalAlpha = 1; }
    g += d * u;
  }); return c;
}
const vue = (m) => { const c = h('canvas', { width: 120, height: 120 }), v = m.vignettes?.liste[Math.floor(m.vignettes.liste.length / 2)] ?? m.image; if (v) { const k = Math.max(120 / v.width, 120 / v.height); c.getContext('2d').drawImage(v, 60 - (v.width * k) / 2, 60 - (v.height * k) / 2, v.width * k, v.height * k); } return c; };
const CHOIX = 'braise-auto', FICHIERS = 'video/*,image/*,.mov,.mp4,.mkv,.webm';
/** Fenêtre du montage auto. deja : fichiers du montage ouvert. outils : { lireTout, ouvrir }. */
export function dialogueAuto({ deja = [], lireTout, ouvrir }) {
  const garde = JSON.parse(localStorage.getItem(CHOIX) ?? '{}'), o = { modele: 'rythme', compteur: true, ...garde }; if (!MODELES_AUTO[o.modele]) o.modele = 'rythme'; let clips = [...deja], musique = null; const regler = () => { const M = MODELES_AUTO[o.modele]; Object.assign(o, { format: M.format, vise: M.vise }); }; regler();
  const zClips = h('div.auto-clips'), zMusique = h('div.auto-musique'), zReglages = h('div.auto-reglages'), titre = h('input', { type: 'text', maxlength: '40', placeholder: 'Titre au début (facultatif)', 'aria-label': 'Titre au début' });
  const enlever = (nom, fait) => h('button.rond', { type: 'button', 'aria-label': `Enlever ${nom}`, onclick: fait }, icone('fermer'));
  const majClips = () => { zClips.replaceChildren(...clips.map((f, i) => h('div.auto-clip', {}, f instanceof File ? h('span.sans-image', {}, icone(f.type.startsWith('image/') ? 'image' : 'film')) : vue(f), h('small', {}, f.name ?? f.nom), enlever(f.name ?? f.nom, () => { clips.splice(i, 1); majClips(); }))), h('button.auto-plus', { type: 'button', onclick: async () => { clips.push(...await choisirFichiers(FICHIERS, true)); majClips(); } }, icone('plus'), h('span', {}, clips.length ? 'Ajouter' : 'Choisir tes clips'))); creer.disabled = !clips.length; };
  const majMusique = () => zMusique.replaceChildren(musique ? h('div.auto-son', {}, icone('musique'), h('span', {}, musique.name), enlever(musique.name, () => { musique = null; majMusique(); })) : bouton('Choisir une musique', async () => { musique = (await choisirFichiers('audio/*,video/*'))[0] ?? musique; majMusique(); }, { ic: 'musique', classe: 'plein' }), !musique && h('p.aide', {}, 'Sans musique, tu gardes le son du jeu. Tu peux aussi prendre une vidéo : Braise garde son son.') || '');
  const majReglages = () => { const M = MODELES_AUTO[o.modele]; zReglages.replaceChildren(...[!M.un && !M.max && h('h3', {}, 'Durée'), !M.un && !M.max && choix([[15, '15 s'], [30, '30 s'], [45, '45 s'], [60, '1 min'], [0, 'Tout garder']], o.vise, (v) => { o.vise = v; }), h('h3', {}, 'Format'), choix([['9:16', '9:16', 'TikTok'], ['1:1', '1:1', 'Carré'], ['16:9', '16:9', 'YouTube']], o.format, (v) => { o.format = v; }, { classe: 'cadrage' }), M.ambiance && !M.numeros && interrupteur('Compter les kills à l’écran', o.compteur, (v) => { o.compteur = v; }), interrupteur('Ajouter mon intro et ma fin', o.signe, (v) => { o.signe = v; majReglages(); }), o.signe && h('input', { type: 'text', value: marque().pseudo, maxlength: '24', placeholder: 'Ton pseudo', 'aria-label': 'Ton pseudo', oninput: (e) => localStorage.setItem('braise-marque', JSON.stringify({ ...marque(), pseudo: e.target.value })) })].filter(Boolean)); };
  const cartes = h('div.auto-modeles', { role: 'group', 'aria-label': 'Modèle' }, Object.entries(MODELES_AUTO).map(([k, M]) => h('button', { type: 'button', 'aria-pressed': String(k === o.modele), onclick: (e) => { o.modele = k; regler(); for (const b of cartes.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); majReglages(); } }, partition(M), h('strong', {}, M.nom), h('small', {}, M.aide))));
  const lancer = async () => {
    localStorage.setItem(CHOIX, JSON.stringify({ modele: o.modele, compteur: o.compteur, signe: !!o.signe })); const fichiers = [...clips], morceau = musique; d.close(); const e = ecran('Ton montage se fait tout seul'), part = (de, a) => ({ signal: e.signal, sauter: () => {}, fermer() {}, avance: (v, t) => e.avance(de + (a - de) * v, t) });
    try {
      const neufs = fichiers.filter((f) => f instanceof File), lus = neufs.length ? await lireTout(neufs, part(0, 1)) : [], l = [...fichiers.filter((f) => !(f instanceof File)), ...lus].filter((m) => ['video', 'image'].includes(m.genre)), son = morceau ? (await lireTout([morceau], part(0, 1)))[0] : null;
      if (!l.length) throw new Error(lus.avis ?? 'Choisis au moins une vidéo.'); await preparerMedias([...l, son].filter(Boolean), part(0.02, 0.5));
      const r = await construire({ modele: o.modele, clips: l, musique: son?.son ? son : null, vise: MODELES_AUTO[o.modele].un || MODELES_AUTO[o.modele].max ? 0 : o.vise, format: o.format, titre: titre.value, compteur: o.compteur, signe: o.signe }, (v, t) => e.avance(0.5 + v * 0.45, t)); await ouvrir(r.p, e); e.avance(1); e.fermer();
      const M = MODELES_AUTO[o.modele], n = r.kills; message(M.sansKills ? 'Ton montage est prêt. Tu peux tout changer.' : n ? `${n > 1 ? `${n} kills trouvés` : '1 kill trouvé'} : ton montage est prêt. Tu peux tout changer.` : 'Aucun kill écrit à l’écran : j’ai pris les passages les plus forts. Ajoute tes kills à la main dans « Kills ».', { duree: 8000 });
      if (morceau && !r.rythme) setTimeout(() => message('Cette musique n’a pas de rythme net : les coupes ne sont pas calées dessus.', { duree: 6000 }), 8200);
    } catch (x) { console.error(x); e.fermer(); message(x.message || 'Le montage n’a pas pu être fait.', { erreur: true }); }
  };
  const creer = bouton('Créer mon montage', lancer, { classe: 'principal', ic: 'baguette' }), d = h('dialog.fenetre.auto', { onclose: () => d.remove() }, h('h2', {}, 'Montage auto'), cartes, h('h3', {}, 'Tes clips'), zClips, h('h3', {}, 'Ta musique'), zMusique, titre, zReglages, h('div.actions', {}, bouton('Annuler', () => d.close(), { classe: 'discret' }), creer));
  document.body.append(d); majClips(); majMusique(); majReglages(); naitre(d); cartes.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
export { killsDe };
