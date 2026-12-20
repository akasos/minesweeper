"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { Game, DIFFICULTIES } = require("../game.js");

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function countMines(g) {
  return g.cells.flat().filter((c) => c.mine).length;
}

test("places the configured number of mines on first click", () => {
  for (const cfg of Object.values(DIFFICULTIES)) {
    const g = new Game(cfg, seeded(1));
    g.reveal(0, 0);
    assert.strictEqual(countMines(g), cfg.mines);
  }
});

test("first click is always safe and opens an area", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const g = new Game(DIFFICULTIES.expert, seeded(seed));
    g.reveal(5, 7);
    assert.notStrictEqual(g.status, "lost");
    assert.strictEqual(g.cells[5][7].adjacent, 0);
    assert.ok(g.revealedCount > 1);
  }
});

test("first click on a dense small board is still safe", () => {
  const g = new Game({ rows: 3, cols: 3, mines: 8 }, seeded(3));
  g.reveal(1, 1);
  assert.notStrictEqual(g.status, "lost");
  assert.strictEqual(g.status, "won");
});

test("adjacent counts are correct", () => {
  const g = new Game(DIFFICULTIES.intermediate, seeded(7));
  g.reveal(8, 8);
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const expected = g.neighbors(r, c).filter(([a, b]) => g.cells[a][b].mine).length;
      assert.strictEqual(g.cells[r][c].adjacent, expected);
    }
  }
});

test("revealing a mine loses the game", () => {
  const g = new Game(DIFFICULTIES.beginner, seeded(2));
  g.reveal(0, 0);
  const mine = g.cells.flatMap((row, r) => row.map((c, i) => [r, i, c])).find((x) => x[2].mine);
  g.reveal(mine[0], mine[1]);
  assert.strictEqual(g.status, "lost");
  assert.deepStrictEqual(g.explodedAt, [mine[0], mine[1]]);
  assert.deepStrictEqual(g.reveal(0, 1), []);
});

test("revealing all safe cells wins and auto-flags mines", () => {
  const g = new Game(DIFFICULTIES.beginner, seeded(5));
  g.reveal(4, 4);
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      if (!g.cells[r][c].mine) g.reveal(r, c);
    }
  }
  assert.strictEqual(g.status, "won");
  assert.strictEqual(g.minesRemaining(), 0);
});

test("flags toggle, block reveal, and update the counter", () => {
  const g = new Game(DIFFICULTIES.beginner, seeded(9));
  assert.ok(g.toggleFlag(0, 0));
  assert.strictEqual(g.minesRemaining(), 9);
  assert.deepStrictEqual(g.reveal(0, 0), []);
  assert.strictEqual(g.status, "ready");
  assert.ok(g.toggleFlag(0, 0));
  assert.strictEqual(g.minesRemaining(), 10);
});

test("chording reveals neighbours when flags match", () => {
  const g = new Game(DIFFICULTIES.beginner, seeded(11));
  g.reveal(4, 4);
  // Find a revealed number with a hidden neighbour and flag its mines correctly.
  outer: for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const cell = g.cells[r][c];
      if (cell.state !== "revealed" || cell.adjacent === 0) continue;
      const ns = g.neighbors(r, c);
      const safeHidden = ns.filter(([a, b]) => !g.cells[a][b].mine && g.cells[a][b].state === "hidden");
      if (!safeHidden.length) continue;
      assert.deepStrictEqual(g.chord(r, c), []); // not enough flags yet
      ns.filter(([a, b]) => g.cells[a][b].mine).forEach(([a, b]) => g.toggleFlag(a, b));
      const changed = g.chord(r, c);
      assert.ok(changed.length > 0);
      assert.ok(ns.every(([a, b]) => g.cells[a][b].mine || g.cells[a][b].state === "revealed"));
      assert.notStrictEqual(g.status, "lost");
      break outer;
    }
  }
});

test("chording with a wrong flag hits a mine", () => {
  const g = new Game({ rows: 1, cols: 3, mines: 1 });
  g.cells[0][2].mine = true;
  g.cells[0][1].adjacent = 1;
  g.minesPlaced = true;
  g.status = "playing";
  g.reveal(0, 1);
  g.toggleFlag(0, 0); // wrong flag
  g.chord(0, 1);
  assert.strictEqual(g.status, "lost");
});

test("rejects impossible mine counts", () => {
  assert.throws(() => new Game({ rows: 2, cols: 2, mines: 4 }));
});
