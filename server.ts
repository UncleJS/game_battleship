// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 UncleJS

import { Game } from "./game";
import { join, resolve, sep } from "path";
import { readFileSync, statSync } from "fs";

const PORT = parseInt(process.env.PORT || "6543", 10);
const PUBLIC_DIR = resolve(join(import.meta.dir, "public"));

const MAX_PAYLOAD_BYTES = 4096;
const RATE_LIMIT_WINDOW_MS = 1000;
const RATE_LIMIT_MAX_MSGS = 20;

const WAITING_MSG = "WAITING FOR PLAYER 2...";
const START_MSG = "OPPONENT DETECTED. PLACE YOUR FLEET.";

interface SocketData {
  id: number;
  playerIndex: 0 | 1 | null;
  windowStart: number;
  msgCount: number;
}

// Minimal structural type for the Bun ServerWebSocket we use.
interface Sock {
  data: SocketData;
  send(data: string): unknown;
  close(code?: number, reason?: string): void;
}

let nextSocketId = 1;
let game = new Game<Sock>();

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
};

function textResponse(body: string, status: number): Response {
  return new Response(body, {
    status,
    headers: { ...SECURITY_HEADERS, "Content-Type": "text/plain; charset=utf-8" },
  });
}

function send(ws: Sock, data: object) {
  try {
    ws.send(JSON.stringify(data));
  } catch {
    // Socket already closed; nothing to do.
  }
}

function serveStatic(pathname: string): Response {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return textResponse("Bad Request", 400);
  }
  if (decoded.includes("\0")) return textResponse("Bad Request", 400);

  const relative = decoded === "/" ? "index.html" : "." + decoded;
  const filePath = resolve(PUBLIC_DIR, relative);
  if (!filePath.startsWith(PUBLIC_DIR + sep)) {
    return textResponse("Not Found", 404);
  }

  let content: Buffer;
  try {
    if (!statSync(filePath).isFile()) return textResponse("Not Found", 404);
    content = readFileSync(filePath);
  } catch {
    return textResponse("Not Found", 404);
  }

  const dot = filePath.lastIndexOf(".");
  const ext = dot >= 0 ? filePath.substring(dot).toLowerCase() : "";
  const contentType = MIME_TYPES[ext] || "application/octet-stream";

  return new Response(content, {
    headers: {
      ...SECURITY_HEADERS,
      "Content-Type": contentType,
      "Cache-Control": "no-cache",
    },
  });
}

