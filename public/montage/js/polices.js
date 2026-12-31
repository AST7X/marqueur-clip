// Polices des textes : plus de 150, chargées seulement quand on les voit ou qu'on s'en sert.
import { nouvelId } from './projet.js';
import { chargerStickersDe } from './stickers.js';
import { medias, enregistrer } from './medias.js';

const TABLE = {
  'Moderne': 'Poppins|Gabarito|Montserrat|Inter|Roboto|Open Sans|Lato|Raleway|Nunito|Quicksand|Outfit|DM Sans|Work Sans|Rubik|Manrope|Urbanist|Sora|Space Grotesk|Lexend|Plus Jakarta Sans|Figtree|Kanit|Barlow Condensed|Josefin Sans|Comfortaa|Varela Round|Syne|Unbounded',
  'Titres': 'Anton|Bebas Neue|Oswald|League Spartan|Archivo Black|Alfa Slab One|Passion One|Fjalla One|Teko|Russo One|Black Ops One|Bowlby One|Titan One|Luckiest Guy|Lilita One|Paytone One|Staatliches|Big Shoulders=big-shoulders-display|Dela Gothic One|Ultra|Bungee|Righteous|Syncopate|Rubik Mono One|Sigmar One|Shrikhand',
  'Élégantes': 'Playfair|Cinzel|Cormorant Garamond|DM Serif Display|Abril Fatface|Bodoni Moda|Lora|Merriweather|EB Garamond|Italiana|Marcellus|Prata|Yeseva One|Libre Baskerville|Fraunces|Instrument Serif|Gloock|Cinzel Decorative|Forum|Poiret One|Limelight|Roboto Slab',
  'Manuscrites': 'Pacifico|Permanent Marker|Dancing Script|Caveat|Satisfy|Great Vibes|Sacramento|Lobster|Kaushan Script|Courgette|Shadows Into Light|Indie Flower|Amatic SC|Gloria Hallelujah|Rock Salt|Covered Grace=covered-by-your-grace|Reenie Beanie|Homemade Apple|Yellowtail|Cookie|Parisienne|Allura|Alex Brush|Pinyon Script|Mr Dafoe|Patrick Hand|Architects Daughter|Sedgwick=sedgwick-ave-display|Knewave|Leckerli One',
  'Amusantes': 'Bangers|Fredoka|Baloo=baloo-2|Chewy|Boogaloo|Bubblegum Sans|Cherry Bomb One|Modak|Rubik Bubbles|Rubik Wet Paint|Rubik Glitch|Creepster|Nosifer|Frijole|Fontdiner Swanky|Sniglet|Slackey|Irish Grover|Love Ya=love-ya-like-a-sister|Londrina Solid|Freckle Face|DynaPuff|Chango|Galindo',
  'Rétro et futur': 'Press Start=press-start-2p|VT323|Silkscreen|Pixelify Sans|Orbitron|Audiowide|Michroma|Exo=exo-2|Oxanium|Rajdhani|Wallpoet|Share Tech Mono|Faster One|Monoton|Bungee Shade|Bungee Inline|Codystar|Zen Dots|Special Elite|Courier Prime|Space Mono|JetBrains Mono|Unifraktur=unifrakturmaguntia|Pirata One|MedievalSharp|New Rocker|Metal Mania|Rye|Sancreek|Holtwood=holtwood-one-sc|Vast Shadow',
};
export const CATEGORIES = Object.fromEntries(Object.entries(TABLE).map(([c, l]) => [c, l.split('|').map((x) => x.split('=')[0])]));
const FICHIERS = Object.fromEntries(Object.values(TABLE).flatMap((l) => l.split('|').map((x) => { const [n, f] = x.split('='); return [n, f ?? n.toLowerCase().replaceAll(' ', '-')]; })));
const chargees = new Map();
export const prete = (nom) => !FICHIERS[nom] && !nom?.startsWith?.('perso-') ? true : chargees.get(nom) === true;
/** Charge une police (une seule fois). Un échec réseau n'est pas définitif : on réessaiera. */
export function chargerPolice(nom) {
  const x = chargees.get(nom); if (x) return Promise.resolve(x === true || x);
  const perso = nom?.startsWith?.('perso-') && medias.get(nom.slice(6)), source = perso ? perso.fichier.arrayBuffer() : FICHIERS[nom] && `url(${new URL(`../polices/${FICHIERS[nom]}.woff2`, import.meta.url).href})`;
  if (!source) return Promise.resolve(false);
  const p = Promise.resolve(source).then((s) => new FontFace(nom, s).load()).then((f) => { document.fonts.add(f); chargees.set(nom, true); dispatchEvent(new Event('police')); return true; }, (e) => { chargees.delete(nom); console.warn('Police', nom, e); return false; });
  chargees.set(nom, p); return p;
}
export const policesDe = (p) => [...new Set(p.calques.map((c) => c.police).filter(Boolean))];
/** Tout ce qu'il faut pour dessiner les textes et les stickers d'un montage. */
export const chargerPolicesDe = (p) => Promise.all([...policesDe(p).map(chargerPolice), chargerStickersDe(p)]);
export const nomPolice = (nom) => (nom?.startsWith?.('perso-') ? medias.get(nom.slice(6))?.nom ?? 'Police perdue' : nom);
export const policesPerso = (p) => [...medias.values()].filter((m) => m.genre === 'police' && p.medias?.includes(m.id)).map((m) => `perso-${m.id}`);
/** Ajoute la police de l'utilisateur (.ttf, .otf, .woff, .woff2) ; elle est gardée avec le montage. */
export async function importerPolice(p, fichier) {
  const m = { id: nouvelId(), nom: fichier.name.replace(/\.\w+$/, ''), fichier, genre: 'police', duree: 0, son: false }, nom = `perso-${m.id}`;
  medias.set(m.id, m);
  if (!await chargerPolice(nom)) { medias.delete(m.id); throw new Error(`« ${fichier.name} » n’est pas une police lisible. Formats acceptés : TTF, OTF, WOFF, WOFF2.`); }
  (p.medias ??= []).push(m.id); await enregistrer(m).catch((e) => console.warn('Police non gardée', e));
  return nom;
}
