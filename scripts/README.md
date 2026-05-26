![License: CC BY-NC-SA 4.0](https://img.shields.io/badge/License-CC%20BY--NC--SA%204.0-lightgrey.svg)
![Container: Podman](https://img.shields.io/badge/Container-Podman-892ca0?logo=podman)
![Shell: Bash](https://img.shields.io/badge/Shell-Bash-4EAA25?logo=gnubash&logoColor=white)

# Scripts

Container management scripts for the Battleship game. All scripts use Podman rootless.

Run from anywhere — paths are resolved relative to the script location.

## Table of Contents

- [install.sh](#installsh)
- [start.sh](#startsh)
- [stop.sh](#stopsh)
- [restart.sh](#restartsh)
- [rebuild.sh](#rebuildsh)
- [teardown.sh](#teardownsh)
- [Quick Reference](#quick-reference)
- [License](#license)

## install.sh

Build the container image from `Containerfile.dev`.

```
./scripts/install.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `--no-cache` | Build from scratch, ignoring layer cache |
| `-h, --help` | Show help |

[Back to Table of Contents](#table-of-contents)

## start.sh

Start the container. Exits cleanly if already running.

```
./scripts/start.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `-p, --port PORT` | Host port to bind (default: 6543, or `PORT` from `.env`) |
| `-d, --detach` | Run in background (default) |
| `-f, --foreground` | Run attached — logs stream to terminal. Ctrl+C stops the container |
| `-h, --help` | Show help |

Requires the image to exist — run `install.sh` first.

[Back to Table of Contents](#table-of-contents)

## stop.sh

Stop and remove the container.

```
./scripts/stop.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `-t, --timeout SEC` | Seconds to wait before killing (default: 10) |
| `-h, --help` | Show help |

[Back to Table of Contents](#table-of-contents)

## restart.sh

Stop then start. All `start.sh` options are passed through.

```
./scripts/restart.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `-p, --port PORT` | Host port to bind |
| `-f, --foreground` | Run attached |
| `-h, --help` | Show help |

[Back to Table of Contents](#table-of-contents)

## rebuild.sh

Stop, rebuild image, start. Combines `install.sh` + `restart.sh`.

```
./scripts/rebuild.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `--no-cache` | Build without layer cache |
| `-p, --port PORT` | Host port to bind |
| `-f, --foreground` | Run attached |
| `-h, --help` | Show help |

[Back to Table of Contents](#table-of-contents)

## teardown.sh

Full cleanup — stop container, remove container, remove image.

```
./scripts/teardown.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `--keep-image` | Remove container but keep the image |
| `-h, --help` | Show help |

[Back to Table of Contents](#table-of-contents)

## Quick Reference

```bash
# First time setup
./scripts/install.sh
./scripts/start.sh

# After code changes
./scripts/rebuild.sh

# Run on a different port
./scripts/start.sh -p 8080

# Watch logs in terminal
./scripts/restart.sh -f

# Clean rebuild (no cache)
./scripts/rebuild.sh --no-cache

# Shut everything down
./scripts/stop.sh

# Remove everything (container + image)
./scripts/teardown.sh
```

[Back to Table of Contents](#table-of-contents)

## License

This work is licensed under [Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International](../LICENSE.md).

[![CC BY-NC-SA 4.0](https://licensebuttons.net/l/by-nc-sa/4.0/88x31.png)](https://creativecommons.org/licenses/by-nc-sa/4.0/)
