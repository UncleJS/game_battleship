![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg)
![Runtime: Bun](https://img.shields.io/badge/Runtime-Bun-f9f1e1?logo=bun)
![Container: Podman](https://img.shields.io/badge/Container-Podman-892ca0?logo=podman)
![WebSocket](https://img.shields.io/badge/Protocol-WebSocket-blue)

# Battleship

A 1980s green-phosphor CRT styled Battleship game. Two players connect via browser to a Bun server on the LAN. Server-authoritative game logic, zero external dependencies.

## Table of Contents

- [Overview](#overview)
- [How to Play](#how-to-play)
- [Setup](#setup)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [License](#license)

## Overview

Classic 10x10 grid Battleship with 5 ships (Carrier, Battleship, Cruiser, Submarine, Destroyer). The server validates all moves — no cheating possible. Communication is JSON over WebSocket.

The UI features a green-on-black CRT terminal aesthetic with scanlines, phosphor glow, and screen flicker.

[Back to Table of Contents](#table-of-contents)

## How to Play

1. Open `http://<server-ip>:6543` in two browser tabs (or two machines on the same LAN)
2. Player 1 sees "WAITING FOR PLAYER 2..."
3. Player 2 connects — both enter ship placement
4. Click the grid to place ships, press **R** to rotate, click **DEPLOY FLEET** when done
5. Take turns clicking cells on the enemy grid to fire
6. Sink all 5 enemy ships to win

| Ship | Size |
|---|---|
| Carrier | 5 |
| Battleship | 4 |
| Cruiser | 3 |
| Submarine | 3 |
| Destroyer | 2 |

[Back to Table of Contents](#table-of-contents)

## Setup

Requires `podman` and `git` on the host. Nothing else.

```bash
# Clone and enter the project
cd game_battleship

# Copy env file
cp .env.example .env

# Build and start
./scripts/install.sh
./scripts/start.sh

# Open in browser
# http://localhost:6543
```

[Back to Table of Contents](#table-of-contents)

## Project Structure

```
game_battleship/
├── server.ts              # Bun HTTP + WebSocket server
├── game.ts                # Server-side game logic
├── public/
│   ├── index.html         # Single-page game UI
│   ├── style.css          # CRT green phosphor aesthetic
│   └── game.js            # Client-side WebSocket + UI
├── scripts/               # Container management (see scripts/README.md)
├── Containerfile.dev      # Bun dev container
├── .env.example           # Environment template (committed)
├── .env                   # Environment values (gitignored)
└── LICENSE.md             # CC BY-NC-SA 4.0
```

[Back to Table of Contents](#table-of-contents)

## Configuration

All configuration is via `.env` (copied from `.env.example`):

| Variable | Default | Description |
|---|---|---|
| `PORT` | `6543` | Server port inside the container |

[Back to Table of Contents](#table-of-contents)

## Scripts

Container lifecycle scripts in `scripts/`. See [scripts/README.md](scripts/README.md) for full options.

| Script | Purpose |
|---|---|
| `install.sh` | Build container image |
| `start.sh` | Start container |
| `stop.sh` | Stop container |
| `restart.sh` | Stop + start |
| `rebuild.sh` | Rebuild image + restart |
| `teardown.sh` | Full cleanup |

[Back to Table of Contents](#table-of-contents)

## License

This work is licensed under [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International](LICENSE.md).

[![CC BY-NC-SA 4.0](https://licensebuttons.net/l/by-nc-sa/4.0/88x31.png)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
