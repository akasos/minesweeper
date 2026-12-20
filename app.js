(function () {
  "use strict";

  var Game = MinesweeperGame.Game;
  var DIFFICULTIES = MinesweeperGame.DIFFICULTIES;
  var LONG_PRESS_MS = 400;
  var MIN_CELL = 18; // smallest cell that is still tappable; wider boards scroll sideways
  var MAX_CELL = 34;
  var BOARD_PADDING = 22; // board padding (8px each side) + border (3px each side)

  var boardEl = document.getElementById("board");
  var difficultyEl = document.getElementById("difficulty");
  var flagModeEl = document.getElementById("flag-mode");
  var newGameEl = document.getElementById("new-game");
  var mineCounterEl = document.getElementById("mine-counter");
  var timerEl = document.getElementById("timer");
  var messageEl = document.getElementById("message");

  var game = null;
  var cellEls = [];
  var flagMode = false;
  var timerId = null;
  var startTime = 0;
  var longPressTimer = null;
  var longPressFired = false;

  function pad(n) {
    var sign = n < 0 ? "-" : "";
    var s = String(Math.min(Math.abs(n), 999));
    while (s.length < (n < 0 ? 2 : 3)) s = "0" + s;
    return sign + s;
  }

  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function startTimer() {
    stopTimer();
    startTime = Date.now();
    timerId = setInterval(function () {
      timerEl.textContent = pad(Math.floor((Date.now() - startTime) / 1000));
    }, 250);
  }

  // Pick the largest cell size that lets the whole board fit the screen width.
  function fitBoard() {
    if (!game) return;
    var style = getComputedStyle(document.querySelector("main"));
    var pagePadding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    var avail = document.documentElement.clientWidth - pagePadding - BOARD_PADDING;
    var size = Math.floor(avail / game.cols);
    size = Math.max(MIN_CELL, Math.min(MAX_CELL, size));
    document.documentElement.style.setProperty("--cell", size + "px");
  }

  function newGame() {
    stopTimer();
    var config = DIFFICULTIES[difficultyEl.value];
    game = new Game(config);
    fitBoard();
    buildBoard();
    timerEl.textContent = pad(0);
    messageEl.textContent = "";
    newGameEl.textContent = "🙂";
    updateCounter();
  }

  function buildBoard() {
    boardEl.innerHTML = "";
    boardEl.style.gridTemplateColumns = "repeat(" + game.cols + ", var(--cell))";
    cellEls = [];
    var frag = document.createDocumentFragment();
    for (var r = 0; r < game.rows; r++) {
      for (var c = 0; c < game.cols; c++) {
        var el = document.createElement("div");
        el.className = "cell";
        el.setAttribute("role", "gridcell");
        el.dataset.r = r;
        el.dataset.c = c;
        cellEls.push(el);
        frag.appendChild(el);
      }
    }
    boardEl.appendChild(frag);
  }

  function updateCounter() {
    mineCounterEl.textContent = pad(game.minesRemaining());
  }

  function renderCell(r, c) {
    var cell = game.cells[r][c];
    var el = cellEls[r * game.cols + c];
    var cls = "cell";
    var text = "";
    var lost = game.status === "lost";

    if (cell.state === "revealed") {
      cls += " revealed";
      if (cell.mine) {
        cls += " mine";
        text = "💣";
        if (game.explodedAt && game.explodedAt[0] === r && game.explodedAt[1] === c) {
          cls += " exploded";
        }
      } else if (cell.adjacent > 0) {
        cls += " n" + cell.adjacent;
        text = String(cell.adjacent);
      }
    } else if (cell.state === "flagged") {
      if (lost && !cell.mine) {
        cls += " revealed wrong-flag";
        text = "❌";
      } else {
        text = "🚩";
      }
    } else if (lost && cell.mine) {
      cls += " revealed mine";
      text = "💣";
    }

    el.className = cls;
    el.textContent = text;
  }

  function renderAll() {
    for (var r = 0; r < game.rows; r++) {
      for (var c = 0; c < game.cols; c++) renderCell(r, c);
    }
  }

  function afterMove(changed) {
    if (game.status === "playing" && timerId === null) startTimer();
    if (game.isOver()) {
      stopTimer();
      renderAll();
      if (game.status === "won") {
        var secs = Math.floor((Date.now() - startTime) / 1000);
        timerEl.textContent = pad(secs);
        messageEl.textContent = "🎉 You won in " + secs + " seconds!";
        newGameEl.textContent = "😎";
      } else {
        messageEl.textContent = "💥 Boom! Game over.";
        newGameEl.textContent = "😵";
      }
    } else {
      for (var i = 0; i < changed.length; i++) renderCell(changed[i][0], changed[i][1]);
    }
    updateCounter();
  }

  function cellFromEvent(e) {
    var el = e.target.closest ? e.target.closest(".cell") : null;
    if (!el || !boardEl.contains(el)) return null;
    return { r: +el.dataset.r, c: +el.dataset.c };
  }

  function flag(r, c) {
    if (game.toggleFlag(r, c)) {
      renderCell(r, c);
      updateCounter();
    }
  }

  function primaryAction(r, c) {
    var cell = game.cells[r][c];
    if (flagMode) {
      if (cell.state === "revealed") afterMove(game.chord(r, c));
      else flag(r, c);
    } else if (cell.state === "revealed") {
      afterMove(game.chord(r, c));
    } else if (cell.state === "hidden") {
      afterMove(game.reveal(r, c));
    }
  }

  boardEl.addEventListener("click", function (e) {
    if (longPressFired) {
      longPressFired = false;
      return;
    }
    var pos = cellFromEvent(e);
    if (pos) primaryAction(pos.r, pos.c);
  });

  boardEl.addEventListener("contextmenu", function (e) {
    e.preventDefault();
    if (e.pointerType === "touch") return; // handled by long-press
    var pos = cellFromEvent(e);
    if (pos) flag(pos.r, pos.c);
  });

  boardEl.addEventListener("auxclick", function (e) {
    if (e.button !== 1) return;
    e.preventDefault();
    var pos = cellFromEvent(e);
    if (pos) afterMove(game.chord(pos.r, pos.c));
  });

  boardEl.addEventListener("mousedown", function (e) {
    if (e.button === 1) e.preventDefault(); // avoid autoscroll on middle click
  });

  // Long-press to flag on touch devices.
  boardEl.addEventListener("pointerdown", function (e) {
    longPressFired = false;
    if (e.pointerType !== "touch") return;
    var pos = cellFromEvent(e);
    if (!pos) return;
    clearTimeout(longPressTimer);
    longPressTimer = setTimeout(function () {
      longPressFired = true;
      flag(pos.r, pos.c);
      if (navigator.vibrate) navigator.vibrate(30);
    }, LONG_PRESS_MS);
  });
  ["pointerup", "pointercancel", "pointermove", "pointerleave"].forEach(function (type) {
    boardEl.addEventListener(type, function (e) {
      if (e.pointerType !== "touch") return;
      clearTimeout(longPressTimer);
    });
  });

  flagModeEl.addEventListener("click", function () {
    flagMode = !flagMode;
    flagModeEl.setAttribute("aria-pressed", String(flagMode));
  });
  window.addEventListener("resize", fitBoard);
  window.addEventListener("orientationchange", fitBoard);
  newGameEl.addEventListener("click", newGame);
  difficultyEl.addEventListener("change", newGame);

  newGame();
})();
