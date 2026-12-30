# Marqueur de clips

Marque les moments forts d'un live Twitch depuis ton téléphone, puis retrouve-les dans la VOD.
HTML, CSS et JavaScript simples : aucun framework, aucune compilation.

- `public/` : l'appli, le seul dossier à mettre en ligne
- `public/montage/` : Braise, l'éditeur vidéo (adresse du site suivie de `/montage/`)
- `tests/` : tests des calculs et parcours complet dans un navigateur

## Commandes

```
npm start   # ouvrir l'appli en local
npm test    # lancer les tests (Playwright doit être installé)
```

## Mise en ligne sur Cloudflare

Projet Workers relié à ce dépôt : chaque envoi sur la branche de production met le site à jour.
`wrangler.jsonc` indique le dossier à publier.

| Réglage | Valeur |
| --- | --- |
| Build command | *(vide)* |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

## Modifier l'appli

Après chaque changement dans `public/`, augmente `VERSION` dans `public/sw.js` (`v1` → `v2`).
Sinon les téléphones gardent l'ancienne version. La nouvelle apparaît à la deuxième ouverture.

## Twitch

`public/config.js` contient le Client ID de l'application créée sur dev.twitch.tv (type Public, URL de
redirection : l'adresse du site avec `/` à la fin). Vide, l'appli marche sans Twitch.
Une fois connecté, le chrono suit le live et chaque marque crée un clip public de 60 s
(maximum de Twitch), envoyé 10 s après l'appui.

## Données

Tout est enregistré sur le téléphone (`localStorage`). Seuls les clips sont envoyés, à Twitch. Effacer les données du
site, ou changer d'adresse, fait perdre l'historique : pense à « Copier la liste ».

Police : Hanken Grotesk, licence SIL OFL (`public/hanken-licence.txt`).

## Braise, l'éditeur vidéo

Tout se passe dans le navigateur : rien n'est envoyé, il n'y a ni serveur, ni compte, ni filigrane.
Montages et fichiers importés sont gardés sur l'appareil (IndexedDB).

| Fichier (`public/montage/js/`) | Rôle |
| --- | --- |
| `projet.js` | Modèle et calculs : durées, courbes de vitesse, images clés |
| `moteur.js`, `shaders.js`, `texte.js` | Rendu WebGL 2, effets, transitions, images intermédiaires |
| `son.js` | Mélange, étirement sans changer la voix, débruitage, bruitages |
| `lecture.js` | Aperçu : lecture des vidéos et du son |
| `export.js`, `ecriture.js` | Création du fichier (WebCodecs), par tranches de 2 s |
| `detourage.js`, `soustitres.js` | IA sur l'appareil : MediaPipe et Whisper |
| `app.js`, `frise.js`, `panneaux.js`, `ui.js` | Interface |
| `plaque.js` | Le dessin animé de l'accueil |

- Export 4K 120 : HEVC si l'appareil sait l'encoder, sinon H.264, AV1 ou VP9. Chrome, Edge ou Safari récent. Si la puce s'arrête en route, seule la tranche en cours est refaite.
- Les sous-titres téléchargent le modèle Whisper depuis huggingface.co à la première utilisation (80 ou 250 Mo).
- `public/_headers` active le calcul sur plusieurs cœurs, utilisé par les sous-titres.
- L'éditeur se met à jour tout seul. Change `CACHE` dans `public/montage/sw.js` seulement si tu remplaces un fichier de `vendor/`, `polices/` ou `exemples/`.
- Bibliothèques incluses et licences : `public/montage/vendor/LICENCES.txt`.
- Design : noir, ivoire pour ce qui vient de l'utilisateur, ambre pour ce que l'appli crée ou règle. Chaque type de contenu a sa teinte sur la frise (`COULEURS` dans `frise.js`).
- Images d'exemple des filtres, effets et transitions : `public/montage/exemples/` (correspondance dans `panneaux.js`).
- Police : Mona Sans, licence SIL OFL (`public/montage/polices/mona-sans-licence.txt`). Icônes : Phosphor, licence MIT.
