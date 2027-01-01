// Cloudflare Pages : l'adresse de Braise, sans rien derrière, ouvre l'éditeur.
export const onRequest = ({ request }) => Response.redirect(new URL('/montage/', request.url), 302);
