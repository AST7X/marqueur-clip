// Cloudflare Pages : la même connexion avec Google que serveur/index.js. Les autres fichiers sont servis sans passer par ici.
import serveur from '../../../serveur/index.js';

export const onRequest = ({ request, env }) => serveur.fetch(request, env);
