# Marqueur de clips

Marque les moments forts d'un live Twitch depuis ton téléphone, puis retrouve-les dans la VOD.
HTML, CSS et JavaScript simples : aucun framework, aucune compilation.

- `public/` : l'appli, le seul dossier à mettre en ligne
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
