// L'adresse de Braise. Une fois la nouvelle connue, l'ancienne propose d'y aller avec ses montages (demenager/).
/** Adresse à donner, sans rien derrière, par exemple « https://braise.pages.dev ». Vide : il n'y en a qu'une, celle où l'on est. */
export const NOUVELLE = '';
/** Empreinte de l'ancienne adresse, qui contient un nom : elle n'est écrite nulle part dans le site. */
const ANCIENNE = '06efe1c0996d217832023bb1772db75c441924e0dd7d704158056118aba69771';
export const estAncienne = async (origine) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(origine)))].map((x) => x.toString(16).padStart(2, '0')).join('') === ANCIENNE;
/** Adresse de l'éditeur, pour inviter un ami ou envoyer un modèle. */
export const lienBraise = () => (NOUVELLE ? `${NOUVELLE}/montage/` : new URL('./', location.href).href.split('#')[0]);
