# Scripts

[![License: AGPL v3](https://img.shields.io/badge/License-AGPL_v3-blue.svg)](../LICENSE)
[![Container: Podman](https://img.shields.io/badge/Container-Podman-892ca0?logo=podman)](https://podman.io)
[![Shell: Bash](https://img.shields.io/badge/Shell-Bash-4EAA25?logo=gnubash&logoColor=white)](https://www.gnu.org/software/bash/)

## Table of Contents

- [Overview](#overview)
- [Environment](#environment)
- [common.sh](#commonsh)
- [install.sh](#installsh)
- [build.sh](#buildsh)
- [start.sh](#startsh)
- [stop.sh](#stopsh)
- [restart.sh](#restartsh)
- [uninstall.sh](#uninstallsh)
- [test.sh](#testsh)
- [Quick Reference](#quick-reference)
- [License](#license)

## Overview

Lifecycle scripts for the Battleship game. They use rootless Podman and Quadlet, and only call `podman` and `systemctl --user`. Every script supports `-h`/`--help`, resolves paths from its own location (run them from anywhere) and is safe to re-run.

Prerequisites: rootless `podman` and a systemd user session.

The Quadlet templates in `quadlet/` (`game-battleship.pod`, `game-battleship.container`) are rendered by `install.sh` into `~/.config/containers/systemd/`. Quadlet then generates two user services:

- `game-battleship-pod.service` (the pod, publishes the host port)
- `game-battleship.service` (the container)

[↑ Back to TOC](#table-of-contents)

## Environment

These variables work with every script:

| Variable | Default | Description |
|---|---|---|
| `JOB` | empty | Slug (`[a-z0-9-]+`). Names become `game-battleship-job-<slug>` (pod, image, units, services) |
| `PORT_OFFSET` | `0` | Host port = `6543` + offset |
| `HOST_PORT` | `6543` + `PORT_OFFSET` | Explicit host port; overrides the offset |

With `JOB=<slug>` the services are `game-battleship-job-<slug>-pod.service` and `game-battleship-job-<slug>.service`.

[↑ Back to TOC](#table-of-contents)

## common.sh

Not run directly. It is sourced by the other scripts and holds the shared names (app name, label `app=game-battleship`, image `localhost/game-battleship:latest`, base image `docker.io/oven/bun:1.5-alpine`, ports, service names, Quadlet directory) plus helpers: `log`, `warn`, `die`, `require_podman` (rootless check) and `require_systemd_user`. It also applies the `JOB`, `PORT_OFFSET` and `HOST_PORT` variables.

[↑ Back to TOC](#table-of-contents)

## install.sh

Check prerequisites, build the image, render the Quadlet templates from `quadlet/` into `~/.config/containers/systemd/` and run `systemctl --user daemon-reload`. Does not start the service.

```bash
./scripts/install.sh [--no-cache] [--skip-build]
```

| Option | Description |
|---|---|
| `--no-cache` | Build without the layer cache |
| `--skip-build` | Do not build the image |
| `-h, --help` | Show help |

[↑ Back to TOC](#table-of-contents)

## build.sh

Build the container image (`localhost/game-battleship:latest`) with rootless Podman.

```bash
./scripts/build.sh [--no-cache]
```

| Option | Description |
|---|---|
| `--no-cache` | Build without the layer cache |
| `-h, --help` | Show help |

[↑ Back to TOC](#table-of-contents)

## start.sh

Start `game-battleship-pod.service`, wait for the port to answer and print the URL. Requires `install.sh` to have run.

```bash
./scripts/start.sh [-w SEC]
```

| Option | Description |
|---|---|
| `-w, --wait SEC` | Seconds to wait for the app to answer (default: 20) |
| `-h, --help` | Show help |

[↑ Back to TOC](#table-of-contents)

## stop.sh

Stop `game-battleship.service` and `game-battleship-pod.service`. Safe to run when already stopped or not installed.

```bash
./scripts/stop.sh
```

| Option | Description |
|---|---|
| `-h, --help` | Show help |

[↑ Back to TOC](#table-of-contents)

## restart.sh

Stop, then start the service.

```bash
./scripts/restart.sh [--rebuild] [--no-cache]
```

| Option | Description |
|---|---|
| `--rebuild` | Rebuild the image before stopping (a failed build leaves the running service untouched) and re-render the units |
| `--no-cache` | With `--rebuild`: build without the layer cache |
| `-h, --help` | Show help |

[↑ Back to TOC](#table-of-contents)

## uninstall.sh

Stop the services and remove the pod, containers, the built image, dangling layers, build cache and the pulled base image (unless another container still uses it). By default it keeps volumes and Quadlet units, and says so. It checks for leftovers at the end and exits non-zero if any remain.

```bash
./scripts/uninstall.sh [--purge] [--remove-quadlets]
```

| Option | Description |
|---|---|
| `--purge` | Also remove labelled/named volumes (none are used today) |
| `--remove-quadlets` | Also remove the rendered units from `~/.config/containers/systemd/` and run `daemon-reload` |
| `-h, --help` | Show help |

`--purge --remove-quadlets` leaves nothing of the pod behind.

[↑ Back to TOC](#table-of-contents)

## test.sh

Run `bun test` in a one-off container (`podman run --rm localhost/game-battleship:latest`). Builds the image first if it does not exist.

```bash
./scripts/test.sh [--rebuild]
```

| Option | Description |
|---|---|
| `--rebuild` | Always rebuild the image first |
| `-h, --help` | Show help |

[↑ Back to TOC](#table-of-contents)

## Quick Reference

```bash
# First time setup
./scripts/install.sh
./scripts/start.sh

# After code changes
./scripts/restart.sh --rebuild

# Run on a different port
HOST_PORT=8080 ./scripts/install.sh
./scripts/restart.sh

# Parallel instance on its own pod and port
JOB=test1 PORT_OFFSET=10 ./scripts/install.sh
JOB=test1 PORT_OFFSET=10 ./scripts/start.sh

# Run tests
./scripts/test.sh

# Service status and logs
systemctl --user status game-battleship-pod.service game-battleship.service
journalctl --user -u game-battleship.service -f

# Stop
./scripts/stop.sh

# Remove everything
./scripts/uninstall.sh --purge --remove-quadlets
```

[↑ Back to TOC](#table-of-contents)

## License

Copyright (C) 2026 UncleJS. This program is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version. See [LICENSE](../LICENSE).

[↑ Back to TOC](#table-of-contents)

---

© 2026 UncleJS — Licensed under [AGPL-3.0-or-later](https://www.gnu.org/licenses/agpl-3.0.txt)
