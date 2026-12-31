// Voix off : on écrit, une voix lit. Tout se fabrique sur l'appareil ; le texte ne part nulle part.
import * as P from './projet.js';
import { h, bouton, curseur, choix, interrupteur, message, progression } from './ui.js';
import { importer } from './medias.js';
import { TEXTE_BASE, STYLES_SOUSTITRES } from './texte.js';
import { enPhrases, motsPlaces } from './dire.js';
import { wav } from './son.js';

/** Voix proposées : [place dans vendor/voix, prénom, genre]. Les trois autres voix du modèle prononcent moins bien le français. */
export const VOIX_OFF = [[1, 'Malik', 'homme'], [4, 'Noé', 'homme'], [2, 'Théo', 'homme'], [0, 'Hugo', 'homme'], [5, 'Léa', 'femme'], [7, 'Jade', 'femme'], [9, 'Inès', 'femme']];
const prenom = (i) => VOIX_OFF.find((v) => v[0] === i)?.[1] ?? 'Malik';
let ouvrier = null, numero = 0, repos, essai = null, dernier = null; const attentes = new Map();
const fermer = () => { clearTimeout(repos); ouvrier?.terminate(); ouvrier = null; };
/** Fabrique la voix : { son, cadence, morceaux }. */
function parler(x, suivi, signal) {
  clearTimeout(repos); ouvrier ??= Object.assign(new Worker(new URL('./voix-ouvrier.js', import.meta.url), { type: 'module' }), {
    onmessage: ({ data }) => { const t = attentes.get(data.n); if (!t) return; if (data.charge !== undefined || data.part !== undefined) return t.suivi(data); attentes.delete(data.n); if (data.erreur) t.non(data.erreur === 'Arrêté' ? null : new Error(data.erreur)); else t.oui(data.r); if (!attentes.size) repos = setTimeout(fermer, 45000); },
    onerror: (e) => { for (const t of attentes.values()) t.non(new Error(e.message || 'La voix s’est arrêtée')); attentes.clear(); fermer(); },
  });
  const n = ++numero; return new Promise((oui, non) => { attentes.set(n, { oui, non, suivi }); signal?.addEventListener('abort', () => { attentes.delete(n); fermer(); non(null); }, { once: true }); ouvrier.postMessage({ n, ...x }); });
}
/** Le fichier son d'un texte ; le dernier est gardé, pour écouter puis poser sans refaire. Renvoie null si on annule ou si rien ne se lit. */
async function fabriquer(o) {
  const phrases = enPhrases(o.texte); if (!phrases.length) { message('Écris d’abord ce que la voix doit dire.'); return null; } const cle = JSON.stringify([o.texte, o.voix, o.vitesse, o.prise]); if (dernier?.cle === cle) return dernier;
  const pr = progression('La voix lit ton texte'); pr.avance(null);
  try {
    const r = await parler({ phrases, voix: o.voix, vitesse: o.vitesse, prise: o.prise }, (d) => (d.part === undefined ? pr.avance(d.charge < 1 ? d.charge : null, d.charge < 1 ? `La première fois, les voix sont téléchargées (58 Mo) : ${Math.round(d.charge * 100)} %` : 'Préparation des voix') : pr.avance(d.part, ' ')), pr.signal);
    const b = new AudioBuffer({ length: r.son.length, numberOfChannels: 1, sampleRate: r.cadence }); b.copyToChannel(r.son, 0); return dernier = { cle, morceaux: r.morceaux, duree: b.duration, fichier: new File([wav(b)], 'Voix off.wav', { type: 'audio/wav' }) };
  } catch (e) { if (e) { console.error(e); message(`La voix n’a pas pu être créée. Vérifie ta connexion et réessaie. (${e.message})`, { erreur: true }); } return null; } finally { pr.fermer(); }
}
function jouer(source) { essai?.pause(); essai = new Audio(source instanceof Blob ? URL.createObjectURL(source) : source); if (source instanceof Blob) { const u = essai.src; setTimeout(() => URL.revokeObjectURL(u), 120000); } essai.play().catch(() => {}); return essai; }
const exemple = (i) => new URL(`../vendor/voix/exemples/${i}.m4a`, import.meta.url).href;

