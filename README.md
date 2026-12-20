# Minesweeper

Classic single-player Minesweeper that runs entirely in the browser. It is plain HTML, CSS and JavaScript with no build step, so it can be hosted as-is on GitHub Pages.

## Features

- Beginner (9×9, 10 mines), Intermediate (16×16, 40 mines) and Expert (30×16, 99 mines)
- The first click is always safe, and it opens up an area
- Flood-fill reveal, flags, mine counter and timer
- Chording: click a number (or middle-click) whose flags match its value to reveal its other neighbours
- Touch-friendly: long-press or use **Flag mode** to place flags

## Controls

| Action | Mouse | Touch |
| --- | --- | --- |
| Reveal | Left click | Tap |
| Flag | Right click | Long-press, or Flag mode + tap |
| Chord | Click a number / middle click | Tap a number |

## Run locally

Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Tests

The game logic lives in `game.js` (no DOM access) and is tested with Node's built-in test runner (Node 18+):

```sh
node --test test/
```

## Deploy to GitHub Pages

1. Push this repository to GitHub (the `main` branch).
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose branch `main` and folder `/ (root)`, then save.
4. After a minute or so the game is live at `https://<your-username>.github.io/minesweeper/`.

## Project layout

- `index.html`: page markup
- `style.css`: styling
- `game.js`: game rules (works in the browser and in Node)
- `app.js`: DOM rendering and input handling
- `test/game.test.js`: unit tests