/** Rejects cross-site WebSocket upgrades: Origin (if sent) must match Host. */
function originAllowed(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

/** Returns the socket's seat in the CURRENT game, or null if it is stale/unseated. */
function seatOf(ws: Sock): 0 | 1 | null {
  const idx = ws.data.playerIndex;
  if (idx !== 0 && idx !== 1) return null;
  return game.players[idx]?.ws.data.id === ws.data.id ? idx : null;
}

function overRateLimit(ws: Sock): boolean {
  const now = Date.now();
  if (now - ws.data.windowStart >= RATE_LIMIT_WINDOW_MS) {
    ws.data.windowStart = now;
    ws.data.msgCount = 0;
  }
  ws.data.msgCount++;
  return ws.data.msgCount > RATE_LIMIT_MAX_MSGS;
}

function seat(ws: Sock): 0 | 1 | null {
  const idx = game.addPlayer(ws);
  ws.data.playerIndex = idx;
  if (idx === 0) {
    send(ws, { type: "waiting", message: WAITING_MSG });
  } else if (idx === 1) {
    send(game.players[0]!.ws, { type: "game_start", message: START_MSG });
    send(ws, { type: "game_start", message: START_MSG });
  }
  return idx;
}

Bun.serve({
  port: PORT,
  development: false,

  fetch(req, server) {
    const url = new URL(req.url);

    if (url.pathname === "/ws") {
      if (!originAllowed(req)) return textResponse("Forbidden", 403);
      const data: SocketData = {
        id: nextSocketId++,
        playerIndex: null,
        windowStart: Date.now(),
        msgCount: 0,
      };
      if (server.upgrade(req, { data })) return undefined;
      return textResponse("WebSocket upgrade failed", 400);
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      return textResponse("Method Not Allowed", 405);
    }

    return serveStatic(url.pathname);
  },

  websocket: {
    maxPayloadLength: MAX_PAYLOAD_BYTES,

    open(rawWs) {
      const ws = rawWs as unknown as Sock;
      if (seat(ws) === null) {
        send(ws, { type: "error", message: "GAME IN PROGRESS. PLEASE WAIT." });
        ws.close(1013, "Game full");
      }
    },

    message(rawWs, message) {
      const ws = rawWs as unknown as Sock;

      if (overRateLimit(ws)) {
        ws.close(1008, "Rate limit exceeded");
        return;
      }

      const playerIndex = seatOf(ws);
      if (playerIndex === null) return;

      let data: unknown;
      try {
        if (typeof message !== "string") throw new Error("binary");
        data = JSON.parse(message);
      } catch {
        send(ws, { type: "error", message: "Invalid message format" });
        return;
      }

      if (typeof data !== "object" || data === null || Array.isArray(data)) {
        send(ws, { type: "error", message: "Invalid message format" });
        return;
      }
      const msg = data as Record<string, unknown>;

      try {
        switch (msg.type) {
          case "place_ships":
            handlePlaceShips(playerIndex, msg.ships);
            break;
          case "fire":
            handleFire(playerIndex, msg.target);
            break;
          case "play_again":
            handlePlayAgain(playerIndex);
            break;
          default:
            send(ws, { type: "error", message: "Unknown message type" });
        }
      } catch (err) {
        console.error("Error handling message:", err);
        send(ws, { type: "error", message: "Server error" });
      }
    },

    close(rawWs) {
      const ws = rawWs as unknown as Sock;
      const playerIndex = seatOf(ws);
      ws.data.playerIndex = null;
      if (playerIndex === null) return; // stale or never-seated socket

      const opponent = game.players[playerIndex === 0 ? 1 : 0];
      game = new Game<Sock>();

      if (opponent) {
        // Re-queue the surviving player as player 0 of a fresh game.
        send(opponent.ws, { type: "opponent_disconnected", message: "ENEMY HAS RETREATED" });
        seat(opponent.ws);
      }
    },
  },
});

function handlePlaceShips(playerIndex: 0 | 1, ships: unknown) {
  const player = game.players[playerIndex];
  if (!player) return;

  const error = game.placeShips(playerIndex, ships);
  if (error) {
    send(player.ws, { type: "error", context: "placement", message: error });
    return;
  }

  send(player.ws, { type: "ships_placed", message: "FLEET DEPLOYED. AWAITING ENEMY..." });

  if (game.phase === "battle") {
    send(game.players[0]!.ws, { type: "battle_start", yourTurn: true });
    send(game.players[1]!.ws, { type: "battle_start", yourTurn: false });
  }
}

function handleFire(playerIndex: 0 | 1, target: unknown) {
  const player = game.players[playerIndex];
  const opponent = game.players[playerIndex === 0 ? 1 : 0];
  if (!player || !opponent) return;

  const outcome = game.fire(playerIndex, target);

  if (typeof outcome === "string") {
    send(player.ws, {
      type: "error",
      context: "fire",
      message: outcome,
      yourTurn: game.phase === "battle" && game.currentTurn === playerIndex,
    });
    return;
  }

  // Always echo the validated integers, never the client-supplied object.
  const shot = {
    target: [outcome.row, outcome.col],
    result: outcome.result,
    shipName: outcome.result === "sunk" ? outcome.shipName : null,
    shipCells: outcome.result === "sunk" ? outcome.shipCells : null,
  };

  if (outcome.gameOver) {
    send(player.ws, {
      type: "game_over",
      won: true,
      ...shot,
      message: "ALL ENEMY VESSELS DESTROYED. VICTORY.",
    });
    send(opponent.ws, {
      type: "game_over",
      won: false,
      ...shot,
      message: "FLEET DESTROYED. DEFEAT.",
    });
    return;
  }

  send(player.ws, { type: "fire_result", ...shot, yourTurn: false });
  send(opponent.ws, { type: "opponent_fire", ...shot, yourTurn: true });
}

function handlePlayAgain(playerIndex: 0 | 1) {
  const player = game.players[playerIndex];
  const opponent = game.players[playerIndex === 0 ? 1 : 0];
  if (!player) return;

  const result = game.requestRematch(playerIndex);

  if (result === "restarted") {
    send(game.players[0]!.ws, { type: "game_start", message: START_MSG });
    send(game.players[1]!.ws, { type: "game_start", message: START_MSG });
  } else if (result === "waiting") {
    send(player.ws, { type: "rematch_waiting", message: "WAITING FOR OPPONENT TO ACCEPT REMATCH" });
    if (opponent && !opponent.wantsRematch) {
      send(opponent.ws, {
        type: "rematch_requested",
        message: "ENEMY REQUESTS A REMATCH. PRESS ENGAGE AGAIN TO ACCEPT.",
      });
    }
  } else {
    send(player.ws, { type: "error", context: "rematch", message: result });
  }
}

console.log(`BATTLESHIP SERVER ONLINE — PORT ${PORT}`);
