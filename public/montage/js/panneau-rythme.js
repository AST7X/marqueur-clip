// Panneau « Rythme » : trouve les temps de la musique, cale les coupes et les kills dessus, et pose un petit effet à chaque temps fort.
import * as P from './projet.js';
import { h, bouton, choix, message, progression } from './ui.js';
import { medias } from './medias.js';
import { ecouterTout } from './son.js';
import { tempsDe, tempsDuMontage, musiques, calerMontage, justesse, battre, BATTEMENTS } from './rythme-montage.js';

const donnees = (id) => medias.get(id), o = { sur: 'temps' }, pl = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
/** Cherche les temps des musiques qui n'ont pas encore été écoutées. Renvoie faux si c'est arrêté. */
async function trouver(app, l) {
  const pr = progression('Recherche du rythme'); pr.avance(0);
  try { for (const [i, c] of l.entries()) { const m = medias.get(c.media), e = await ecouterTout(m, 0.1, { suivi: (v) => pr.avance((i + v) / l.length), signal: pr.signal }); if (pr.signal.aborted) return false; const r = tempsDe(e?.frappes ?? [], 0, m.duree); Object.assign(c, { rythme: r.temps, forts: r.forts, tempo: r.regulier ? Math.round(60 / r.periode) : 0 }); } return true; }
  catch (e) { if (pr.signal.aborted) return false; console.error(e); message('Cette musique n’a pas pu être écoutée.', { erreur: true }); return false; } finally { pr.fermer(); }
}
/** Ouvre le panneau, en écoutant d'abord la musique si besoin. */
export async function ouvrirRythme(app) { const p = app.p, l = musiques(p, donnees).filter((c) => !c.rythme || !c.forts); if (l.length) { app.pause(); if (await trouver(app, l) && app.p === p) app.change(); } if (app.p === p) app.panneau('rythme'); }
export const rythme = {
  titre: 'Rythme', aide: 'Tes coupes et tes kills tombent pile sur la musique.', corps: (app) => {
    const p = app.p, l = musiques(p, donnees), refaire = () => { app.change(); app.panneau('rythme'); };
    if (!l.length) return [h('p.aide', {}, 'Ajoute d’abord une musique. Braise écoute où elle tape, puis cale ton montage dessus.'), bouton('Importer une musique', () => app.importer('son'), { ic: 'musique', classe: 'plein' })];
    if (l.some((c) => !c.rythme)) return bouton('Trouver le rythme', () => ouvrirRythme(app), { ic: 'rythme', classe: 'plein' });
    const r = tempsDuMontage(p, donnees), tempo = l.find((c) => c.tempo)?.tempo, j = justesse(p, donnees, r); if (r.temps.length < 2) return [h('p.aide', {}, 'Aucun rythme net dans ce son. Essaie avec une musique qui a une batterie ou des basses.'), bouton('Importer une autre musique', () => app.importer('son'), { ic: 'musique' })];
    const tout = j.coupes === j.surCoupes && j.kills === j.surKills, etat = [j.surCoupes && (tout ? pl(j.coupes, 'coupe') : `${pl(j.surCoupes, 'coupe')} dont ${j.coupes} dessus`), j.surKills && (tout ? pl(j.kills, 'kill') : `${pl(j.surKills, 'kill')} dont ${j.kills} dessus`)].filter(Boolean).join(', ');
    return [h('p.tempo', {}, h('strong', {}, tempo ? `${tempo} BPM` : pl(r.temps.length, 'temps').replace('tempss', 'temps')), h('span', {}, etat ? (tout ? `Tout tombe sur la musique : ${etat}.` : `${etat}.`) : 'Ajoute d’autres clips ou trouve tes kills : Braise les calera dessus.')),
      h('h3', {}, 'Couper'), choix([['temps', 'Sur chaque temps'], ['forts', 'Sur les temps forts']], o.sur, (v) => { o.sur = v; }),
      bouton('Caler mes coupes et mes kills', () => {
        app.pause(); const s = calerMontage(p, donnees, o.sur); if (!s) return message('La musique s’arrête avant ton montage.'); if (p.battement) battre(p, donnees, p.battement); refaire(); const fait = [s.coupes && pl(s.coupes, 'coupe'), s.kills && pl(s.kills, 'kill')].filter(Boolean).join(' et '), reste = s.surCoupes - s.coupes + s.surKills - s.kills;
        message(fait ? `${fait} sur la musique.${reste ? ` ${reste > 1 ? `${reste} sont trop loin` : 'Un est trop loin'} d’un temps pour bouger sans que ça se voie.` : ''}` : 'Rien à caler pour l’instant : ajoute des clips ou trouve tes kills.', { duree: 6000, ...(fait && { action: ['Voir', () => { app.aller(0); app.jouer(); }] }) });
      }, { ic: 'rythme', classe: 'plein' }), h('p.aide', {}, 'Le début et la fin des clips bougent d’une fraction de seconde. « Annuler » remet tout comme avant.'),
      h('h3', {}, 'À chaque temps fort'), choix([['', 'Rien'], ...Object.entries(BATTEMENTS).map(([k, [nom]]) => [k, nom])], p.battement ?? '', (v) => { app.pause(); const n = battre(p, donnees, v); refaire(); if (v) { const t = tempsDuMontage(p, donnees).forts[0] ?? 0; if (n) app.jouerDe(Math.max(0, t - 0.3), 4); else message('Aucun temps fort pendant ta vidéo.'); } }, { classe: 'large' })];
  },
};
