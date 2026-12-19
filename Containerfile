# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (C) 2026 UncleJS
FROM docker.io/oven/bun:1.5-alpine

LABEL app=game-battleship

WORKDIR /app

# No npm dependencies exist; package.json only provides metadata.
COPY --chown=bun:bun package.json LICENSE ./
COPY --chown=bun:bun server.ts game.ts ./
COPY --chown=bun:bun public/ ./public/
COPY --chown=bun:bun tests/ ./tests/

USER bun

ENV PORT=6543
EXPOSE 6543

# Healthcheck lives in quadlet/game-battleship.container (HealthCmd=): podman builds
# OCI images, which ignore HEALTHCHECK.

CMD ["bun", "run", "server.ts"]
