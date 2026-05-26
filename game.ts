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

export interface ShipPlacement {
  name: string;
  start: [number, number];
  direction: Direction;
}

export interface Ship {
  name: string;
  cells: [number, number][];
  hits: Set<string>;
}

export class Board {
  grid: CellState[][];
  ships: Ship[] = [];

  constructor() {
    this.grid = Array.from({ length: BOARD_SIZE }, () =>
      Array(BOARD_SIZE).fill("empty")
    );
  }

  placeShip(placement: ShipPlacement): boolean {
    const size = SHIP_DEFINITIONS[placement.name];
    if (!size) return false;

    const cells: [number, number][] = [];
    for (let i = 0; i < size; i++) {
      const row =
        placement.direction === "vertical"
          ? placement.start[0] + i
          : placement.start[0];
      const col =
        placement.direction === "horizontal"
          ? placement.start[1] + i
          : placement.start[1];

      if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE)
        return false;
      if (this.grid[row][col] !== "empty") return false;

      cells.push([row, col]);
    }

    for (const [r, c] of cells) {
      this.grid[r][c] = "ship";
    }

    this.ships.push({ name: placement.name, cells, hits: new Set() });
    return true;
  }

  receiveShot(row: number, col: number): { result: "hit" | "miss" | "sunk"; shipName: string | null; shipCells?: [number, number][] } {
    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
      return { result: "miss", shipName: null };
    }

    if (this.grid[row][col] === "hit" || this.grid[row][col] === "miss") {
      return { result: "miss", shipName: null };
    }

    if (this.grid[row][col] === "ship") {
      this.grid[row][col] = "hit";
      const key = `${row},${col}`;

      for (const ship of this.ships) {
        const isPartOfShip = ship.cells.some(([r, c]) => r === row && c === col);
        if (isPartOfShip) {
          ship.hits.add(key);
          if (ship.hits.size === ship.cells.length) {
            return { result: "sunk", shipName: ship.name, shipCells: ship.cells };
          }
          return { result: "hit", shipName: ship.name };
        }
      }
    }

    this.grid[row][col] = "miss";
    return { result: "miss", shipName: null };
  }

  allSunk(): boolean {
    return this.ships.length > 0 && this.ships.every((s) => s.hits.size === s.cells.length);
  }
}

export type GamePhase = "waiting" | "placing" | "battle" | "over";

export interface PlayerState {
  ws: any;
  board: Board;
  shipsPlaced: boolean;
}

export class Game {
  players: [PlayerState | null, PlayerState | null] = [null, null];
  phase: GamePhase = "waiting";
  currentTurn: 0 | 1 = 0;

  addPlayer(ws: any): number | null {
    if (this.players[0] === null) {
      this.players[0] = { ws, board: new Board(), shipsPlaced: false };
      return 0;
    }
    if (this.players[1] === null) {
      this.players[1] = { ws, board: new Board(), shipsPlaced: false };
      this.phase = "placing";
      return 1;
    }
    return null;
  }

  removePlayer(playerIndex: number): void {
    this.players[playerIndex] = null;
    this.phase = "over";
  }

  placeShips(playerIndex: number, ships: ShipPlacement[]): string | null {
    if (this.phase !== "placing") return "Game is not in placement phase";

    const player = this.players[playerIndex];
    if (!player) return "Player not found";
    if (player.shipsPlaced) return "Ships already placed";

    const requiredShips = Object.keys(SHIP_DEFINITIONS);
    const providedNames = ships.map((s) => s.name);

    if (requiredShips.length !== providedNames.length) {
      return `Must place exactly ${requiredShips.length} ships`;
    }
    for (const name of requiredShips) {
      if (!providedNames.includes(name)) return `Missing ship: ${name}`;
    }

    player.board = new Board();
    for (const ship of ships) {
      if (!player.board.placeShip(ship)) {
        player.board = new Board();
        return `Invalid placement for ${ship.name}`;
      }
    }

    player.shipsPlaced = true;

    if (this.players[0]?.shipsPlaced && this.players[1]?.shipsPlaced) {
      this.phase = "battle";
      this.currentTurn = 0;
    }

    return null;
  }

  fire(playerIndex: number, row: number, col: number): { result: "hit" | "miss" | "sunk"; shipName: string | null } | string {
    if (this.phase !== "battle") return "Not in battle phase";
    if (playerIndex !== this.currentTurn) return "Not your turn";

    const opponentIndex = playerIndex === 0 ? 1 : 0;
    const opponent = this.players[opponentIndex];
    if (!opponent) return "Opponent not found";

    const shotResult = opponent.board.receiveShot(row, col);

    if (opponent.board.allSunk()) {
      this.phase = "over";
    } else {
      this.currentTurn = opponentIndex as 0 | 1;
    }

    return shotResult;
  }
}
