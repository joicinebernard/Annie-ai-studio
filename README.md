# Annie Studio — Fabrique de séries vidéo IA

De l'idée à la vidéo montée, étape par étape, dans l'ordre :

1. **Bienvenue** : choix de l'IA d'écriture (Claude, ChatGPT ou Grok, ce dernier pour le texte uniquement, jamais Grok Imagine), connexion, et **autorisation** donnée à Annie de prendre la main.
2. **Histoire** : à partir d'un **lien** (+ fichier vidéo pour qu'elle soit vraiment regardée et écoutée), d'une **phrase**, ou **inventée**. 6 propositions à chaque fois.
3. **Langue** : français, anglais, allemand, espagnol, portugais.
4. **Style** : 63 styles d'image, chacun avec son visuel (aperçus IA en option).
5. **Format** : 9:16, 16:9, 1:1, 4:5, 3:4, 4:3, 21:9.
6. **Durée** : libre (45, 1:30, 2 min, 1 h 10…).
7. **Résolution** : 720p, 1080p, 1440p, 4K.
8. **Production automatique** : scénario → personnages → images de référence → vidéos. Image et vidéo **côte à côte**, modifiables (consigne en une phrase, prompts, import), puis validation scène par scène.
9. **Montage** : coupe des blancs (silences), transitions automatiques, aperçu en direct.
10. **Sous-titres** : oui/non, 10 modèles, couleurs, animations (dégradé, mot à mot, karaoké, néon…), textes à l'écran (« Précédemment », « 1 semaine plus tard »…).
11. **Titre** : 3 propositions.
12. **Couverture** : 3 couvertures 3:4 demandées à ChatGPT Images.
13. **Enregistrer** : choix du dossier, rendu final + couverture (+ .srt, + rushes).

### Atelier Claude in Chrome (réglage par défaut)

Les images (ChatGPT) et les vidéos (**Grok Bot**, puis Grok Imagine seulement quand Grok Bot n'a plus de crédit) sont créées par **Claude in Chrome**, avec les abonnements de l'utilisateur :
1. À l'étape Production, autoriser le dossier **Téléchargements** (le site le surveille).
2. Copier les **consignes pour Claude** et les coller à Claude in Chrome.
3. Chaque fichier téléchargé est rangé tout seul, dans l'ordre, dans la bonne case (les fichiers `annie-…` sont ignorés). « ↻ Refaire » désigne l'élément que remplacera le prochain fichier.

Toujours disponibles : **← Retour / Continuer →**, frise des étapes cliquable, **Nouvelle série**, **Mes séries**, et **sauvegarde automatique** (coupure, batterie vide, veille : on reprend où on en était).

## Version artefact Claude

`artefact/index.html` est la même application, en artefact Claude (https://claude.ai/artifact/H4B66d6XWJ9zSpDNVZRBCG) :
Claude écrit directement (pas de compte Puter) ; la sauvegarde et les fichiers sont dans l'artefact ;
l'atelier passe par sa base (`atelier/job`, `atelier/statut`, `resultats/<clé>`) : Claude in Chrome y dépose chaque image et clip,
et l'artefact les range tout seul. L'export se fait par téléchargements confirmés.
Fichiers propres à l'artefact : `assets/store-artefact.js`, `assets/ai-artefact.js` (le reste est partagé avec le site).

## Lancer

Ouvrir `index.html` via un serveur web (ex. GitHub Pages, ou `python3 -m http.server` puis http://localhost:8000).
Navigateur conseillé : **Chrome ou Edge sur ordinateur** (choix du dossier d'enregistrement, export MP4).

Les IA passent par [Puter.js](https://puter.com) (compte gratuit ; l'usage des modèles est décompté sur le compte Puter de l'utilisateur).

## Fichiers

- `index.html`, `assets/app.css` : structure et design
- `assets/app.js` : parcours, production automatique, export
- `assets/engine.js` : moteur de montage (silences, transitions, sous-titres, rendu)
- `assets/ai.js` : connexion aux IA · `assets/store.js` : sauvegarde · `assets/data.js` : styles, formats, modèles
- `archive/annie-ai-studio-v4.html` : l'ancienne version
