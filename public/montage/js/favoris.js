// Favoris et recherche : la même étoile et la même loupe pour tous les choix (filtres, effets, polices, stickers, sons…).
import { h, icone, message } from './ui.js';
import { verser, lancer, suivreCases, REBOND } from './elan.js';

const CLE = 'braise-favoris'; let tous = {}; try { tous = JSON.parse(localStorage.getItem(CLE)) ?? {}; } catch {}
export const favorisDe = (groupe) => tous[groupe] ?? [];
export const estFavori = (groupe, id) => favorisDe(groupe).includes(String(id));
/** Ajoute ou enlève un favori. Le dernier ajouté passe devant. */
export function basculerFavori(groupe, id) {
  const k = String(id), oui = !estFavori(groupe, k), premier = oui && !Object.values(tous).some((l) => l.length); tous[groupe] = favorisDe(groupe).filter((x) => x !== k); if (oui) tous[groupe].unshift(k);
  try { localStorage.setItem(CLE, JSON.stringify(tous)); } catch {} if (premier) message('Ajouté. Retrouve tes favoris ici, dans « Favoris », ou dans l’outil « Rechercher ».', { duree: 6000 }); return oui;
}
/** Les favoris d'une liste [id, nom, …], dans l'ordre où on les a choisis. */
export const favorisParmi = (groupe, liste) => favorisDe(groupe).map((k) => liste.find((x) => String(x[0]) === k)).filter(Boolean);

/** Étoile posée sur un choix. */
export function etoile(groupe, id, nom) {
  const dire = (oui) => { b.setAttribute('aria-pressed', String(oui)); b.setAttribute('aria-label', oui ? `Enlever ${nom} des favoris` : `Mettre ${nom} en favori`); b.replaceChildren(icone(oui ? 'etoilepleine' : 'etoile')); };
  const b = h('button.etoile', { type: 'button', onclick: (e) => { e.stopPropagation(); const oui = basculerFavori(groupe, id); dire(oui); if (oui) verser(b, b.firstElementChild, icone('etoile')); else lancer(b, [{ scale: 0.7 }, { scale: 1 }], REBOND); } }); dire(estFavori(groupe, id)); return b;
}
/** Un choix et son étoile, côte à côte dans la même case. */
export const tuile = (bouton, groupe, id, nom) => (groupe && id !== null ? h('div.tuile', {}, bouton, etoile(groupe, id, nom)) : bouton);

