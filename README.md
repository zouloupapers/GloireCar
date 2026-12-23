# GloireCar

Jeu de course de voitures en ligne, dans le navigateur, sur PC.
Jusqu'à **3 pilotes en même temps**, chacun chez soi.

Fait en **HTML, CSS et JavaScript**, sans installation ni serveur à gérer.

## Jouer

1. Ouvre `index.html` dans Chrome, Edge ou Firefox (ou la page GitHub Pages du jeu).
2. Entre ton **nom** et ton **pseudo**.
3. **Choisis ton pilote** : chacun a sa voiture et ses points forts (vitesse, accélération, maniabilité).
4. Dans le **salon**, envoie le **code** (ou le lien) à 2 amis. Ils le collent dans « Rejoindre ».
5. L'hôte choisit le circuit et le nombre de tours, puis lance la course.

Sans amis connectés, l'hôte peut aussi lancer la course seul pour s'entraîner.

### Touches

| Action | Touches |
| --- | --- |
| Accélérer | ↑ ou Z / W |
| Freiner, reculer | ↓ ou S |
| Tourner | ← → ou Q / D (A / D en QWERTY) |
| Turbo | Espace |
| Pause / menu | Échap |
| Couper / remettre le son | M |

## Circuits

| Circuit | Longueur | Style |
| --- | --- | --- |
| Corniche | 5,8 km | Urbain, de nuit, beaucoup de virages |
| Savane | 7,2 km | Piste en terre, grandes lignes droites |
| Port | 6,4 km | Docks et conteneurs, chicanes serrées |

La caméra suit ta voiture et une mini-carte montre le circuit entier avec la position des 3 pilotes.

## Son

- **Salon** : musique d'ambiance en boucle, petit signal quand un pilote arrive ou part.
- **Course** : moteur qui monte en régime et change de rapport, turbo, crissement des pneus, bruit de terre hors piste,
  chocs contre les murs, décompte 3-2-1-GO, signal à chaque tour et fanfare d'arrivée.
  Le moteur des autres pilotes s'entend quand ils sont proches, à gauche ou à droite selon leur position.
- Tout le son est créé par le navigateur (Web Audio) : aucun fichier audio, aucun droit d'auteur.
- Bouton « Son activé / coupé » dans le salon et dans le menu pause, ou touche **M** pendant la course.

## Mettre le jeu en ligne (GitHub Pages)

Dans le dépôt GitHub : **Settings → Pages → Source : Deploy from a branch → `main` / `(root)`**.
Le jeu sera alors jouable à l'adresse `https://<ton-compte>.github.io/GloireCar/`.

## Comment marche le multijoueur

- Le joueur qui crée le salon est l'**hôte**. Son code de salon sert d'adresse pour le rejoindre.
- Les joueurs se connectent directement entre eux (WebRTC) grâce à la bibliothèque
  [PeerJS](https://peerjs.com/) et à son serveur public gratuit, qui sert seulement à mettre les joueurs en relation.
- Chaque joueur calcule sa propre voiture et envoie sa position environ 15 fois par seconde à l'hôte,
  qui la renvoie aux autres.

L'hôte doit garder le jeu ouvert pendant toute la partie.

## Fichiers

```
index.html          les 5 écrans (accueil, pilote, salon, course, résultats)
css/style.css       le style
js/donnees.js       pilotes, circuits et couleurs
js/piste.js         construction de la piste et du décor
js/course.js        conduite, caméra, mini-carte, tours et classement
js/reseau.js        salon en ligne (PeerJS)
js/son.js           musique du salon et bruits de course (Web Audio)
js/app.js           enchaînement des écrans
vendor/peerjs.min.js bibliothèque PeerJS 1.5.5 (licence MIT, voir vendor/LICENSE-peerjs.txt)
```

## Tester en local avec son propre serveur PeerJS

```
npx peer --port 9000
```

Puis ouvre le jeu avec `?serveur=localhost:9000` à la fin de l'adresse.
