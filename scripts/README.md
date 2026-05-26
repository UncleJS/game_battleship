# Scripts

Container management scripts for the Battleship game. All scripts use Podman rootless.

Run from anywhere — paths are resolved relative to the script location.

## Scripts

### install.sh

Build the container image from `Containerfile.dev`.

```
./scripts/install.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `--no-cache` | Build from scratch, ignoring layer cache |
| `-h, --help` | Show help |

### start.sh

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

### stop.sh

Stop and remove the container.

```
./scripts/stop.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `-t, --timeout SEC` | Seconds to wait before killing (default: 10) |
| `-h, --help` | Show help |

### restart.sh

Stop then start. All `start.sh` options are passed through.

```
./scripts/restart.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `-p, --port PORT` | Host port to bind |
| `-f, --foreground` | Run attached |
| `-h, --help` | Show help |

### rebuild.sh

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

### teardown.sh

Full cleanup — stop container, remove container, remove image.

```
./scripts/teardown.sh [OPTIONS]
```

| Option | Description |
|---|---|
| `--keep-image` | Remove container but keep the image |
| `-h, --help` | Show help |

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
