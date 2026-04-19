# DROL-GAME — Jeu de Plateforme Java

Réinterprétation moderne du jeu **Droll** des années 90, développée en Java avec mode solo, mode coopératif et multijoueur réseau.

> ⚠️ Le mode réseau est en cours de développement — ne pas utiliser en production.

## Modes de jeu

| Mode | État |
|------|------|
| Solo | ✅ Fonctionnel (3 niveaux) |
| Coopératif local | 🔄 En développement |
| Multijoueur réseau | 🔄 En développement |

## Fonctionnalités

- 3 niveaux jouables en solo
- Gestion des ennemis (Crabby, Frog, Roi)
- Système de combat, sauts et pièges
- Gestion audio (musiques et effets sonores)
- Menu, options audio, pause et Game Over
- Architecture client/serveur pour le multijoueur (en cours)

## Structure

```
├── MainClass.java          # Point d'entrée
├── Game.java               # Boucle principale
├── GamePanel.java          # Panel principal
├── Playing.java            # État de jeu
├── Joueur.java             # Joueur principal
├── Enemy.java / EnemyManager.java
├── LevelManager.java       # Gestion des niveaux
├── AudioManager.java       # Sons et musiques
├── ServeurCentral.java     # Serveur multijoueur
└── assets/                 # Sprites, sons, images
```

## Compilation & Lancement

Ouvrir dans **NetBeans** (projet Ant) :

```bash
ant build
ant run
```

## Technologies

`Java` · `Swing` · Sockets TCP · Sprites 2D · Audio Java
