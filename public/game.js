// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 UncleJS

const BOARD_SIZE = 10;
const ROW_LABELS = "ABCDEFGHIJ";
const COL_LABELS = ["1","2","3","4","5","6","7","8","9","10"];

const SHIPS = [
  { name: "Carrier", size: 5 },
  { name: "Battleship", size: 4 },
  { name: "Cruiser", size: 3 },
  { name: "Submarine", size: 3 },
  { name: "Destroyer", size: 2 },
];

const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 15000;
const GAME_OVER_DELAY_MS = 1500;

let ws;
let currentShipIndex = 0;
let direction = "horizontal";
let placedShips = [];
let myBoard = emptyBoard("empty");
let enemyBoard = emptyBoard("unknown");
let myTurn = false;
let gameActive = false;
let currentPhase = "lobby";
let fleetSent = false;       // place_ships sent, awaiting server reply
let pendingShot = false;     // fire sent, awaiting server reply
let gameOverTimer = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let lobbyRejection = "";     // server error received while not seated (e.g. game full)

const $ = (id) => document.getElementById(id);

function emptyBoard(fill) {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(fill));
}

function isIndex(v) {
  return Number.isInteger(v) && v >= 0 && v < BOARD_SIZE;
}

/** Returns [row, col] if `t` is a valid in-range coordinate, else null. */
function validCoord(t) {
  return Array.isArray(t) && t.length === 2 && isIndex(t[0]) && isIndex(t[1]) ? [t[0], t[1]] : null;
}

function validCells(list) {
  return Array.isArray(list) ? list.map(validCoord).filter(Boolean) : [];
}

function cellLabel(r, c) {
  return `${ROW_LABELS[r]}${COL_LABELS[c]}`;
}

// --- CONNECTION ---

