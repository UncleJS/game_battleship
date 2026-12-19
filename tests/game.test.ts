// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 UncleJS

import { describe, expect, test } from "bun:test";
import { Board, Game, type FireOutcome } from "../game";

type Fleet = { name: string; start: unknown; direction: unknown }[];

/** A valid fleet on rows 0, 2, 4, 6, 8 (17 ship cells); odd rows stay empty. */
function fleet(): Fleet {
  return [
    { name: "Carrier", start: [0, 0], direction: "horizontal" },
    { name: "Battleship", start: [2, 0], direction: "horizontal" },
    { name: "Cruiser", start: [4, 0], direction: "horizontal" },
    { name: "Submarine", start: [6, 0], direction: "horizontal" },
    { name: "Destroyer", start: [8, 0], direction: "horizontal" },
  ];
}

const SHIP_CELLS: [number, number][] = [
  ...[0, 1, 2, 3, 4].map((c) => [0, c] as [number, number]),
  ...[0, 1, 2, 3].map((c) => [2, c] as [number, number]),
  ...[0, 1, 2].map((c) => [4, c] as [number, number]),
  ...[0, 1, 2].map((c) => [6, c] as [number, number]),
  ...[0, 1].map((c) => [8, c] as [number, number]),
];

/** Cells guaranteed empty with fleet(): odd rows. */
const EMPTY_CELLS: [number, number][] = [1, 3, 5, 7, 9].flatMap((r) =>
  Array.from({ length: 10 }, (_, c) => [r, c] as [number, number])
);

function placingGame(): Game<string> {
  const g = new Game<string>();
  expect(g.addPlayer("p0")).toBe(0);
  expect(g.addPlayer("p1")).toBe(1);
  expect(g.phase).toBe("placing");
  return g;
}

function battleGame(): Game<string> {
  const g = placingGame();
  expect(g.placeShips(0, fleet())).toBeNull();
  expect(g.placeShips(1, fleet())).toBeNull();
  expect(g.phase).toBe("battle");
  expect(g.currentTurn).toBe(0);
  return g;
}

function withShip(index: number, patch: Record<string, unknown>): unknown[] {
  const f: unknown[] = fleet();
  f[index] = { ...(f[index] as object), ...patch };
  return f;
}

/** Plays to the end: player 0 sinks everything while player 1 only misses. */
function playToWin(g: Game<string>): FireOutcome {
  let last: FireOutcome | string = "none";
  SHIP_CELLS.forEach((cell, i) => {
    last = g.fire(0, cell);
    expect(typeof last).toBe("object");
    if (i < SHIP_CELLS.length - 1) {
      expect(g.fire(1, EMPTY_CELLS[i])).toMatchObject({ result: "miss" });
    }
  });
  return last as unknown as FireOutcome;
}

describe("lobby", () => {
  test("third player is rejected", () => {
    const g = placingGame();
    expect(g.addPlayer("p2")).toBeNull();
  });
});

describe("fleet placement", () => {
  test("accepts a valid fleet and only starts battle when both are placed", () => {
    const g = placingGame();
    expect(g.placeShips(0, fleet())).toBeNull();
    expect(g.phase).toBe("placing");
    expect(g.players[0]!.board.ships).toHaveLength(5);
    expect(g.placeShips(0, fleet())).toBe("Ships already placed");
    expect(g.placeShips(1, fleet())).toBeNull();
    expect(g.phase).toBe("battle");
  });

  test("accepts vertical ships at the board edge", () => {
    const b = new Board();
    expect(b.placeShip({ name: "Carrier", start: [5, 9], direction: "vertical" })).toBe(true);
    expect(b.grid[9][9]).toBe("ship");
  });

  test("rejects an unknown direction", () => {
    const g = placingGame();
    expect(g.placeShips(0, withShip(0, { direction: "diagonal" }))).toBe("Invalid placement for Carrier");
    expect(g.placeShips(0, withShip(0, { direction: undefined }))).toBe("Invalid placement for Carrier");
    expect(g.players[0]!.shipsPlaced).toBe(false);
  });

  test("rejects string, fractional, negative and out-of-range coordinates", () => {
    const g = placingGame();
    for (const start of [["0", "0"], [0.5, 0], [-1, 0], [0, 10], [10, 0], [0], [0, 0, 0], "0,0", null, [NaN, 0]]) {
      expect(g.placeShips(0, withShip(4, { start }))).toBe("Invalid placement for Destroyer");
    }
    expect(g.players[0]!.shipsPlaced).toBe(false);
  });

  test("rejects a ship running off the board", () => {
    const g = placingGame();
    expect(g.placeShips(0, withShip(0, { start: [0, 6] }))).toBe("Invalid placement for Carrier");
  });

  test("rejects overlapping ships", () => {
    const g = placingGame();
    expect(g.placeShips(0, withShip(1, { start: [0, 2], direction: "vertical" }))).toBe(
      "Invalid placement for Battleship"
    );
    expect(g.players[0]!.shipsPlaced).toBe(false);
    expect(g.players[0]!.board.ships).toHaveLength(0);
  });

  test("rejects missing and duplicate ships", () => {
    const g = placingGame();
    expect(g.placeShips(0, fleet().slice(0, 4))).toBe("Must place exactly 5 ships");
    expect(g.placeShips(0, withShip(4, { name: "Carrier", start: [8, 0] }))).toBe("Missing ship: Destroyer");
    expect(g.placeShips(0, withShip(4, { name: "Rowboat" }))).toBe("Invalid ship");
    expect(g.placeShips(0, withShip(4, { name: "constructor" }))).toBe("Invalid ship");
  });

  test("rejects non-array and malformed fleets", () => {
    const g = placingGame();
    for (const bad of [5, null, undefined, "ships", { 0: fleet()[0] }, [1, 2, 3, 4, 5], [null, null, null, null, null]]) {
      expect(typeof g.placeShips(0, bad)).toBe("string");
    }
    expect(g.players[0]!.shipsPlaced).toBe(false);
  });

  test("rejects placement outside the placing phase", () => {
    const g = new Game<string>();
    g.addPlayer("p0");
    expect(g.placeShips(0, fleet())).toBe("Game is not in placement phase");
  });
});

