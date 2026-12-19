# Battleship

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](LICENSE)
[![Runtime: Bun](https://img.shields.io/badge/Runtime-Bun-f9f1e1?logo=bun)](https://bun.sh)
[![Container: Podman](https://img.shields.io/badge/Container-Podman-892ca0?logo=podman)](https://podman.io)
[![Protocol: WebSocket](https://img.shields.io/badge/Protocol-WebSocket-blue)](server.ts)

## Table of Contents

- [Overview](#overview)
  - [Architecture](#architecture)
- [How to Play](#how-to-play)
- [Setup](#setup)
  - [Prerequisites](#prerequisites)
  - [Install and run](#install-and-run)
  - [Testing](#testing)
- [Project Structure](#project-structure)
- [Configuration](#configuration)
- [Scripts](#scripts)
- [License](#license)

## Overview

A 1980s green-phosphor CRT styled Battleship game. Two players connect with a browser to a Bun server on the LAN. Classic 10x10 grid with 5 ships (Carrier, Battleship, Cruiser, Submarine, Destroyer). Communication is JSON over WebSocket.

The server is authoritative: it holds the game state, validates every incoming message and every move, and only tells each player what they are allowed to know. The UI is a green-on-black CRT terminal with scanlines, phosphor glow and screen flicker. A dark/light theme toggle sits in the header (dark is the default). The VT323 font is self-hosted in `public/fonts/`, so the page makes no external requests.

### Architecture

```mermaid
flowchart LR
    B1[Browser: Player 1] <-->|WebSocket /ws| S
    B2[Browser: Player 2] <-->|WebSocket /ws| S
    subgraph Pod[Podman pod: game-battleship]
        S[Bun server<br/>server.ts + game.ts] --> P[Static files<br/>public/]
    end
    B1 -->|HTTP :6543| S
```

[↑ Back to TOC](#table-of-contents)

## How to Play

1. Open `http://<server-ip>:6543` in two browser tabs (or on two machines on the same LAN).
2. Player 1 sees "WAITING FOR PLAYER 2...".
3. Player 2 connects and both enter ship placement.
4. Click the grid to place ships. Press **R** or click the on-screen **ROTATE** button to rotate. Click **DEPLOY FLEET** when done.
5. Take turns clicking cells on the enemy grid to fire.
6. Sink all 5 enemy ships to win.
7. For a rematch, both players must click **ENGAGE AGAIN**.

If your connection drops, the client reconnects automatically.

| Ship | Size |
|---|---|
| Carrier | 5 |
| Battleship | 4 |
| Cruiser | 3 |
| Submarine | 3 |
| Destroyer | 2 |

[↑ Back to TOC](#table-of-contents)

## Setup

### Prerequisites

- Rootless `podman`
- A systemd user session (`systemctl --user` works)
- `git`

Nothing else is needed on the host. Everything is built and run in containers managed by Quadlet.

### Install and run

```bash
cd game_battleship

# Build the image, render the Quadlet units, daemon-reload
./scripts/install.sh

# Start the pod and print the URL
./scripts/start.sh
# -> http://localhost:6543
```

After code changes:

```bash
./scripts/restart.sh --rebuild
```

To stop or remove everything:

```bash
./scripts/stop.sh
./scripts/uninstall.sh --purge --remove-quadlets
```

The units run as the user services `game-battleship-pod.service` and `game-battleship.service`:

```bash
systemctl --user status game-battleship-pod.service game-battleship.service
journalctl --user -u game-battleship.service -f
```

### Testing

Tests run with `bun test` inside a one-off container:

```bash
./scripts/test.sh
```

[↑ Back to TOC](#table-of-contents)

## Project Structure

```text
game_battleship/
├── server.ts              # Bun HTTP + WebSocket server (/ws), serves public/
├── game.ts                # Server-side game logic and move validation
├── package.json
├── public/
│   ├── index.html         # Single-page game UI
│   ├── style.css          # CRT green phosphor aesthetic, dark/light themes
│   ├── game.js            # Client WebSocket + UI
│   ├── theme-init.js      # Applies the saved theme before first paint
│   └── fonts/             # Self-hosted VT323 font and its OFL license
├── quadlet/
│   ├── game-battleship.pod        # Pod template (publishes the app port)
│   └── game-battleship.container  # Container template
├── tests/
│   └── game.test.ts       # bun:test suite for game.ts (run via scripts/test.sh)
├── scripts/               # Podman/Quadlet lifecycle scripts (see scripts/README.md)
├── Containerfile          # Bun container image
├── .containerignore
├── .gitignore
└── LICENSE                # GNU AGPL v3
```

[↑ Back to TOC](#table-of-contents)

## Configuration

There is no `.env` file. The app and scripts are configured with environment variables:

| Variable | Default | Description |
|---|---|---|
| `PORT` | `6543` | Server port inside the container (set in the Quadlet container unit) |
| `HOST_PORT` | `6543` + `PORT_OFFSET` | Port published on the host |
| `PORT_OFFSET` | `0` | Number added to the base host port `6543` |
| `JOB` | empty | Slug (`[a-z0-9-]+`) that isolates a parallel instance: names become `game-battleship-job-<slug>` |

The script variables apply to every script, for example:

```bash
HOST_PORT=8080 ./scripts/install.sh
JOB=test1 PORT_OFFSET=10 ./scripts/install.sh
JOB=test1 PORT_OFFSET=10 ./scripts/start.sh
```

[↑ Back to TOC](#table-of-contents)

## Scripts

Lifecycle scripts in `scripts/`. They only call `podman` and `systemctl --user`. See [scripts/README.md](scripts/README.md) for all options.

| Script | Purpose |
|---|---|
| `install.sh` | Check prerequisites, build the image, render the Quadlet units into `~/.config/containers/systemd/`, `daemon-reload` |
| `build.sh` | Build or rebuild the image |
| `start.sh` | Start the pod service and print the URL |
| `stop.sh` | Stop the container and pod services |
| `restart.sh` | Stop, then start (`--rebuild` rebuilds first) |
| `uninstall.sh` | Remove pod, containers, images and cache; `--purge` also removes volumes, `--remove-quadlets` removes the units |
| `test.sh` | Run `bun test` in a one-off container |
| `common.sh` | Shared names and helpers, sourced by the others |

[↑ Back to TOC](#table-of-contents)

## License

Copyright (C) 2026 UncleJS. This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

See [LICENSE](LICENSE) for the full text. The bundled VT323 font is under the SIL Open Font License (`public/fonts/OFL.txt`).

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [AGPL-3.0-or-later](https://www.gnu.org/licenses/agpl-3.0.txt)
