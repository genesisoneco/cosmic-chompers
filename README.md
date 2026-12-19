# Cosmic Chompers

A web game about space. The home page is an animated map of the Solar System, plus a "Beyond" view of nearby stars and exoplanets. Click any world to read real facts about it, then play as it in a maze game: chomp the stardust, dodge comets, black holes, asteroids and UFOs, and use that world's special ability.

## Play online

**https://is.gd/cosmicchompers** (short link to https://genesisoneco.github.io/cosmic-chompers/)

Every push to `main` rebuilds and redeploys the site through GitHub Actions.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # maze generator + body data tests
npm run build    # type-check + production build into dist/
```

## Controls

- **Move:** arrow keys or WASD. On touch screens, swipe.
- **Ability:** Space, or tap the ability button.
- **Pause:** P or Esc.

## Project layout

| Path | What it does |
|---|---|
| `src/main.ts` | Hash router: `#/` is the hub, `#/play/<id>` is the game. Add new pages here. |
| `src/data/bodies.ts` | All 22 playable worlds: looks, orbits, facts, abilities, maze theme. |
| `src/render/drawBody.ts` | Draws a world as a character (shared by the map and the game). |
| `src/hub/` | Solar map scene, pan/zoom/click, roster, facts panel. |
| `src/game/maze.ts` | Seeded maze generator: symmetric, no dead ends. |
| `src/game/game.ts` | Game loop, rules, abilities, HUD. |
| `src/game/enemies.ts` | Enemy AI (Comet, Black Hole, Asteroid, UFO). |
| `src/game/board.ts` | Maze themes and neon wall rendering. |
| `src/game/audio.ts` | Synthesized sound effects (no audio files). |

To add a new world, add an entry to `BODIES` in `src/data/bodies.ts`. It shows up on the map, in the roster, and becomes playable automatically.