describe("firing", () => {
  test("rejects a shot out of turn without changing the turn", () => {
    const g = battleGame();
    expect(g.fire(1, [0, 0])).toBe("Not your turn");
    expect(g.currentTurn).toBe(0);
  });

  test("rejects out-of-range and non-integer targets, keeping the turn", () => {
    const g = battleGame();
    for (const target of [[99, 0], [0, -1], [10, 10], [0.5, 1], ["1", "1"], [1], null, undefined, "1,1", [NaN, NaN]]) {
      expect(g.fire(0, target)).toBe("Invalid target");
      expect(g.currentTurn).toBe(0);
    }
  });

  test("rejects __proto__ targets without polluting prototypes", () => {
    const g = battleGame();
    expect(g.fire(0, ["__proto__", "map"])).toBe("Invalid target");
    expect(typeof Array.prototype.map).toBe("function");
    expect(typeof [].map).toBe("function");
    expect(g.currentTurn).toBe(0);
  });

  test("Board.receiveShot also validates on its own", () => {
    const b = new Board();
    expect(b.receiveShot("__proto__", "map")).toBe("Invalid target");
    expect(b.receiveShot(99, 0)).toBe("Invalid target");
    expect(typeof Array.prototype.map).toBe("function");
  });

  test("echoes validated integer coordinates", () => {
    const g = battleGame();
    const out = g.fire(0, [1, 5]) as FireOutcome;
    expect(out).toMatchObject({ row: 1, col: 5, result: "miss", shipName: null, shipCells: null, gameOver: false });
    expect(g.currentTurn).toBe(1);
  });

  test("a repeat shot is rejected and the turn is kept", () => {
    const g = battleGame();
    expect(g.fire(0, [1, 1])).toMatchObject({ result: "miss" });
    expect(g.fire(1, [0, 0])).toMatchObject({ result: "hit" });
    expect(g.fire(0, [1, 1])).toBe("Already fired at that position");
    expect(g.currentTurn).toBe(0);
    expect(g.fire(0, [5, 5])).toMatchObject({ result: "miss" });
    expect(g.fire(1, [0, 0])).toBe("Already fired at that position");
    expect(g.currentTurn).toBe(1);
  });

  test("hit does not reveal the ship name; sunk reveals name and cells", () => {
    const g = battleGame();
    expect(g.fire(0, [8, 0])).toMatchObject({ result: "hit", shipName: null, shipCells: null });
    g.fire(1, [9, 9]);
    const sunk = g.fire(0, [8, 1]) as FireOutcome;
    expect(sunk.result).toBe("sunk");
    expect(sunk.shipName).toBe("Destroyer");
    expect(sunk.shipCells).toEqual([[8, 0], [8, 1]]);
    expect(sunk.gameOver).toBe(false);
    expect(g.phase).toBe("battle");
  });

  test("sinking the last ship ends the game", () => {
    const g = battleGame();
    const last = playToWin(g);
    expect(last.result).toBe("sunk");
    expect(last.shipName).toBe("Destroyer");
    expect(last.gameOver).toBe(true);
    expect(g.phase).toBe("over");
    expect(g.players[1]!.board.allSunk()).toBe(true);
    expect(g.fire(1, [0, 0])).toBe("Not in battle phase");
  });

  test("firing before battle is rejected", () => {
    const g = placingGame();
    expect(g.fire(0, [0, 0])).toBe("Not in battle phase");
  });
});

describe("rematch", () => {
  test("is refused while the battle is still running", () => {
    const g = battleGame();
    expect(g.requestRematch(0)).toBe("No finished battle to restart");
    expect(g.requestRematch(1)).toBe("No finished battle to restart");
    expect(g.phase).toBe("battle");
  });

  test("is refused during placement", () => {
    const g = placingGame();
    expect(g.requestRematch(0)).toBe("No finished battle to restart");
  });

  test("requires both players, then resets to placement", () => {
    const g = battleGame();
    playToWin(g);
    expect(g.requestRematch(1)).toBe("waiting");
    expect(g.requestRematch(1)).toBe("waiting");
    expect(g.phase).toBe("over");
    expect(g.requestRematch(0)).toBe("restarted");
    expect(g.phase).toBe("placing");
    expect(g.currentTurn).toBe(0);
    for (const p of g.players) {
      expect(p!.shipsPlaced).toBe(false);
      expect(p!.wantsRematch).toBe(false);
      expect(p!.board.ships).toHaveLength(0);
    }
    expect(g.players[0]!.ws).toBe("p0");
    expect(g.players[1]!.ws).toBe("p1");
    // A second, late request after the reset is refused rather than double-resetting.
    expect(g.requestRematch(0)).toBe("No finished battle to restart");
  });
});