/** Pose la voix sur la frise, ou remplace celle de `ancien`. */
async function poser(app, o, son, debut, ancien) {
  const p = app.p, m = await importer(son.fichier, { nom: `Voix de ${prenom(o.voix)}` }); if (app.p !== p) return; const dit = { texte: o.texte, voix: o.voix, vitesse: o.vitesse, prise: o.prise, baisse: o.baisse, ecrit: o.ecrit, morceaux: son.morceaux };
  let c; if (ancien) { c = ancien; p.calques = p.calques.filter((x) => x.voixoff !== c.id); Object.assign(c, { media: m.id, de: 0, a: m.duree, dit }); } else { c = P.nouveauClip('son', { media: m.id, a: m.duree, debut, parole: true, dit }); p.sons.push(c); }
  if (o.ecrit) for (const g of P.grouperMots(motsPlaces(son.morceaux, c.vitesse), 4, 2.6)) p.calques.push(P.nouveauClip('texte', { ...TEXTE_BASE, modeMots: 'couleur', surligne: '#ffc247', ...STYLES_SOUSTITRES.pop.s, taille: 0.085, y: 0.24, voixoff: c.id, debut: c.debut + g.t0, a: g.t1 - g.t0, texte: g.mots.map((x) => x.m).join(' '), mots: g.mots.map((x) => ({ ...x, t0: x.t0 - g.t0, t1: x.t1 - g.t0 })) }));
  app.change(); app.fermerPanneau(); app.selectionner(c.id); message(ancien ? 'Voix remplacée.' : 'Voix posée sur la frise.'); app.jouerDe(c.debut, son.duree + 0.3);
}
let garde = { texte: '', voix: 1, vitesse: 1.1, baisse: true, ecrit: false };
try { Object.assign(garde, JSON.parse(localStorage.getItem('braise-voix') ?? '{}')); } catch { /* réglages illisibles : on repart des valeurs de départ */ }
export const voixoff = {
  titre: 'Voix off', aide: 'Écris ton texte, une voix le lit sur la vidéo.', corps: (app) => {
    const clip = app.clip, ancien = clip?.dit ? clip : null, texteClip = clip?.genre === 'texte' ? clip : null, o = { ...garde, prise: 0, ...(ancien ? ancien.dit : texteClip ? { texte: texteClip.texte.replace(/\n/g, ' '), ecrit: false } : {}) };
    const retenir = () => { if (!ancien && !texteClip) garde = { texte: o.texte, voix: o.voix, vitesse: o.vitesse, baisse: o.baisse, ecrit: o.ecrit }; else garde = { ...garde, voix: o.voix, vitesse: o.vitesse }; const { texte, ...x } = garde; localStorage.setItem('braise-voix', JSON.stringify(x)); };
    const z = h('textarea', { rows: 4, maxlength: 1500, placeholder: 'Regarde bien ce qui se passe à la fin…', 'aria-label': 'Texte à lire', oninput: () => { o.texte = z.value; retenir(); } }); z.value = o.texte;
    const debut = ancien ? ancien.debut : texteClip ? texteClip.debut : app.t, prete = async (fn) => { app.pause(); retenir(); const s = await fabriquer(o); if (s) await fn(s); };
    const voix = (g) => choix(VOIX_OFF.filter((x) => x[2] === g).map(([i, n]) => [i, n]), o.voix, (i) => { o.voix = i; for (const b of groupes.flatMap((g) => [...g.children])) b.setAttribute('aria-pressed', String(b.textContent === prenom(i))); retenir(); jouer(exemple(i)); }, { classe: 'quatre' }), groupes = [voix('homme'), voix('femme')];
    return [z, h('h3', {}, 'Voix d’homme'), groupes[0], h('h3', {}, 'Voix de femme'), groupes[1],
      curseur('Vitesse', { min: 0.8, max: 1.5, pas: 0.05, valeur: o.vitesse, defaut: 1.1, lire: (v) => `×${v.toFixed(2).replace('.', ',')}`, change: (v) => { o.vitesse = v; }, fin: retenir }),
      interrupteur('Baisser le jeu et la musique', o.baisse, (v) => { o.baisse = v; retenir(); }, 'Seulement pendant que la voix parle.'), !texteClip && interrupteur('Écrire aussi le texte à l’écran', o.ecrit, (v) => { o.ecrit = v; retenir(); }),
      h('div.actions', {}, bouton('Écouter', () => prete((s) => { jouer(s.fichier); }), { ic: 'jouer' }), bouton(ancien ? 'Remplacer la voix' : 'Poser la voix', () => prete((s) => poser(app, o, s, debut, ancien)), { classe: 'principal' })),
      bouton('Dire autrement', () => { o.prise = (o.prise ?? 0) + 1; prete((s) => { jouer(s.fichier); }); }, { classe: 'discret', title: 'La voix recommence avec un autre ton' }),
      h('p.aide', {}, 'Un mot mal dit ? Écris-le comme il s’entend, ou touche « Dire autrement ». Voix fabriquées par ordinateur : ne t’en sers pas pour tromper quelqu’un ou te faire passer pour lui. ', h('a', { href: new URL('../vendor/voix/LICENCE.txt', import.meta.url).href, target: '_blank', rel: 'noopener' }, 'Conditions d’usage'))].filter(Boolean);
  },
};
