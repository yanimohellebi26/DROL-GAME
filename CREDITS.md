# Crédits

Origine des fichiers de `res/` (jeu Java) et de `web/public/` (version web), vérifiée le 23 décembre 2026. La licence MIT du dépôt couvre le code et les sons produits par `tools/sons.py`. Les autres fichiers gardent la licence indiquée ici.

## Sources

| Source | Auteur | Licence |
|---|---|---|
| [Treasure Hunters](https://pixelfrog-assets.itch.io/treasure-hunters) | Pixel Frog | CC0 1.0 |
| [Pirate Bomb](https://pixelfrog-assets.itch.io/pirate-bomb) | Pixel Frog | CC0 1.0 |
| [Kings and Pigs](https://pixelfrog-assets.itch.io/kings-and-pigs) | Pixel Frog | CC0 1.0 |
| [Pixel Adventure 1](https://pixelfrog-assets.itch.io/pixel-adventure-1) | Pixel Frog | CC0 1.0 |
| [PlatformerTutorial](https://github.com/KaarinGaming/PlatformerTutorial) | Kaarin Gaming | Unlicense |

Deux preuves sont utilisées dans les tableaux :

- **Pixels** : chaque image d'animation ou tuile, rognée à son contenu, est comparée pixel à pixel aux fichiers du pack.
- **Empreinte** : l'empreinte git du fichier est la même que dans le dépôt PlatformerTutorial (branches `ep27` ou `ep29`).

## Personnages et décor

| Fichier | Source | Preuve |
|---|---|---|
| `images/player_sprites.png` | Treasure Hunters, Captain Clown Nose | Pixels : 30 images sur 30 ; empreinte |
| `images/crabby_sprite.png` | Treasure Hunters, The Crusty Crew | Pixels : 30 sur 31 ; empreinte |
| `images/king_sprite.png` | Kings and Pigs, King Human | Pixels : 8 sur 8 |
| `images/frog_sprite.png` | Pixel Adventure 1, Ninja Frog | Pixels : 12 sur 12 |
| `images/bomb_guy_sprite.png` (inutilisé) | Pirate Bomb, Bomb Guy | Pixels : 14 sur 14 |
| `images/outside_sprites.png` | Treasure Hunters, Palm Tree Island | Pixels : 47 tuiles sur 47 ; empreinte |
| `images/porte.png` | Treasure Hunters, Pirate Ship | Pixels : 1 sur 1 |
| `images/big_clouds.png`, `images/small_clouds.png` | Treasure Hunters, Palm Tree Island | Pixels : 1 sur 1 chacun ; empreinte |
| `images/playing_bg_img.png` | Treasure Hunters, Palm Tree Island | Pixels : image entière ; empreinte |
| `images/background_menu.png` | Treasure Hunters, Merchant Ship et Palm Tree Island, éléments reteintés | Composé par `tools/fond_menu.py` |
| `images/nivs/1.png`, `images/nivs/2.png` | Équipe du projet (cartes des niveaux) | Absents du tutoriel ; format propre au jeu |

## Interface

| Fichier | Source | Preuve |
|---|---|---|
| `images/button_atlas.png`, `completed_sprite.png`, `death_screen.png`, `health_power_bar.png`, `menu_background.png`, `options_background.png`, `pause_menu.png`, `sound_button.png`, `urm_buttons.png`, `volume_buttons.png` | PlatformerTutorial | Empreinte |
| `images/mode_jeu_buttons.png` | Lettres de Treasure Hunters (Wood and Paper UI) ; auteur de l'assemblage inconnu | Pixels : 10 lettres retrouvées |
| `images/pause.png`, `options_background_new.png` | Variantes agrandies de `pause_menu.png` et `options_background.png` ; auteur de la retouche inconnu | Comparaison à l'œil |
| `images/music_button.png`, `nombre_membres_btns.png`, `options.png` | Inconnue ; même style que Wood and Paper UI | Aucune |

## Sons et musiques

| Fichier | Source | Preuve |
|---|---|---|
| `audioRes/attack1.wav`, `attack2.wav`, `attack3.wav`, `die.wav`, `jump.wav`, `gameover.wav`, `lvlcompleted.wav` | PlatformerTutorial | Empreinte |
| `audioRes/menu.wav`, `level1.wav`, `level2.wav`, `touche.wav`, `sauvetage.wav` | Écrits pour ce jeu et synthétisés par `tools/sons.py` | Relancer le script |

Le dépôt PlatformerTutorial est sous Unlicense, mais il ne dit pas qui a enregistré les effets.

## Version web

Aucun fichier d'origine inconnue n'est repris ici. Les images de Pixel Frog ont été reprises directement dans les packs, pas dans `res/`.

| Fichier de `web/public/` | Source | Assemblage |
|---|---|---|
| `atlas.png` : capitaine, effets d'épée, attaque plongeante, poussière | Treasure Hunters, Captain Clown Nose | `tools/atlas_web.py` |
| `atlas.png` : crabes, dents (Fierce Tooth), étoiles (Pink Star) | Treasure Hunters, The Crusty Crew | idem |
| `atlas.png` : chef des pirates (Captain), bombes, explosions | Pirate Bomb | idem |
| `atlas.png` : tuiles du navire, portes, hublots, bougies, chaînes, tonneaux, bouteilles | Treasure Hunters, Pirate Ship | idem |
| `atlas.png` : coque du canot, ancre, éclaboussures, tonneau, caisse, coffre | Treasure Hunters, Merchant Ship | idem |
| `atlas.png` : nuages, palmier, île, reflets, barre, pavillon | Treasure Hunters, Palm Tree Island | idem |
| `atlas.png` : canons et boulets, coquillages et perles, totems et piques de bois | Treasure Hunters, Shooter Traps | idem |
| `atlas.png` : carte, pièces d'or, potion rouge et leurs effets | Treasure Hunters, Pirate Treasure | idem |
| `atlas.png` : barre de vie, lettres, touches ; `ui/*.png` | Treasure Hunters, Wood and Paper UI ; les planches du panneau sont redessinées par le script | idem |
| `atlas.png` : roi | Kings and Pigs, King Human | idem |
| `atlas.png` : grenouille | Pixel Adventure 1, Ninja Frog | idem |
| `icone.png`, `partage.png` | Atlas et capture du jeu | Équipe du projet |
| `sons/*.mp3` | Fichiers de `res/audioRes/` cités plus haut | `tools/sons_web.py` |
| Police Pixelify Sans | The Pixelify Sans Project Authors, licence OFL 1.1 | Paquet `@fontsource/pixelify-sans` |
| Police Jersey 10 (chiffres, B et C) | The Soft Type Project Authors, licence OFL 1.1 | Paquet `@fontsource/jersey-10` |

La coque, les mâts, les voiles, les membrures, les longues planches, les échelles, les fourneaux, les fanaux, le ciel, la pluie et la mer sont dessinés par le code (`web/src/rendu/`). Les effets sonores propres à la version web sont synthétisés par `web/src/son.ts`.

Les galions 1 et 5 reprennent les cartes `res/images/nivs/1.png` et `2.png` de l'équipe, réécrites dans `web/src/sim/niveaux.ts` ; un test les compare aux fichiers d'origine. Les quatre autres galions ont été écrits pour la version web.

## Origine inconnue

Ces fichiers n'ont pas de source connue. Ne les réutilisez pas en les croyant libres.

| Fichier | Ce que l'on sait |
|---|---|
| `images/trape.png`, `images/trape_sprite.png` (inutilisés) | Aucune image retrouvée pour la première ; 6 morceaux sur 16 de la seconde existent dans Pirate Bomb, ce qui ne suffit pas à conclure |
| `images/sprite_player2.png` (inutilisé) | 1 image sur 23 retrouvée dans Pixel Adventure 1 |