function connect() {
  clearTimeout(reconnectTimer);
  reconnectTimer = null;

  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${location.host}/ws`);

  ws.onopen = () => {
    lobbyRejection = "";
    $("lobby-notice").textContent = "";
    showLobby("ESTABLISHING CONNECTION...");
  };

  ws.onmessage = (event) => {
    let msg;
    try {
      msg = JSON.parse(event.data);
    } catch {
      return;
    }
    if (msg && typeof msg === "object") handleMessage(msg);
  };

  ws.onclose = () => {
    gameActive = false;
    myTurn = false;
    fleetSent = false;
    pendingShot = false;
    clearGameOverTimer();
    $("lobby-notice").textContent = lobbyRejection || "CONNECTION LOST — RECONNECTING";
    scheduleReconnect();
  };
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  const delay = Math.min(RECONNECT_BASE_MS * 2 ** reconnectAttempts, RECONNECT_MAX_MS);
  reconnectAttempts++;
  showLobby(`RECONNECTING IN ${Math.round(delay / 1000)}S...`);
  reconnectTimer = setTimeout(connect, delay);
}

function sendMessage(data) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  ws.send(JSON.stringify(data));
  return true;
}

// --- MESSAGES ---

function handleMessage(msg) {
  switch (msg.type) {
    case "waiting":
      reconnectAttempts = 0;
      gameActive = false;
      showLobby(msg.message);
      break;

    case "game_start":
      reconnectAttempts = 0;
      startNewRound(msg.message);
      break;

    case "ships_placed":
      fleetSent = false;
      $("placement-msg").textContent = msg.message;
      break;

    case "battle_start":
      myTurn = msg.yourTurn === true;
      pendingShot = false;
      showPhase("battle");
      buildBattleGrids();
      updateTurnIndicator();
      break;

    case "fire_result":
      handleFireResult(msg);
      break;

    case "opponent_fire":
      handleOpponentFire(msg);
      break;

    case "game_over":
      handleGameOver(msg);
      break;

    case "rematch_waiting":
    case "rematch_requested":
      $("gameover-sub").textContent = msg.message;
      break;

    case "opponent_disconnected":
      gameActive = false;
      myTurn = false;
      fleetSent = false;
      pendingShot = false;
      clearGameOverTimer();
      $("lobby-notice").textContent = "ENEMY HAS RETREATED";
      showLobby("WAITING FOR PLAYER 2...");
      break;

    case "error":
      handleServerError(msg);
      break;
  }
}

function handleServerError(msg) {
  const text = String(msg.message || "ERROR").toUpperCase();
  console.error("Server:", msg.message);

  if (currentPhase === "placement") {
    $("placement-msg").textContent = text;
    if (fleetSent) {
      fleetSent = false;
      $("reset-btn").classList.remove("hidden");
      if (currentShipIndex >= SHIPS.length) $("confirm-btn").classList.remove("hidden");
    }
  } else if (currentPhase === "battle") {
    $("battle-msg").textContent = text;
    if (pendingShot) {
      pendingShot = false;
      myTurn = typeof msg.yourTurn === "boolean" ? msg.yourTurn : true;
      updateTurnIndicator();
    }
  } else if (currentPhase === "gameover") {
    $("gameover-sub").textContent = text;
  } else {
    lobbyRejection = text;
    $("lobby-notice").textContent = text;
  }
}

function showPhase(phase) {
  currentPhase = phase;
  document.querySelectorAll(".phase").forEach((el) => el.classList.add("hidden"));
  $(phase).classList.remove("hidden");
}

function showLobby(message) {
  showPhase("lobby");
  $("lobby-msg").textContent = message;
}

function clearGameOverTimer() {
  if (gameOverTimer !== null) {
    clearTimeout(gameOverTimer);
    gameOverTimer = null;
  }
}

function startNewRound(message) {
  clearGameOverTimer();
  gameActive = true;
  myTurn = false;
  fleetSent = false;
  pendingShot = false;
  currentShipIndex = 0;
  direction = "horizontal";
  placedShips = [];
  myBoard = emptyBoard("empty");
  enemyBoard = emptyBoard("unknown");

  $("lobby-notice").textContent = "";
  $("placement-msg").textContent = message || "PLACE YOUR FLEET";
  $("battle-msg").textContent = "ENGAGE THE ENEMY";
  $("confirm-btn").classList.add("hidden");
  $("reset-btn").classList.remove("hidden");
  $("ship-direction").textContent = "DIRECTION: HORIZONTAL";
  const over = $("gameover-msg");
  over.textContent = "";
  over.classList.remove("win", "lose");
  $("gameover-sub").textContent = "";

  showPhase("placement");
  refreshPlacementGrid();
  updateShipList();
  updateCurrentShipDisplay();
}

// --- GRID BUILDING ---

function buildGrid(container, board, onClick, showShips) {
  // Keep keyboard focus on the same cell across rebuilds.
  const active = document.activeElement;
  let focusKey = null;
  if (active && container.contains(active) && active.dataset.row !== undefined) {
    focusKey = `${active.dataset.row},${active.dataset.col}`;
  }

  container.innerHTML = "";
  let toFocus = null;

  const corner = document.createElement("div");
  corner.className = "corner-cell";
  corner.setAttribute("aria-hidden", "true");
  container.appendChild(corner);

  for (let c = 0; c < BOARD_SIZE; c++) {
    const header = document.createElement("div");
    header.className = "header-cell";
    header.setAttribute("aria-hidden", "true");
    header.textContent = COL_LABELS[c];
    container.appendChild(header);
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    const rowHeader = document.createElement("div");
    rowHeader.className = "row-header";
    rowHeader.setAttribute("aria-hidden", "true");
    rowHeader.textContent = ROW_LABELS[r];
    container.appendChild(rowHeader);

    for (let c = 0; c < BOARD_SIZE; c++) {
      let cell;
      if (onClick) {
        // Native buttons give focus plus Enter/Space activation for free.
        cell = document.createElement("button");
        cell.type = "button";
        cell.addEventListener("click", () => onClick(r, c));
      } else {
        cell = document.createElement("div");
        cell.setAttribute("role", "img");
      }
      cell.className = "cell";
      cell.dataset.row = r;
      cell.dataset.col = c;

      applyCellState(cell, board[r][c], showShips);
      container.appendChild(cell);
      if (focusKey === `${r},${c}`) toFocus = cell;
    }
  }

  // Focus only once the grid is complete (focusin handlers read sibling cells).
  if (toFocus) toFocus.focus();
}

function applyCellState(cell, state, showShips) {
  cell.classList.remove("ship", "hit", "miss", "sunk");
  cell.textContent = "";
  let label = "";

  switch (state) {
    case "ship":
      if (showShips) {
        cell.classList.add("ship");
        label = "ship";
      }
      break;
    case "hit":
      cell.classList.add("hit");
      cell.textContent = "X";
      label = "hit";
      break;
    case "miss":
      cell.classList.add("miss");
      cell.textContent = "·";
      label = "miss";
      break;
    case "sunk":
      cell.classList.add("sunk");
      cell.textContent = "X";
      label = "sunk";
      break;
  }

  const name = cellLabel(Number(cell.dataset.row), Number(cell.dataset.col));
  cell.setAttribute("aria-label", label ? `${name} ${label}` : name);
}

// --- PLACEMENT ---

function refreshPlacementGrid() {
  buildGrid($("placement-grid"), myBoard, handlePlacementClick, true);
}

function handlePlacementClick(row, col) {
  if (currentShipIndex >= SHIPS.length) return;

  const ship = SHIPS[currentShipIndex];
  const cells = getShipCells(row, col, ship.size, direction);

  if (!cells || !isValidPlacement(cells)) return;

  for (const [r, c] of cells) {
    myBoard[r][c] = "ship";
  }

  placedShips.push({
    name: ship.name,
    start: [row, col],
    direction: direction,
  });

  currentShipIndex++;
  updateShipList();
  updateCurrentShipDisplay();
  refreshPlacementGrid();

  if (currentShipIndex >= SHIPS.length) {
    $("confirm-btn").classList.remove("hidden");
  }
}

function previewAt(cell) {
  clearPreview();
  if (!cell || currentShipIndex >= SHIPS.length) return;

  const row = parseInt(cell.dataset.row, 10);
  const col = parseInt(cell.dataset.col, 10);
  const ship = SHIPS[currentShipIndex];
  const cells = getShipCells(row, col, ship.size, direction);

  if (!cells) return;

  const valid = isValidPlacement(cells);
  const grid = $("placement-grid");

  for (const [r, c] of cells) {
    const idx = (r + 1) * 11 + (c + 1);
    const el = grid.children[idx];
    if (el) {
      el.classList.add(valid ? "preview" : "preview-invalid");
    }
  }
}

function handlePlacementHover(e) {
  previewAt(e.target.closest(".cell"));
}

function clearPreview() {
  document.querySelectorAll(".preview, .preview-invalid").forEach((el) => {
    el.classList.remove("preview", "preview-invalid");
  });
}

function getShipCells(row, col, size, dir) {
  const cells = [];
  for (let i = 0; i < size; i++) {
    const r = dir === "vertical" ? row + i : row;
    const c = dir === "horizontal" ? col + i : col;
    if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) return null;
    cells.push([r, c]);
  }
  return cells;
}

function isValidPlacement(cells) {
  return cells.every(([r, c]) => myBoard[r][c] === "empty");
}

function rotate() {
  if (currentPhase !== "placement") return;
  direction = direction === "horizontal" ? "vertical" : "horizontal";
  $("ship-direction").textContent = `DIRECTION: ${direction.toUpperCase()}`;
  const focused = document.activeElement;
  if (focused && $("placement-grid").contains(focused)) {
    previewAt(focused.closest(".cell"));
  } else {
    clearPreview();
  }
}

function updateShipList() {
  const container = $("ship-list");
  container.innerHTML = "";
  for (let i = 0; i < SHIPS.length; i++) {
    const entry = document.createElement("div");
    entry.className = "ship-entry" + (i < currentShipIndex ? " placed" : "");
    const blocks = "█".repeat(SHIPS[i].size) + "░".repeat(5 - SHIPS[i].size);
    entry.textContent = `${SHIPS[i].name.toUpperCase().padEnd(12)} ${blocks} (${SHIPS[i].size})`;
    container.appendChild(entry);
  }
}

function updateCurrentShipDisplay() {
  const el = $("current-ship");
  if (currentShipIndex < SHIPS.length) {
    el.textContent = `DEPLOYING: ${SHIPS[currentShipIndex].name.toUpperCase()} (${SHIPS[currentShipIndex].size})`;
  } else {
    el.textContent = "ALL SHIPS POSITIONED";
  }
}

function confirmShips() {
  if (currentShipIndex < SHIPS.length || fleetSent) return;
  if (!sendMessage({ type: "place_ships", ships: placedShips })) {
    $("placement-msg").textContent = "CONNECTION LOST — RECONNECTING";
    return;
  }
  fleetSent = true;
  $("confirm-btn").classList.add("hidden");
  $("reset-btn").classList.add("hidden");
  $("placement-msg").textContent = "FLEET DEPLOYED. AWAITING ENEMY...";
}

function resetPlacement() {
  if (fleetSent) return;
  currentShipIndex = 0;
  placedShips = [];
  myBoard = emptyBoard("empty");
  $("confirm-btn").classList.add("hidden");
  refreshPlacementGrid();
  updateShipList();
  updateCurrentShipDisplay();
}

// --- BATTLE ---

function buildBattleGrids() {
  buildGrid($("my-grid"), myBoard, null, true);
  buildGrid($("enemy-grid"), enemyBoard, handleFireClick, false);
}

function handleFireClick(row, col) {
  if (!myTurn || !gameActive || pendingShot) return;
  if (enemyBoard[row][col] !== "unknown") return;

  if (!sendMessage({ type: "fire", target: [row, col] })) return;
  pendingShot = true;
  myTurn = false;
  updateTurnIndicator();
}

/** Applies a shot result to `board`; sunk ships mark every cell of the ship. */
function applyShot(board, msg) {
  const target = validCoord(msg.target);
  if (msg.result === "sunk") {
    const cells = validCells(msg.shipCells);
    for (const [r, c] of cells) board[r][c] = "sunk";
    if (target) board[target[0]][target[1]] = "sunk";
  } else if (target) {
    board[target[0]][target[1]] = msg.result === "miss" ? "miss" : "hit";
  }
}

function shipLabel(msg) {
  return String(msg.shipName || "VESSEL").toUpperCase();
}

function handleFireResult(msg) {
  pendingShot = false;
  applyShot(enemyBoard, msg);
  if (msg.result === "sunk") {
    $("battle-msg").textContent = `ENEMY ${shipLabel(msg)} DESTROYED`;
  }

  myTurn = msg.yourTurn === true;
  buildBattleGrids();
  updateTurnIndicator();
}

function handleOpponentFire(msg) {
  applyShot(myBoard, msg);
  if (msg.result === "sunk") {
    $("battle-msg").textContent = `YOUR ${shipLabel(msg)} WAS DESTROYED`;
  }

  myTurn = msg.yourTurn === true;
  buildBattleGrids();
  updateTurnIndicator();
}

function updateTurnIndicator() {
  const el = $("turn-indicator");
  if (myTurn) {
    el.textContent = ">> YOUR TURN — SELECT TARGET <<";
    el.className = "your-turn";
  } else {
    el.textContent = "ENEMY IS TARGETING...";
    el.className = "waiting-turn";
  }
}

function handleGameOver(msg) {
  pendingShot = false;
  myTurn = false;
  applyShot(msg.won ? enemyBoard : myBoard, msg);
  buildBattleGrids();
  updateTurnIndicator();

  gameActive = false;

  clearGameOverTimer();
  gameOverTimer = setTimeout(() => {
    gameOverTimer = null;
    showPhase("gameover");
    const el = $("gameover-msg");
    el.textContent = msg.message;
    el.classList.remove("win", "lose");
    el.classList.add(msg.won ? "win" : "lose");
  }, GAME_OVER_DELAY_MS);
}

function playAgain() {
  if (!sendMessage({ type: "play_again" })) {
    $("gameover-sub").textContent = "CONNECTION LOST — RECONNECTING";
  }
}

// --- THEME ---

function currentTheme() {
  return document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem("theme", theme);
  } catch {
    // Storage unavailable: theme still applies for this page view.
  }
  updateThemeToggle();
}

function updateThemeToggle() {
  const next = currentTheme() === "dark" ? "light" : "dark";
  const btn = $("theme-toggle");
  btn.textContent = next === "light" ? "LIGHT" : "DARK";
  btn.setAttribute("aria-label", `Switch to ${next} theme`);
}

// --- INPUT ---

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.key === "r" || e.key === "R") && currentPhase === "placement") {
    rotate();
  }
});

function init() {
  const placementGrid = $("placement-grid");
  placementGrid.addEventListener("mouseover", handlePlacementHover);
  placementGrid.addEventListener("focusin", handlePlacementHover);
  placementGrid.addEventListener("mouseout", clearPreview);
  placementGrid.addEventListener("focusout", clearPreview);

  $("rotate-btn").addEventListener("click", rotate);
  $("confirm-btn").addEventListener("click", confirmShips);
  $("reset-btn").addEventListener("click", resetPlacement);
  $("play-again-btn").addEventListener("click", playAgain);
  $("theme-toggle").addEventListener("click", () => {
    applyTheme(currentTheme() === "dark" ? "light" : "dark");
  });
  updateThemeToggle();

  connect();
}

init();
