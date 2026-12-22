# DROL — Multiplayer Platform Game

## Tagline
Java reimplementation of the 1980s DROL game with a real-time game loop and UDP multiplayer (in progress).

## Description
A from-scratch Java reimplementation of the classic 1983 DROL platform game, featuring a custom game engine targeting 120 FPS with physics, collision detection, and sprite animation. Includes patrolling enemies, crew members to rescue, music, and an unfinished client/server multiplayer mode over UDP.

## Motivation
Deep dive into real-time game engine development — building physics, animation, enemy AI, and networked state synchronization from scratch in pure Java without a game framework.

## Tech Stack
- **Language**: Java
- **UI**: Swing
- **Networking**: UDP datagrams (Client/Server)
- **Build**: Ant (NetBeans)
- **Architecture**: Custom game loop, sprite system, audio manager

## Key Features
- 120 FPS / 200 UPS game loop with physics and collision detection
- Crab enemies that patrol, detect the player and attack; crew members (Frog, King) to rescue
- Client/Server UDP multiplayer architecture (in progress)
- Audio manager with menu and level music
- Full menu system: options, pause, and game over screens

## Skills Demonstrated
- Game engine architecture from scratch
- Real-time physics and collision detection
- Network programming (UDP-based multiplayer)
- AI behavior design (state machines for enemies)
- Audio system integration

## Category
`Game` · `Networking` · `Systems Programming` · `Java`

## Status
In Progress (2 solo levels playable, multiplayer WIP)

## Complexity
⭐⭐⭐⭐⭐ Advanced

## Links
- GitHub: https://github.com/yanimohellebi26/DROL-GAME
