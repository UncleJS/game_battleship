// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 UncleJS

export const BOARD_SIZE = 10;

export const SHIP_DEFINITIONS: Record<string, number> = {
  Carrier: 5,
  Battleship: 4,
  Cruiser: 3,
  Submarine: 3,
  Destroyer: 2,
};

export type CellState = "empty" | "ship" | "hit" | "miss";
export type Direction = "horizontal" | "vertical";
export type Coord = [number, number];
export type ShotResult = "hit" | "miss" | "sunk";

export interface ShipPlacement {
  name: string;
  start: Coord;
  direction: Direction;
}

export interface Ship {
  name: string;
  cells: Coord[];
  hits: Set<string>;
}

export interface ShotOutcome {
  result: ShotResult;
  /** Name of the ship, only when it was sunk by this shot. */
  shipName: string | null;
  /** All cells of the ship, only when it was sunk by this shot. */
  shipCells: Coord[] | null;
}

export interface FireOutcome extends ShotOutcome {
  row: number;
  col: number;
  gameOver: boolean;
}

/** True for an integer board index 0..BOARD_SIZE-1. */
export function isBoardIndex(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < BOARD_SIZE;
}

/** Returns a validated [row, col] copy, or null if `v` is not exactly two board indices. */
export function parseCoord(v: unknown): Coord | null {
  if (!Array.isArray(v) || v.length !== 2) return null;
  const [row, col] = v;
  if (!isBoardIndex(row) || !isBoardIndex(col)) return null;
  return [row, col];
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function isShipName(v: unknown): v is string {
  return typeof v === "string" && Object.hasOwn(SHIP_DEFINITIONS, v);
}

export class Board {
  grid: CellState[][];
  ships: Ship[] = [];

  constructor() {
    this.grid = Array.from({ length: BOARD_SIZE }, () =>
      Array<CellState>(BOARD_SIZE).fill("empty")
    );
  }

  /** Places one ship. Returns false (and changes nothing) if the placement is invalid. */
  placeShip(placement: unknown): boolean {
    if (!isPlainObject(placement)) return false;
    const { name, start, direction } = placement;
    if (!isShipName(name)) return false;
    if (direction !== "horizontal" && direction !== "vertical") return false;
    const origin = parseCoord(start);
    if (!origin) return false;
    if (this.ships.some((s) => s.name === name)) return false;

    const size = SHIP_DEFINITIONS[name];
    const cells: Coord[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < size; i++) {
      const row = direction === "vertical" ? origin[0] + i : origin[0];
      const col = direction === "horizontal" ? origin[1] + i : origin[1];

      if (!isBoardIndex(row) || !isBoardIndex(col)) return false;
      if (this.grid[row][col] !== "empty") return false;
      const key = `${row},${col}`;
      if (seen.has(key)) return false;
      seen.add(key);

      cells.push([row, col]);
    }

    for (const [r, c] of cells) {
      this.grid[r][c] = "ship";
    }

    this.ships.push({ name, cells, hits: new Set() });
    return true;
  }

  /**
   * Resolves a shot. Returns an error string for invalid coordinates or a
   * cell that was already shot; the board is unchanged in that case.
   */
  receiveShot(row: unknown, col: unknown): ShotOutcome | string {
    if (!isBoardIndex(row) || !isBoardIndex(col)) return "Invalid target";

    const state = this.grid[row][col];
    if (state === "hit" || state === "miss") return "Already fired at that position";

    if (state === "ship") {
      this.grid[row][col] = "hit";
      const ship = this.ships.find((s) => s.cells.some(([r, c]) => r === row && c === col));
      if (ship) {
        ship.hits.add(`${row},${col}`);
        if (ship.hits.size === ship.cells.length) {
          return {
            result: "sunk",
            shipName: ship.name,
            shipCells: ship.cells.map(([r, c]) => [r, c] as Coord),
          };
        }
      }
      return { result: "hit", shipName: null, shipCells: null };
    }

    this.grid[row][col] = "miss";
    return { result: "miss", shipName: null, shipCells: null };
  }

  allSunk(): boolean {
    return this.ships.length > 0 && this.ships.every((s) => s.hits.size === s.cells.length);
  }
}

export type GamePhase = "waiting" | "placing" | "battle" | "over";

export interface PlayerState<W = unknown> {
  ws: W;
  board: Board;
  shipsPlaced: boolean;
  wantsRematch: boolean;
}

export type RematchResult = "waiting" | "restarted";

/**
 * Pure game state for one two-player match. `ws` is an opaque handle owned by
 * the caller (the server stores its socket there); the logic never touches it.
 */
export class Game<W = unknown> {
  players: [PlayerState<W> | null, PlayerState<W> | null] = [null, null];
  phase: GamePhase = "waiting";
  currentTurn: 0 | 1 = 0;

  addPlayer(ws: W): 0 | 1 | null {
    const fresh = (): PlayerState<W> => ({
      ws,
      board: new Board(),
      shipsPlaced: false,
      wantsRematch: false,
    });
    if (this.players[0] === null) {
      this.players[0] = fresh();
      return 0;
    }
    if (this.players[1] === null) {
      this.players[1] = fresh();
      this.phase = "placing";
      return 1;
    }
    return null;
  }

  placeShips(playerIndex: number, ships: unknown): string | null {
    if (this.phase !== "placing") return "Game is not in placement phase";

    const player = this.players[playerIndex];
    if (!player) return "Player not found";
    if (player.shipsPlaced) return "Ships already placed";

    if (!Array.isArray(ships)) return "Invalid fleet";

    const requiredShips = Object.keys(SHIP_DEFINITIONS);
    if (ships.length !== requiredShips.length) {
      return `Must place exactly ${requiredShips.length} ships`;
    }
    for (const ship of ships) {
      if (!isPlainObject(ship) || !isShipName(ship.name)) return "Invalid ship";
    }
    const providedNames = new Set(ships.map((s) => s.name));
    for (const name of requiredShips) {
      if (!providedNames.has(name)) return `Missing ship: ${name}`;
    }

    const board = new Board();
    for (const ship of ships) {
      if (!board.placeShip(ship)) return `Invalid placement for ${ship.name}`;
    }

    player.board = board;
    player.shipsPlaced = true;

    if (this.players[0]?.shipsPlaced && this.players[1]?.shipsPlaced) {
      this.phase = "battle";
      this.currentTurn = 0;
    }

    return null;
  }

  /**
   * Fires at the opponent. On any error the turn is NOT passed. `target` must
   * be [row, col] with integer board indices; the returned row/col are the
   * validated values to echo to clients.
   */
  fire(playerIndex: number, target: unknown): FireOutcome | string {
    if (this.phase !== "battle") return "Not in battle phase";
    if (playerIndex !== this.currentTurn) return "Not your turn";

    const coord = parseCoord(target);
    if (!coord) return "Invalid target";
    const [row, col] = coord;

    const opponentIndex = playerIndex === 0 ? 1 : 0;
    const opponent = this.players[opponentIndex];
    if (!opponent) return "Opponent not found";

    const shot = opponent.board.receiveShot(row, col);
    if (typeof shot === "string") return shot;

    const gameOver = opponent.board.allSunk();
    if (gameOver) {
      this.phase = "over";
    } else {
      this.currentTurn = opponentIndex;
    }

    return { ...shot, row, col, gameOver };
  }

  /**
   * Records that a player wants a rematch. Only valid once the battle is over
   * and both players are present. The game resets to placement only when
   * both players have asked.
   */
  requestRematch(playerIndex: number): RematchResult | string {
    if (this.phase !== "over") return "No finished battle to restart";
    const player = this.players[playerIndex];
    const [p0, p1] = this.players;
    if (!player || !p0 || !p1) return "Opponent not present";

    player.wantsRematch = true;
    if (!(p0.wantsRematch && p1.wantsRematch)) return "waiting";

    for (const p of [p0, p1]) {
      p.board = new Board();
      p.shipsPlaced = false;
      p.wantsRematch = false;
    }
    this.phase = "placing";
    this.currentTurn = 0;
    return "restarted";
  }
}
