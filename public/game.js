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

let ws;
let currentShipIndex = 0;
let direction = "horizontal";
let placedShips = [];
let myBoard = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill("empty"));
let enemyBoard = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill("unknown"));
let myTurn = false;
let gameActive = false;

function connect() {
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${location.host}/ws`);

  ws.onopen = () => {
    showPhase("lobby");
    document.getElementById("lobby-msg").textContent = "ESTABLISHING CONNECTION...";
  };

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    handleMessage(msg);
  };

  ws.onclose = () => {
    if (gameActive) {
      showPhase("gameover");
      document.getElementById("gameover-msg").textContent = "CONNECTION LOST";
      gameActive = false;
    }
  };
}

function handleMessage(msg) {
  switch (msg.type) {
    case "waiting":
      showPhase("lobby");
      document.getElementById("lobby-msg").textContent = msg.message;
      break;

    case "game_start":
      gameActive = true;
      currentShipIndex = 0;
      direction = "horizontal";
      placedShips = [];
      myBoard = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill("empty"));
      enemyBoard = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill("unknown"));
      showPhase("placement");
      buildPlacementGrid();
      updateShipList();
      updateCurrentShipDisplay();
      break;

    case "ships_placed":
      document.getElementById("placement-msg").textContent = msg.message;
      break;

    case "battle_start":
      myTurn = msg.yourTurn;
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

    case "opponent_disconnected":
      gameActive = false;
      showPhase("gameover");
      document.getElementById("gameover-msg").textContent = "ENEMY HAS RETREATED";
      break;

    case "error":
      console.error("Server:", msg.message);
      break;
  }
}

function showPhase(phase) {
  document.querySelectorAll(".phase").forEach((el) => el.classList.add("hidden"));
  document.getElementById(phase).classList.remove("hidden");
}

// --- GRID BUILDING ---

function buildGrid(container, board, onClick, showShips) {
  container.innerHTML = "";

  const corner = document.createElement("div");
  corner.className = "corner-cell";
  container.appendChild(corner);

  for (let c = 0; c < BOARD_SIZE; c++) {
    const header = document.createElement("div");
    header.className = "header-cell";
    header.textContent = COL_LABELS[c];
    container.appendChild(header);
  }

  for (let r = 0; r < BOARD_SIZE; r++) {
    const rowHeader = document.createElement("div");
    rowHeader.className = "row-header";
    rowHeader.textContent = ROW_LABELS[r];
    container.appendChild(rowHeader);

    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = document.createElement("div");
      cell.className = "cell";
      cell.dataset.row = r;
      cell.dataset.col = c;

      applyCellState(cell, board[r][c], showShips);

      if (onClick) {
        cell.addEventListener("click", () => onClick(r, c));
      }

      container.appendChild(cell);
    }
  }
}

function applyCellState(cell, state, showShips) {
  cell.classList.remove("ship", "hit", "miss", "sunk");
  cell.textContent = "";

  switch (state) {
    case "ship":
      if (showShips) cell.classList.add("ship");
      break;
    case "hit":
      cell.classList.add("hit");
      cell.textContent = "X";
      break;
    case "miss":
      cell.classList.add("miss");
      cell.textContent = "·";
      break;
    case "sunk":
      cell.classList.add("sunk");
      cell.textContent = "X";
      break;
  }
}

// --- PLACEMENT ---

function buildPlacementGrid() {
  const grid = document.getElementById("placement-grid");
  buildGrid(grid, myBoard, handlePlacementClick, true);

  grid.addEventListener("mouseover", handlePlacementHover);
  grid.addEventListener("mouseout", clearPreview);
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
    document.getElementById("confirm-btn").classList.remove("hidden");
  }
}

function handlePlacementHover(e) {
  const cell = e.target.closest(".cell");
  if (!cell || currentShipIndex >= SHIPS.length) return;

  clearPreview();

  const row = parseInt(cell.dataset.row);
  const col = parseInt(cell.dataset.col);
  const ship = SHIPS[currentShipIndex];
  const cells = getShipCells(row, col, ship.size, direction);

  if (!cells) return;

  const valid = isValidPlacement(cells);
  const grid = document.getElementById("placement-grid");

  for (const [r, c] of cells) {
    const idx = (r + 1) * 11 + (c + 1);
    const el = grid.children[idx];
    if (el) {
      el.classList.add(valid ? "preview" : "preview-invalid");
    }
  }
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

function refreshPlacementGrid() {
  const grid = document.getElementById("placement-grid");
  buildGrid(grid, myBoard, handlePlacementClick, true);
  grid.addEventListener("mouseover", handlePlacementHover);
  grid.addEventListener("mouseout", clearPreview);
}

function updateShipList() {
  const container = document.getElementById("ship-list");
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
  const el = document.getElementById("current-ship");
  if (currentShipIndex < SHIPS.length) {
    el.textContent = `DEPLOYING: ${SHIPS[currentShipIndex].name.toUpperCase()} (${SHIPS[currentShipIndex].size})`;
  } else {
    el.textContent = "ALL SHIPS POSITIONED";
  }
}

function confirmShips() {
  ws.send(JSON.stringify({ type: "place_ships", ships: placedShips }));
  document.getElementById("confirm-btn").classList.add("hidden");
  document.getElementById("reset-btn").classList.add("hidden");
  document.getElementById("placement-msg").textContent = "FLEET DEPLOYED. AWAITING ENEMY...";
}

function resetPlacement() {
  currentShipIndex = 0;
  placedShips = [];
  myBoard = Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill("empty"));
  document.getElementById("confirm-btn").classList.add("hidden");
  refreshPlacementGrid();
  updateShipList();
  updateCurrentShipDisplay();
}

// --- BATTLE ---

function buildBattleGrids() {
  buildGrid(document.getElementById("my-grid"), myBoard, null, true);
  buildGrid(document.getElementById("enemy-grid"), enemyBoard, handleFireClick, false);
}

function handleFireClick(row, col) {
  if (!myTurn || !gameActive) return;
  if (enemyBoard[row][col] !== "unknown") return;

  ws.send(JSON.stringify({ type: "fire", target: [row, col] }));
  myTurn = false;
  updateTurnIndicator();
}

function handleFireResult(msg) {
  const [row, col] = msg.target;
  if (msg.result === "miss") {
    enemyBoard[row][col] = "miss";
  } else if (msg.result === "sunk") {
    if (msg.shipCells) {
      for (const [r, c] of msg.shipCells) {
        enemyBoard[r][c] = "sunk";
      }
    } else {
      enemyBoard[row][col] = "sunk";
    }
    document.getElementById("battle-msg").textContent = `ENEMY ${msg.shipName.toUpperCase()} DESTROYED`;
  } else {
    enemyBoard[row][col] = "hit";
  }

  myTurn = msg.yourTurn;
  buildBattleGrids();
  updateTurnIndicator();
}

function handleOpponentFire(msg) {
  const [row, col] = msg.target;
  if (msg.result === "miss") {
    myBoard[row][col] = "miss";
  } else {
    myBoard[row][col] = msg.result === "sunk" ? "sunk" : "hit";
    if (msg.result === "sunk") {
      document.getElementById("battle-msg").textContent = `YOUR ${msg.shipName.toUpperCase()} WAS DESTROYED`;
    }
  }

  myTurn = msg.yourTurn;
  buildBattleGrids();
  updateTurnIndicator();
}

function updateTurnIndicator() {
  const el = document.getElementById("turn-indicator");
  if (myTurn) {
    el.textContent = ">> YOUR TURN — SELECT TARGET <<";
    el.className = "your-turn";
  } else {
    el.textContent = "ENEMY IS TARGETING...";
    el.className = "waiting-turn";
  }
}

function handleGameOver(msg) {
  if (msg.target) {
    const [row, col] = msg.target;
    if (msg.won) {
      enemyBoard[row][col] = msg.result === "sunk" ? "sunk" : "hit";
    } else {
      myBoard[row][col] = msg.result === "sunk" ? "sunk" : "hit";
    }
    buildBattleGrids();
  }

  gameActive = false;

  setTimeout(() => {
    showPhase("gameover");
    const el = document.getElementById("gameover-msg");
    el.textContent = msg.message;
    if (msg.won) {
      el.style.color = "#33ff33";
    } else {
      el.style.color = "#ff3333";
      el.style.textShadow = "0 0 10px #ff3333, 0 0 20px #ff3333";
    }
  }, 1500);
}

function playAgain() {
  ws.send(JSON.stringify({ type: "play_again" }));
  document.getElementById("gameover-msg").style.color = "";
  document.getElementById("gameover-msg").style.textShadow = "";
}

// --- KEYBOARD ---

document.addEventListener("keydown", (e) => {
  if (e.key === "r" || e.key === "R") {
    direction = direction === "horizontal" ? "vertical" : "horizontal";
    document.getElementById("ship-direction").textContent =
      `DIRECTION: ${direction.toUpperCase()}`;
    clearPreview();
  }
});

// --- INIT ---

connect();
