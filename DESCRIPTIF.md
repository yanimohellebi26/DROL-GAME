# Modernising the DROL Game

## Description

A rebuilt and extended version of DROL, a classic side-scrolling platform game from the 1980s. The project adds cooperative play, competitive multiplayer over a local network, revamped graphics, and a proper game loop — all developed in Java from scratch.

## What it brings

An ambitious dive into real-time game development: handling frame-by-frame physics, sprite animation, enemy AI, and networked player state synchronisation simultaneously. The project demonstrates that academic Java skills can produce something genuinely playable and fun.

## How it works

The game engine runs in a dedicated loop managing input, physics updates, collision detection, and rendering at a consistent frame rate. Three enemy types (Crabby, Frog, King) each have distinct movement and attack patterns. Network multiplayer uses TCP sockets managed by a central server, with custom packet types for login, movement, attacks, and scoring. Audio is handled by a dedicated AudioManager that plays positional effects and level music.

## Status

🔄 Solo mode complete (3 levels) — cooperative and multiplayer modes in development.

## Tech Stack

`Java` · `Swing` · `TCP Sockets` · `Sprite Animation` · `Ant Build`
