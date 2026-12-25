# Pawyarn · 猫猫绕线

[Play in the browser](https://ark2000.github.io/pawyarn/)

![A cat follows a ball of yarn across a blanket](docs/cover.webp)

Roll a ball of yarn from number to number, in order, through every square, and end on the number with ears. A cat runs after the ball, and the finished squares become its blanket. Drag back to unwind, or tap the yarn to wind back to that square. There is no clock and no way to lose. Progress stays in the current browser.

## Levels

One hundred blankets in seven places. Every place brings an idea of its own, and all levels can be picked from the start.

| Place | Levels | Idea |
| --- | --- | --- |
| Daisy Meadow | 10 | Numbers in order |
| Cherry Lane | 15 | Fewer numbers |
| Blue Lagoon | 15 | Fences |
| Mushroom Grove | 15 | Cat flaps that open one way |
| Maple Valley | 15 | Blankets with an outline, such as a heart or a cat |
| Snow Cottage | 15 | Cat holes: in at one, out of the other |
| Moonlit Bay | 15 | A mix, up to 8×8 |

Each level has exactly one solution, and every fence and flap is needed for that. `design.js` makes `levels.json` from fixed seeds. It aims for a given effort, which counts wrong turns and how far one has to look ahead to refute them. This estimate has not been checked against players.

## Code

| File | Content |
| --- | --- |
| `trail.js` | Rules, solver, and what a glance at the board can tell is wrong |
| `coach.js` | Hints: ask about a tempting step, show how it fails, then show the way. After a wrong turn they name the step to go back to |
| `yarn.js` | Paints patches, yarn, ball and cat on one canvas |
| `game.js` | Input, sound, saves and dialogs |
| `design.js`, `shapes.js` | The level designer and its outlines |

## Build and test

Pictures, music and sound come from [Pawkit](https://github.com/Ark2000/pawkit), which must lie next to this folder.

```sh
git clone --filter=blob:none --sparse https://github.com/Ark2000/pawkit ../pawkit
git -C ../pawkit sparse-checkout set kit docs
npm ci && npm run build            # docs/play.js
python ../pawkit/serve.py          # http://127.0.0.1:8123/pawyarn/
npm test                           # rules, unique solutions and all hints
python play.test.py out levels 0/1 # drags through every level in Chrome; also: tools, sizes, speed
```

GitHub Pages serves `docs/`. Bump the `?v=` numbers in `docs/index.html` when the bundle or the style sheet changes. A new design changes levels that players may have saved half finished; such saves start afresh.
