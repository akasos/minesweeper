/* Minesweeper game logic (no DOM). Works in the browser and in Node. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MinesweeperGame = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DIFFICULTIES = {
    beginner: { rows: 9, cols: 9, mines: 10 },
    intermediate: { rows: 16, cols: 16, mines: 40 },
    expert: { rows: 16, cols: 30, mines: 99 },
  };

  var HIDDEN = "hidden";
  var REVEALED = "revealed";
  var FLAGGED = "flagged";

  /**
   * @param {{rows:number, cols:number, mines:number}} config
   * @param {function():number} [rng] random number generator returning [0, 1)
   */
  function Game(config, rng) {
    if (config.mines > config.rows * config.cols - 1) {
      throw new Error("Too many mines for the board size");
    }
    this.rows = config.rows;
    this.cols = config.cols;
    this.mines = config.mines;
    this.rng = rng || Math.random;
    this.reset();
  }

  Game.prototype.reset = function () {
    this.status = "ready"; // ready | playing | won | lost
    this.minesPlaced = false;
    this.flagCount = 0;
    this.revealedCount = 0;
    this.explodedAt = null;
    this.cells = [];
    for (var r = 0; r < this.rows; r++) {
      var row = [];
      for (var c = 0; c < this.cols; c++) {
        row.push({ mine: false, adjacent: 0, state: HIDDEN });
      }
      this.cells.push(row);
    }
  };

  Game.prototype.inBounds = function (r, c) {
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols;
  };

  Game.prototype.neighbors = function (r, c) {
    var result = [];
    for (var dr = -1; dr <= 1; dr++) {
      for (var dc = -1; dc <= 1; dc++) {
        if ((dr || dc) && this.inBounds(r + dr, c + dc)) {
          result.push([r + dr, c + dc]);
        }
      }
    }
    return result;
  };

  /** Places mines at random, never on the first clicked cell or its neighbours when possible. */
  Game.prototype.placeMines = function (safeR, safeC) {
    var excluded = {};
    excluded[safeR + "," + safeC] = true;
    var total = this.rows * this.cols;
    var neighborCells = this.neighbors(safeR, safeC);
    // Keep the whole 3x3 area clear if the board has enough room.
    if (total - (neighborCells.length + 1) >= this.mines) {
      for (var i = 0; i < neighborCells.length; i++) {
        excluded[neighborCells[i][0] + "," + neighborCells[i][1]] = true;
      }
    }
    var candidates = [];
    for (var r = 0; r < this.rows; r++) {
      for (var c = 0; c < this.cols; c++) {
        if (!excluded[r + "," + c]) candidates.push([r, c]);
      }
    }
    // Fisher-Yates shuffle, take the first `mines` entries.
    for (var j = candidates.length - 1; j > 0; j--) {
      var k = Math.floor(this.rng() * (j + 1));
      var tmp = candidates[j];
      candidates[j] = candidates[k];
      candidates[k] = tmp;
    }
    for (var m = 0; m < this.mines; m++) {
      this.cells[candidates[m][0]][candidates[m][1]].mine = true;
    }
    for (var rr = 0; rr < this.rows; rr++) {
      for (var cc = 0; cc < this.cols; cc++) {
        var count = 0;
        var ns = this.neighbors(rr, cc);
        for (var n = 0; n < ns.length; n++) {
          if (this.cells[ns[n][0]][ns[n][1]].mine) count++;
        }
        this.cells[rr][cc].adjacent = count;
      }
    }
    this.minesPlaced = true;
  };

  Game.prototype.isOver = function () {
    return this.status === "won" || this.status === "lost";
  };

  /** Reveals a cell. Returns the list of [r, c] cells whose state changed. */
  Game.prototype.reveal = function (r, c) {
    if (this.isOver() || !this.inBounds(r, c)) return [];
    var cell = this.cells[r][c];
    if (cell.state !== HIDDEN) return [];

    if (!this.minesPlaced) {
      this.placeMines(r, c);
      this.status = "playing";
    }

    var changed = [];
    if (cell.mine) {
      cell.state = REVEALED;
      this.explodedAt = [r, c];
      this.status = "lost";
      changed.push([r, c]);
      return changed;
    }

    var stack = [[r, c]];
    while (stack.length) {
      var pos = stack.pop();
      var cur = this.cells[pos[0]][pos[1]];
      if (cur.state !== HIDDEN) continue;
      cur.state = REVEALED;
      this.revealedCount++;
      changed.push(pos);
      if (cur.adjacent === 0) {
        var ns = this.neighbors(pos[0], pos[1]);
        for (var i = 0; i < ns.length; i++) {
          var nb = this.cells[ns[i][0]][ns[i][1]];
          if (nb.state === HIDDEN) stack.push(ns[i]);
        }
      }
    }
    this.checkWin();
    return changed;
  };

  /** Toggles a flag on a hidden cell. Returns true if something changed. */
  Game.prototype.toggleFlag = function (r, c) {
    if (this.isOver() || !this.inBounds(r, c)) return false;
    var cell = this.cells[r][c];
    if (cell.state === HIDDEN) {
      cell.state = FLAGGED;
      this.flagCount++;
      return true;
    }
    if (cell.state === FLAGGED) {
      cell.state = HIDDEN;
      this.flagCount--;
      return true;
    }
    return false;
  };

  /**
   * Chording: on a revealed number whose adjacent flag count matches the number,
   * reveal all remaining hidden neighbours. Returns the list of changed cells.
   */
  Game.prototype.chord = function (r, c) {
    if (this.isOver() || !this.inBounds(r, c)) return [];
    var cell = this.cells[r][c];
    if (cell.state !== REVEALED || cell.adjacent === 0) return [];
    var ns = this.neighbors(r, c);
    var flags = 0;
    for (var i = 0; i < ns.length; i++) {
      if (this.cells[ns[i][0]][ns[i][1]].state === FLAGGED) flags++;
    }
    if (flags !== cell.adjacent) return [];
    var changed = [];
    for (var j = 0; j < ns.length; j++) {
      changed = changed.concat(this.reveal(ns[j][0], ns[j][1]));
    }
    return changed;
  };

  Game.prototype.checkWin = function () {
    if (this.status === "playing" && this.revealedCount === this.rows * this.cols - this.mines) {
      this.status = "won";
      // Auto-flag remaining mines.
      for (var r = 0; r < this.rows; r++) {
        for (var c = 0; c < this.cols; c++) {
          var cell = this.cells[r][c];
          if (cell.mine && cell.state !== FLAGGED) {
            cell.state = FLAGGED;
            this.flagCount++;
          }
        }
      }
    }
  };

  Game.prototype.minesRemaining = function () {
    return this.mines - this.flagCount;
  };

  return { Game: Game, DIFFICULTIES: DIFFICULTIES };
});
