# DROL-GAME

[![CI](https://github.com/yanimohellebi26/DROL-GAME/actions/workflows/ci.yml/badge.svg)](https://github.com/yanimohellebi26/DROL-GAME/actions/workflows/ci.yml)

> **In English.** A pirate platform game inspired by Drol (Brøderbund, 1983): work your way down a galleon and bring the crew back to the rowboat. The original is a team project in plain Java, with no engine. The web version, in TypeScript and canvas, has six galleons and a final duel, and a script finishes all six in a real browser with real key presses. Network co-op, in the Java version, is unfinished. [Play in the browser](https://drol-game.vercel.app).

**[Jouer dans le navigateur : drol-game.vercel.app](https://drol-game.vercel.app/)**

Jeu de plateforme inspiré de *Drol* (Brøderbund, 1983) et transposé chez les pirates : descendez les ponts d'un galion, évitez ou frappez les crabes, et ramenez tout l'équipage au canot pour passer au niveau suivant. La version web compte six galions et se termine par un duel contre le chef des pirates.

![Version web : le capitaine renvoie un baril explosif sur deux ennemis, puis affronte le chef des pirates](docs/captures/web-partie.gif)

Le dépôt contient deux versions :

- le jeu d'origine, écrit en équipe en Java pur (Swing et Java 2D), sans moteur ni bibliothèque externe ;
- [`web/`](web/), une version de son mode solo en TypeScript et canvas. Elle reprend les deux niveaux, les collisions et les crabes du jeu Java, puis ajoute du contenu absent de l'original : quatre galions, six autres adversaires dont un chef, des pièges, des gestes de combat, du butin et une progression sauvegardée. L'interface est en français et en anglais, avec des commandes tactiles.

| Titre | Les cuisines de *La Marmite* | Le duel final |
|---|---|---|
| ![Écran titre : le galion entier de profil](docs/captures/web-titre.png) | ![Un baril à la mèche allumée roule entre le capitaine et un totem](docs/captures/web-cuisine.png) | ![Le chef lance deux bombes sur le capitaine, de nuit](docs/captures/web-chef.png) |

## Version web

| Clavier | Écran tactile | Action |
|---|---|---|
| `←` `→` | Flèches | Se déplacer |
| `Espace` ou `↑` | Flèche vers le haut | Sauter, ou monter à une échelle |
| `↓` | Flèche vers le bas | Descendre à une échelle |
| `X` | Sabre | Frapper, jusqu'à trois coups de suite |
| `X` maintenu | Sabre maintenu | Coup chargé |
| `↓` + `X` en l'air | Bas + sabre en l'air | Attaque plongeante |
| `C` ou `Maj` | Esquive | Rouler à travers une attaque |
| `Échap` | Bouton pause | Mettre en pause |

Le jeu lit aussi une manette, mais ce réglage n'a pas été essayé sur du matériel réel.

Chaque galion a son danger : canons de la batterie, barils explosifs des cuisines, eau qui monte dans la cale, pont qui penche dans la tempête. Le troisième coup d'un enchaînement et le coup chargé envoient l'ennemi voler sur les autres ; vaincus d'affilée, sans être touché, ils rapportent jusqu'à cinq fois leurs points.

Trois médailles par galion récompensent tout le butin, une partie sans défaite et un bon temps. Quand on rejoue un galion, le fantôme du meilleur temps court à côté du capitaine et l'avance ou le retard s'affiche à chaque sauvetage. Les records, les médailles et les fantômes restent dans le navigateur.

La simulation avance par pas fixes de 5 ms, séparés de l'affichage. Elle reprend les règles du jeu Java et note ses écarts en tête de [`web/src/sim/monde.ts`](web/src/sim/monde.ts) ; par exemple, un crabe déjà vaincu ne rapporte plus de points.

```bash
cd web
npm ci
npm run dev     # jeu en local
npm test        # règles, adversaires, pièges et six parties simulées
npm run build
npm run e2e     # finit les six galions au clavier dans un vrai navigateur
```

Le test `e2e` ouvre le jeu, finit chaque galion avec de vraies touches, contrôle la pause, le bilan et la sauvegarde, et vérifie que la page charge moins de 5 Mo (1,04 Mo mesuré le 25 décembre 2026). `npm run e2e -- --galions 1,2` limite le test à certains galions.

## Version Java

![Partie solo en Java : le joueur traverse le niveau, tombe d'un étage et sauve le roi](docs/captures/partie.gif)

Il faut Java 17 ou plus récent et un écran d'au moins 1740 × 986 pixels.

1. Téléchargez [`drol-game.jar`](https://github.com/yanimohellebi26/DROL-GAME/releases/latest/download/drol-game.jar).
2. Lancez-le :

```bash
java -jar drol-game.jar
```

| Commande | Action |
|---|---|
| `←` `→` | Se déplacer |
| `Espace` | Sauter |
| Clic gauche | Attaquer |
| `Échap` | Mettre en pause |

Un crabe touché rapporte 10 points, un membre d'équipage sauvé 15. Chaque attaque de crabe coûte 15 points de vie sur 100, et de nouveaux crabes sortent des portes toutes les 10 secondes.

| Menu | Pause |
|---|---|
| ![Menu principal](docs/captures/menu.png) | ![Écran de pause avec réglages audio](docs/captures/pause.png) |

## État du projet

| Mode | État |
|---|---|
| Solo | Jouable : 2 niveaux en Java, 6 dans le navigateur |
| Coopératif en réseau | En cours, non jouable de bout en bout |
| Combat | Bouton présent dans les options, mode non implémenté |

Limites connues :

- Le client réseau se connecte à `localhost` : le serveur doit tourner sur la même machine.
- En coopératif, le passage au niveau suivant n'est pas géré.
- Un troisième niveau existe à l'état de brouillon ([`docs/niveau3-brouillon.png`](docs/niveau3-brouillon.png)), sans porte ni équipage.

## Compiler la version Java

Avec un JDK 17 ou plus récent et [Ant](https://ant.apache.org/) :

```bash
ant jar     # crée dist/drol-game.jar
ant run     # compile et lance le jeu
ant test    # télécharge JUnit dans lib/, puis lance les tests
```

Le dossier s'ouvre aussi comme projet NetBeans. Sans JDK, Docker suffit :

```bash
docker build --target jar --output dist .
```

## Architecture de la version Java

```mermaid
flowchart LR
    Entrees[inputs<br/>clavier, souris] --> Game
    Game[main.Game<br/>boucle 200 mises à jour/s, 120 images/s visées] --> Etats[gamestates<br/>Menu, Options, Playing]
    Etats --> Modes[modesjeu<br/>Solo, Cooperatif, Combat]
    Modes --> Niveaux[Niveaux<br/>cartes lues dans des PNG]
    Modes --> Entites[entities<br/>joueur, crabes, équipage]
    Modes --> Objets[objets<br/>portes]
    Entites --> Collisions[utils.HelpMethods<br/>collisions, ligne de vue]
    Modes <--> Reseau[Network<br/>client et serveur UDP]
```

- **Boucle de jeu** : un thread sépare la logique (200 mises à jour par seconde visées) de l'affichage (120 images par seconde visées).
- **Niveaux** : chaque pixel d'un PNG décrit une tuile. Le rouge donne le décor, le vert les portes, le bleu les personnages à sauver. Ajouter `res/images/nivs/3.png` suffit à ajouter un niveau (17 tuiles de haut, 30 de large au minimum).
- **Crabes** : ils patrouillent, repèrent le joueur au même étage si aucun mur ni trou ne les sépare, puis attaquent à portée.
- **Réseau** : des paquets texte courts (connexion, déplacement, attaque, direction, score) passent par un serveur central sur le port UDP 1331.

## Tests

La version web a 90 tests unitaires et le test `e2e` décrit plus haut. Côté Java, 17 tests JUnit couvrent les paquets réseau, les collisions, le chargement des niveaux et des images, l'apparition des ennemis et les effets sonores. Deux d'entre eux lancent le vrai jeu : l'un enchaîne tous les niveaux, l'autre vérifie que chaque événement déclenche son effet, même sans carte son. Ils ont besoin d'un écran, réel ou virtuel :

```bash
xvfb-run ant -Dtests.headless=false test
```

La CI les exécute tous à chaque push. Les captures de la version Java viennent d'une partie jouée automatiquement par [`tools/captures.sh`](tools/captures.sh).

## Crédits et licence

- Personnages, tuiles et décors : [Pixel Frog](https://pixelfrog-assets.itch.io/), packs Treasure Hunters, Pirate Bomb, Kings and Pigs et Pixel Adventure 1, sous CC0. La coque, les voiles, le ciel et la mer de la version web sont dessinés par son code.
- Polices de la version web : Pixelify Sans et, pour les chiffres et deux lettres, Jersey 10, toutes deux sous OFL.
- Musiques : synthétisées par [`tools/sons.py`](tools/sons.py), avec deux effets (coup reçu et sauvetage). Fond du menu : composé par [`tools/fond_menu.py`](tools/fond_menu.py) avec des éléments de Treasure Hunters.
- Autres effets sonores et panneaux d'interface : dépôt du [tutoriel de jeu de plateforme de Kaarin Gaming](https://github.com/KaarinGaming/PlatformerTutorial), sous Unlicense.
- Ajouts de l'équipe, absents de ce tutoriel : l'équipage à sauver, les portes d'où sortent les crabes, les deux niveaux à étages, les modes de jeu, le réseau UDP, et le codage des portes et de l'équipage dans les PNG de niveau.

[`CREDITS.md`](CREDITS.md) donne la source, la licence et la preuve pour chaque fichier, et signale ceux dont l'origine reste inconnue.

Le code est sous licence [MIT](LICENSE), avec l'accord des coauteurs. Cette licence ne couvre pas les images ni les sons.
