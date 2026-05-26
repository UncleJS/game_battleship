import { Game, type ShipPlacement } from "./game";
import { join } from "path";
import { readFileSync, existsSync } from "fs";

const PORT = parseInt(process.env.PORT || "6543", 10);

let game = new Game();

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

function send(ws: any, data: object) {
  ws.send(JSON.stringify(data));
}

function serveStatic(path: string): Response {
  const publicDir = join(import.meta.dir, "public");
  let filePath = join(publicDir, path === "/" ? "index.html" : path);

  if (!existsSync(filePath)) {
    return new Response("Not Found", { status: 404 });
  }

  const ext = filePath.substring(filePath.lastIndexOf("."));
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  const content = readFileSync(filePath);

  return new Response(content, {
    headers: { "Content-Type": contentType },
  });
}

function resetGame() {
  game = new Game();
}

const server = Bun.serve({
  port: PORT,
  fetch(req, server) {
    const url = new URL(req.url);

    if (url.pathname === "/ws") {
      const upgraded = server.upgrade(req);
      if (!upgraded) {
        return new Response("WebSocket upgrade failed", { status: 400 });
      }
      return undefined;
    }

    return serveStatic(url.pathname);
  },

  websocket: {
    open(ws) {
      const playerIndex = game.addPlayer(ws);

      if (playerIndex === null) {
        send(ws, { type: "error", message: "Game in progress. Please wait." });
        ws.close();
        return;
      }

      (ws as any).playerIndex = playerIndex;

      if (playerIndex === 0) {
        send(ws, { type: "waiting", message: "WAITING FOR PLAYER 2..." });
      }

      if (playerIndex === 1) {
        send(game.players[0]!.ws, { type: "game_start", message: "OPPONENT DETECTED. PLACE YOUR FLEET." });
        send(ws, { type: "game_start", message: "OPPONENT DETECTED. PLACE YOUR FLEET." });
      }
    },

    message(ws, message) {
      const playerIndex = (ws as any).playerIndex as number;
      if (playerIndex === undefined) return;

      let data: any;
      try {
        data = JSON.parse(message as string);
      } catch {
        send(ws, { type: "error", message: "Invalid message format" });
        return;
      }

      if (data.type === "place_ships") {
        handlePlaceShips(playerIndex, data.ships);
      } else if (data.type === "fire") {
        handleFire(playerIndex, data.target);
      } else if (data.type === "play_again") {
        handlePlayAgain();
      }
    },

    close(ws) {
      const playerIndex = (ws as any).playerIndex as number;
      if (playerIndex === undefined) return;

      const opponentIndex = playerIndex === 0 ? 1 : 0;
      const opponent = game.players[opponentIndex];

      if (opponent) {
        send(opponent.ws, { type: "opponent_disconnected" });
      }

      resetGame();
    },
  },
});

function handlePlaceShips(playerIndex: number, ships: ShipPlacement[]) {
  const error = game.placeShips(playerIndex, ships);
  const player = game.players[playerIndex];
  if (!player) return;

  if (error) {
    send(player.ws, { type: "error", message: error });
    return;
  }

  send(player.ws, { type: "ships_placed", message: "FLEET DEPLOYED. AWAITING ENEMY..." });

  if (game.phase === "battle") {
    send(game.players[0]!.ws, { type: "battle_start", yourTurn: true });
    send(game.players[1]!.ws, { type: "battle_start", yourTurn: false });
  }
}

function handleFire(playerIndex: number, target: [number, number]) {
  const result = game.fire(playerIndex, target[0], target[1]);
  const player = game.players[playerIndex];
  const opponentIndex = playerIndex === 0 ? 1 : 0;
  const opponent = game.players[opponentIndex];

  if (!player || !opponent) return;

  if (typeof result === "string") {
    send(player.ws, { type: "error", message: result });
    return;
  }

  if (game.phase === "over") {
    send(player.ws, {
      type: "game_over",
      won: true,
      target,
      result: result.result,
      shipName: result.shipName,
      message: "ALL ENEMY VESSELS DESTROYED. VICTORY.",
    });
    send(opponent.ws, {
      type: "game_over",
      won: false,
      target,
      result: result.result,
      shipName: result.shipName,
      message: "FLEET DESTROYED. DEFEAT.",
    });
    return;
  }

  send(player.ws, {
    type: "fire_result",
    target,
    result: result.result,
    shipName: result.result === "sunk" ? result.shipName : null,
    shipCells: result.shipCells || null,
    yourTurn: false,
  });

  send(opponent.ws, {
    type: "opponent_fire",
    target,
    result: result.result,
    shipName: result.result === "sunk" ? result.shipName : null,
    yourTurn: true,
  });
}

function handlePlayAgain() {
  const p0 = game.players[0];
  const p1 = game.players[1];

  resetGame();

  if (p0) {
    game.addPlayer(p0.ws);
    (p0.ws as any).playerIndex = 0;
  }
  if (p1) {
    game.addPlayer(p1.ws);
    (p1.ws as any).playerIndex = 1;
  }

  if (p0 && p1) {
    send(p0.ws, { type: "game_start", message: "OPPONENT DETECTED. PLACE YOUR FLEET." });
    send(p1.ws, { type: "game_start", message: "OPPONENT DETECTED. PLACE YOUR FLEET." });
  }
}

console.log(`BATTLESHIP SERVER ONLINE — PORT ${PORT}`);
