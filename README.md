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

Tout se passe dans le navigateur : sans se connecter, rien n'est envoyé. Le compte Google est facultatif (voir plus bas). Pas de filigrane.
Montages et fichiers importés sont gardés sur l'appareil (IndexedDB).

| Fichier (`public/montage/js/`) | Rôle |
| --- | --- |
| `projet.js` | Modèle et calculs : durées, courbes de vitesse, images clés |
| `moteur.js`, `shaders.js` | Rendu WebGL 2 : effets, filtres, transitions, flou de mouvement, images intermédiaires |
| `rendu.js`, `panneau-rendu.js` | Rendu IA : agrandissement ×2 par réseau de neurones (WebGL 2, par morceaux) puis lumière et matières. « 4K HDR » : contraste local par échelle, couleur renforcée plus que la lumière. Style TikTok |
| `relief.js`, `relief-ouvrier.js`, `sol.js`, `realisme.js` | « Ultra réaliste » (par défaut) : distance de chaque point (Depth Anything V2), mouvement du sol, puis soleil, ombres, herbe, feuilles, brume et couleurs de photo. À l'arrêt, une image qui reste à l'écran est mesurée ainsi ; l'export mesure tout. La dose de HDR dépend de la zone : presque rien sur le personnage, le ciel et les arbres |
| `fidele.js` | Finition de « Ultra réaliste » : le même jeu, à la même heure, en plus net et plus profond. L'image d'origine fixe les couleurs et la lumière de chaque matière, le relief n'apporte que les textures et le modelé ; les contours noirs s'effacent, le contraste suit une courbe de photo, le ciel garde sa couleur et gagne en profondeur |
| `propre.js` | Nettoyage d'une vidéo trop compressée, avant « Ultra réaliste », en lecture, en pause et à l'export : mesure les carrés de 16 points là où ils se voient, lisse le long des lignes du dessin, puis resserre les bords. Un clip propre ne change presque pas |
| `ambiance.js` | La lumière de cinéma du style « Coucher de soleil », posée après le relief : ciel de fin de journée, verts profonds, liseré de lumière, lueur des tirs, des boucliers et des explosions. La clarté du clip, lue une fois sur ses vignettes, dit s'il fait jour ou nuit. « Plein soleil » est le même style sans elle |
| `elan.js` | Les mouvements de l'appli, tous avec du ressort : pastille d'un choix qui s'étire et se rattrape, interrupteurs élastiques, bulle d'un réglage et rangées qui penchent selon la vitesse, fenêtres qui naissent du bouton touché, bouton qui devient la barre d'avancement, étoile qui se remplit. Rien ne tourne au repos ; l'entrée des vignettes suit le défilement lui-même (CSS) |
| `relief-vite.js` | Le même relief, estimé en 10 ms d'après l'image seule (ciel, horizon, personnage) : « Ultra réaliste » se voit dès qu'on le touche, et la lecture en tire ses couleurs. Le ciel qu'il reconnaît corrige aussi le relief mesuré |
| `matieres-vives.js`, `relief-vite-ouvrier.js` | Les matières pendant la lecture : le mouvement se mesure sur une image de 256 points, l'herbe, les feuilles, le bois et le tissu se déplacent avec lui, et le relief est estimé deux fois par seconde à côté de la page. Une matière trop étirée s'efface ; si l'appareil ne suit pas, il ne reste que les couleurs |
| `apercu-vif.js`, `prerendu.js` | Style pendant la lecture : une table de couleurs apprise sur quelques vignettes, en une seule étape ; ou la lecture complète (« qualité finale »), calculée d'avance à partir du relief mesuré |
| `personnage.js`, `arbres.js`, `affichage.js`, `ciel.js`, `matieres.js` | Ce que « Ultra réaliste » doit reconnaître : le personnage, le vrai ciel (une mer vue d'en haut n'en est pas), le mouvement propre aux arbres, les panneaux du jeu qui vont et viennent ; et les matières posées sur l'image (`vendor/matieres/`) |
| `fond.js` | Analyses en arrière-plan : file, reprise après fermeture de la page. Sur un téléphone, elles partent toutes seules dès que la main s'arrête, et laissent la place à la lecture ; un chargement arrêté avec la croix ne revient pas de lui-même |
| `finale.js` | La pastille du chargement : un seul pourcentage pour l'analyse puis la lecture complète, le temps qui reste, et « aperçu rapide » tant que la lecture n'a pas la qualité finale |
| `description.js` | La description à coller sous la vidéo après l'export : une phrase qui va avec le montage, cinq hashtags au plus, et ceux de la personne retenus d'une fois sur l'autre |
| `mots-kills.js`, `lecture-ouvrier.js`, `kills.js`, `effets-kills.js`, `panneau-kills.js` | Kills : lit l'écran du jeu (PaddleOCR, `vendor/lecture`), comprend les annonces en plusieurs langues, puis pose zooms, sons, stickers, ralentis et compteur sur chaque kill |
| `apercu-kill.js` | Les effets de kill montrés avant de choisir : quelques images du premier kill, rejouées en petit avec chaque effet |
| `rythme-montage.js`, `panneau-rythme.js` | Rythme : trouve les temps et les temps forts de la musique, déplace un peu le bord des clips pour que les coupes et les kills tombent dessus, et pose un petit effet à chaque temps fort |
| `meilleurs-moments.js`, `moments.js`, `extraire.js` | Meilleurs moments : cherche les kills d'une longue partie par tranches d'une minute (la recherche reprend où elle s'est arrêtée), choisit les passages, les recopie sans perte dans de petits fichiers et en fait un montage chacun. La partie entière n'est pas gardée |
| `plan-montage.js`, `montage-auto.js` | Montage auto : tempo de la musique, choix des passages, coupes et kills calés sur les temps, modèles |
| `miniature.js` | Miniature TikTok ou YouTube : choix de l'image, personnage détaché, titre, enregistrée ou mise au début |
| `marque.js` | Intro et fin au pseudo de la personne (gardé dans `localStorage`, clé `braise-marque`), posées en un geste ou par le montage auto |
| `dire.js`, `voix-ouvrier.js`, `voix-off.js` | Voix off : texte préparé (nombres, argot), lu sur l'appareil par Supertonic 2 (`vendor/voix`, 58 Mo chargés à la première utilisation), jeu et musique baissés pendant qu'elle parle |
| `favoris.js`, `panneau-recherche.js` | Favoris (étoiles) et recherche dans tout l'éditeur |
| `version.txt` | Numéro de version, à augmenter à chaque mise en ligne avec `VERSION` dans `app.js` : les pages restées ouvertes proposent alors la mise à jour |
| `camera.js`, `panneau-facecam.js` | Facecam : trouve la caméra du joueur (un visage qui reste en place, puis le bord de son cadre), la met au-dessus du jeu en vertical. Tout vient de la même image : rien n'est décodé en plus, et le style ne touche pas le visage |
| `mes-modeles.js`, `panneau-modeles.js` | « Mes modèles » : prend le style d’un montage sans ses vidéos, le remet sur un autre en un geste annulable. Gardé sur l’appareil. Le lien à envoyer (`#modele=…`, compressé) ne contient ni vidéo, ni texte, ni pseudo ; tout ce qui vient d’un lien est contrôlé champ par champ. |
| `cadrage.js` | Repère et coupe les bandes noires d'une vidéo quand on change de format |
| `texte.js`, `polices.js` | Textes, effets, bulles, modèles animés, 161 polices chargées à la demande |
| `stickers.js` | 241 stickers animés : 110 dessinés en direct (texte et couleurs modifiables) et 131 emojis 3D en planches d'images (`vendor/stickers/`) |
| `etalonnage.js` | Couleur : roues, courbes, teintes, LUT, réglage automatique, accord entre deux clips |
| `analyse.js`, `stabilisation.js` | Stabilisation, suivi d'un objet ou d'une personne, changements de plan |
| `son.js` | Mélange, étirement sans changer la voix, débruitage, égaliseur, volume automatique, bruitages |
| `adresse.js`, `demenager/` | Changement d’adresse : bandeau sur l’ancienne, puis copie des montages d’un onglet à l’autre, sans passer par internet |
| `compte.js`, `drive.js`, `identifiant.js` | Compte Google facultatif : bouton, sauvegarde des montages dans le Drive de la personne, envoi des vidéos par morceaux |
| `absents.js` | Montage dont des fichiers ne sont pas sur l'appareil : les reprendre dans le Drive ou les rechoisir |
| `medias.js`, `preparation.js` | Fichiers importés et préparation avant le montage : vignettes, forme d'onde, version légère |
| `lecture.js` | Aperçu : lecture des vidéos et du son |
| `nette.js` | En pause, l'image exacte de la vidéo d'origine à la place de la version légère, même quand le décodeur du téléphone refuse ou se bloque |
| `export.js`, `ecriture.js` | Création du fichier (WebCodecs), par tranches de 2 s |
| `detourage.js`, `decoupe.js`, `panneau-fond.js`, `soustitres.js` | IA sur l'appareil : personne, objet peint au pinceau et suivi, chroma key (MediaPipe) ; sous-titres (Whisper) |
| `app.js`, `frise.js`, `panneaux.js`, `panneau-*.js`, `vignettes.js`, `ui.js` | Interface |
| `plaque.js` | La vidéo de l'accueil : la même scène à 30, 60 ou 120 images par seconde, au ralenti. S'arrête toute seule pour ne pas chauffer le téléphone |

- Export 4K 120 : HEVC si l'appareil sait l'encoder, sinon H.264, AV1 ou VP9. Chrome, Edge ou Safari récent. Si la puce s'arrête en route, seule la tranche en cours est refaite.
- Avant d'entrer dans le montage, les vidéos lourdes (4K, 60 images par seconde et plus, images complètes trop rares) sont copiées en 1080p (720p sans encodeur rapide) pour l'aperçu. En pause, l'image affichée vient de l'original, et l'export aussi.
- « Ultra réaliste » analyse chaque clip une seule fois (réseau de 21 Mo une fois compressé, chargé à la première utilisation) ; le résultat est gardé avec le fichier.
- Les modèles d'IA sont en `.gz` dans `vendor/` et ouverts par `js/modeles.js` : Cloudflare ne compresse pas ces fichiers lui-même et refuse ceux de plus de 25 Mo, d'où ceux coupés en deux.
- Les sous-titres téléchargent le modèle Whisper depuis huggingface.co à la première utilisation (80 ou 250 Mo).
- `public/_headers` active le calcul sur plusieurs cœurs, utilisé par les sous-titres, et dit aux navigateurs de garder `vendor/`, `polices/` et `exemples/` pour de bon : un fichier de ces dossiers ne change jamais. Pour en remplacer un, donne-lui un nouveau nom et note l'ancien dans `PERIMES` (`sw.js`).
- L'accueil se charge en premier, les panneaux ensuite : les listes `demanderTout` et `demanderSuite` de `index.html` doivent suivre les `import` (vérifié par `tests/version.test.js`).
- L'éditeur se met à jour tout seul.
- Bibliothèques incluses et licences : `public/montage/vendor/LICENCES.txt`.
- Design : noir, ivoire pour ce qui vient de l'utilisateur, ambre pour ce que l'appli crée ou règle. Chaque type de contenu a sa teinte sur la frise (`COULEURS` dans `frise.js`).
- Images d'exemple des filtres, effets et transitions : `public/montage/exemples/` (correspondance dans `vignettes.js`).
- Vidéo de l'accueil : `exemples/porsche-1.mp4` (une seconde, mise en boucle par `plaque.js`), d'après un modèle 3D de Karol Miklas, CC BY 4.0 (`exemples/porsche-licence.txt`).
- Police de l'interface : Mona Sans, licence SIL OFL (`public/montage/polices/mona-sans-licence.txt`). Polices des textes : `public/montage/polices/LICENCES.txt`. Icônes : Phosphor, licence MIT. Stickers 3D : Fluent Emoji de Microsoft, licence MIT.

### Connexion avec Google

`serveur/index.js` est le seul code qui tourne chez Cloudflare. Il ne répond qu'à `/montage/google/…` et ne garde rien : l'autorisation
de Google est chiffrée dans un cookie que la page ne peut pas lire. Les fichiers vont directement de l'appareil au Drive, avec l'accès
`drive.file` (seulement les fichiers créés par Braise). Un montage changé sur deux appareils à la fois est gardé en deux versions.

Pour l'activer :

1. Sur console.cloud.google.com : un projet, l'API « Google Drive » activée, puis un client OAuth de type « Application Web ».
   URI de redirection autorisé : `https://marqueur-clip.hassanecoulibaly2012.workers.dev/montage/google/retour`. Page de confidentialité : `/montage/confidentialite/`.
   Audience « Externe », puis « Publier l'application » (en mode test, Google déconnecte tout le monde au bout de 7 jours).
2. Dans Cloudflare, sur le Worker `marqueur-clip` : une variable de type « Secret » nommée `GOOGLE_SECRET`, avec le code secret du client. Il ne doit jamais être dans ce dépôt.
3. L'identifiant du client (public) dans `public/montage/js/identifiant.js`. Tant qu'il est vide, le bouton n'apparaît pas.

Essais : `node tests/outils.cjs google` (deux appareils, un faux Google en mémoire) et `tests/google.test.js` (le serveur).

### Une adresse au nom de Braise

Le même dépôt peut aussi être servi par un projet Cloudflare **Pages**, dont l'adresse est `https://<nom du projet>.pages.dev` et ne contient pas le nom du compte.

1. Projet Pages relié à ce dépôt : branche de production `claude/dreamy-goodall-t0lph3`, commande `exit 0`, dossier `public`. `functions/` y reprend `serveur/index.js` pour Google et envoie `/` vers `/montage/` ; le Worker l'ignore.
2. Secret `GOOGLE_SECRET` dans les réglages du projet, et `https://<nom>.pages.dev/montage/google/retour` ajouté aux URI de redirection chez Google.
3. `NOUVELLE` dans `js/adresse.js` : l'ancienne adresse affiche alors un bandeau, et les liens partagés donnent la nouvelle.

Un navigateur range les données par adresse : sans rien faire, les montages restent à l'ancienne. `demenager/` s'ouvre aux deux adresses et les passe d'un onglet à l'autre (`postMessage`, origines vérifiées), sans rien effacer. Cette page n'est pas isolée (`_headers`), sinon les deux onglets ne pourraient pas se parler.