// ---------- Recherche ----------
/** Sans accents ni majuscules : « Éclair » et « eclair » se valent. */
export const plat = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/[’'\-_/\n]/g, ' ').replace(/\s+/g, ' ').trim();
// Ce qu'on tape n'est pas toujours le nom écrit dans l'appli
const VOISINS = [
  ['kill', 'tir', 'elim', 'elimination', 'impact', 'degats', 'touche', 'spas', '200', 'viseur', 'mort'], ['headshot', 'tete', 'viseur'], ['pompe', 'pump', 'spas', 'shotgun', 'fusil', 'tir'], ['fortnite', 'spas', 'pompe', 'bouclier', 'elim', 'butin', 'degats', 'top 1', 'victoire', 'royale'],
  ['shake', 'secousse', 'tremblement', 'tremble', 'trembler', 'epaule'], ['zoom', 'approche', 'pulse', 'grossir'], ['flou', 'blur'], ['glitch', 'bug', 'numerique', 'rvb', 'parasite'], ['vieux', 'retro', 'vintage', 'vhs', 'super 8', 'camescope', 'argentique', 'annees 90'],
  ['noir et blanc', 'gris', 'noirblanc', 'bw'], ['cine', 'cinema', 'film', 'blockbuster', 'hollywood'], ['nuit', 'sombre', 'dark', 'noir', 'nocturne'], ['lumiere', 'flash', 'eclair', 'lueur', 'neon', 'brille', 'glow'], ['feu', 'flamme', 'fire', 'braise', 'chaud'], ['froid', 'glace', 'neige', 'bleu', 'hiver'],
  ['rire', 'mdr', 'lol', 'drole', 'ptdr', 'haha', 'marrant', 'fun'], ['triste', 'pleure', 'larmes', 'sad'], ['colere', 'enerve', 'rage', 'furieux'], ['coeur', 'amour', 'love', 'aime', 'like'], ['argent', 'money', 'billets', 'riche', 'dollar', 'cash'], ['abonne', 'abonnement', 'suivre', 'follow', 'subscribe'],
  ['fleche', 'arrow', 'montre'], ['whoosh', 'woosh', 'swoosh', 'passage'], ['explosion', 'boum', 'boom', 'bombe'], ['bruit', 'son', 'sound'], ['ecriture', 'police', 'font', 'lettres'], ['manuscrit', 'main', 'signature'], ['ralenti', 'slow', 'slowmo', 'vitesse', 'accelere', 'speed', 'velocity'],
].map((l) => l.map(plat));
const SENS = (() => { // émojis : ce qu'ils veulent dire
  const m = new Map(), t = `😂 🤣 rire mdr lol drôle pleurer de rire|😭 😢 🥺 triste pleure larmes sad|💀 ☠️ mort crâne mdr dead|🤯 choc tête explose incroyable|😎 cool lunettes stylé boss|🥶 froid gelé ice cold|🥵 chaud transpire|🤡 clown nul|😱 😮 peur choc cri surprise|😡 🤬 😤 👿 colère énervé rage insulte|🥳 🎉 🎊 fête bravo anniversaire|😍 🥰 😘 amour amoureux bisou cœur|🤔 🧐 🤨 réfléchit doute question|🙄 😏 😬 gêné sourire en coin|🤮 🤢 vomi dégoût|😴 💤 dodo dort sommeil|🤑 💸 💰 💵 argent riche billets money|🤓 intello nerd|🥸 déguisé|🫡 salut chef|🫣 🙈 cache yeux singe|🤭 🤫 chut secret|😈 👻 👽 🎃 diable fantôme halloween alien|🤖 robot|💩 caca|🙉 🙊 🐵 singe|👍 👌 ok pouce bien oui valide|👎 nul non pouce|👏 🙌 bravo applaudir|🙏 merci prière|💪 force muscle|👉 👈 👆 👇 ☝️ doigt montre flèche|👋 salut coucou bonjour|🤘 🤙 ✌ rock paix signe|🤞 chance|🤝 accord poignée main|🤌 italien|👊 ✊ poing check|🫶 ❤ ❤️ 💖 💘 💕 cœur amour love|💔 cœur brisé|👀 yeux regarde|🧠 cerveau intelligent génie|🔥 feu flamme chaud fire|💯 cent parfait|⚡ éclair foudre électrique|⭐ 🌟 ✨ étoile brille|💥 💢 boum explosion impact|💨 vite vent fumée|💦 🌊 eau|👑 roi couronne king goat|🏆 🥇 trophée gagné victoire top 1 champion|🎯 cible précis headshot viseur|🎮 🕹️ manette jeu gaming|🚀 fusée vite|🚨 alerte police sirène|🔔 📢 cloche notification annonce abonne|💣 🧨 bombe explosion|💎 diamant|🐐 chèvre goat meilleur|🐍 serpent traître|🦄 licorne|🐸 grenouille|🐶 🐱 chien chat|🦈 requin|🎵 🎶 🎤 🎧 musique son chant|🎁 cadeau noël|🍿 popcorn cinéma|🍕 🍔 🍟 manger pizza burger|🌈 arc en ciel|🌙 nuit lune|🌍 monde terre|🎄 noël sapin|⏰ ⌛ ⏳ temps heure réveil attend|💡 idée lumière|🔒 🔑 cadenas secret clé|📱 téléphone|📸 📷 photo|🎬 🎥 film vidéo clap action|🔮 magie avenir|🎲 dé hasard chance|⚽ 🏀 foot basket sport ballon|✅ oui valide coche|❌ ⛔ 🚫 non faux interdit|❓ ❗ ‼️ question exclamation attention|⚠️ attention danger`;
  for (const l of t.split('|')) { const mots = l.split(' '), e = mots.filter((x) => !/^[\p{L}\d]/u.test(x)), sens = mots.filter((x) => !e.includes(x)).join(' '); for (const x of e) m.set(x, `${m.get(x) ?? ''} ${sens}`); } return m;
})();
export const sensEmoji = (e) => SENS.get(e) ?? SENS.get(`${e}\ufe0f`) ?? SENS.get(e.replace('\ufe0f', '')) ?? '';
/** Cherche dans une liste [id, nom, famille, mots en plus]. Les noms qui commencent par ce qu'on tape passent devant. */
export function chercher(q, liste) {
  const mots = plat(q).split(' ').filter(Boolean); if (!mots.length) return []; const larges = mots.map((m) => new Set(m.length < 3 ? [] : VOISINS.filter((l) => l.some((x) => x === m || (m.length > 3 && x.startsWith(m)))).flat()));
  const note = ([id, nom, famille, plus]) => {
    const n = plat(nom), tout = ` ${n} ${plat(famille)} ${plat(plus)} ${plat(id)} `; let s = 0;
    for (const [i, m] of mots.entries()) { if (n.startsWith(m)) s += 6; else if (` ${n}`.includes(` ${m}`)) s += 5; else if (tout.includes(` ${m}`)) s += 3; else if ([...larges[i]].some((v) => tout.includes(` ${v}`))) s += 2; else if (m.length > 2 && tout.includes(m)) s += 1; else return 0; } return s;
  };
  const l = liste.map((x, i) => [note(x), i, x]).filter((x) => x[0]).sort((a, b) => b[0] - a[0] || a[1] - b[1]), r = l.map((x) => x[2]); r.note = l[0]?.[0] ?? 0; return r;
}

/** Rangée de familles qui défile, avec une loupe et les favoris quand `chercher` est donné : chercher(texte) montre les résultats. */
export function familles(noms, choisie, change, trouver = null) {
  let ici = choisie, z = null; const suite = () => { const p = (z ?? d).closest('#panneau, dialog'); if (p) suivreCases(p); }, d = h('div.familles', { role: 'tablist' }), onglet = (n, dedans = n) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(n === ici), onclick: (e) => { ici = n; for (const b of d.children) b.setAttribute('aria-selected', String(b === e.currentTarget)); change(n); suite(); } }, dedans);
  const l = noms.map((n) => onglet(n)); if (trouver) l.splice(noms[0] === 'Tout' ? 1 : 0, 0, onglet('Favoris', [icone('etoile'), h('span', {}, 'Favoris')])); d.append(...l);
  requestAnimationFrame(() => { const b = d.querySelector('[aria-selected=true]'); if (b) d.scrollLeft = b.offsetLeft - 40; }); if (!trouver) return d;
  const champ = h('input', { type: 'search', placeholder: 'Rechercher', 'aria-label': 'Rechercher', enterkeyhint: 'search', oninput: () => { if (champ.value.trim()) trouver(champ.value); else change(ici); suite(); }, onkeydown: (e) => { if (e.key === 'Enter') champ.blur(); if (e.key === 'Escape') { e.stopPropagation(); ouvrir(false); } } });
  const loupe = h('button.chercheur', { type: 'button', 'aria-label': 'Rechercher', onclick: () => ouvrir(true) }, icone('chercher')), fermer = h('button.chercheur', { type: 'button', 'aria-label': 'Fermer la recherche', onclick: () => ouvrir(false) }, icone('fermer')); z = h('div.rangee-familles', {}, loupe, d);
  const ouvrir = (oui) => {
    z.replaceChildren(...(oui ? [champ, fermer] : [loupe, d])); if (oui) { champ.focus({ preventScroll: true }); lancer(champ, [{ clipPath: 'inset(0 calc(100% - 42px) 0 0 round 21px)' }, { clipPath: 'inset(0 0 0 0 round 6px)' }]); lancer(fermer, [{ opacity: 0, rotate: '-90deg', scale: 0.5 }, { opacity: 1, rotate: '0deg', scale: 1 }]); } else { lancer(d, [{ transform: 'translateX(46px)', opacity: 0 }, { transform: 'none', opacity: 1 }]); lancer(loupe, [{ scale: 0.6 }, { scale: 1 }], REBOND); if (champ.value) { champ.value = ''; change(ici); } }
  }; return z;
}
export const RIEN = 'Rien trouvé. Essaie un mot plus court.', VIDE = 'Pas encore de favori ici. Touche l’étoile d’un choix pour le garder.';
