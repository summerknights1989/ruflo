# MIDNIGHT DINER

A lightweight first-person 3D diner game: cook burgers, fry fries and pour sodas
behind the counter, then serve the guests before their patience runs out.

`index.html` / `midnight-diner.html` are the whole game — one self-contained file
(identical bytes, the second one just has a friendlier name to copy to a phone),
no libraries, no fonts, no image assets, no network. Open it directly or serve the folder:

```bash
cd games/midnight-diner
node tools/serve.mjs 8099     # no-cache, serves the game on every path
# then open http://localhost:8099/
```

## Controls
| Action | Desktop | Touch |
| --- | --- | --- |
| Walk | `W A S D` | drag the left half |
| Look | mouse drag / arrow keys | drag the right half |
| Cook / serve | hold `Space` or `E` | HOLD button |
| Pause | `Esc` / `P` | pause button in the menu flow |
| Fullscreen | START / pause menu | START / rotate gate |
| Mute | `M` | SOUND ON/OFF button |

Served guests walk to a table, sit down and eat before leaving. Patience drains at half speed so
the room stays busy without punishing you.

A shift runs ten minutes, 7:00 AM to 11:00 PM: the sky outside slides from morning through noon
and dusk to night, and the room's light cools with it. Closing time ends the shift on its own.
Guests walk in from the door with a two-step cycle (legs, swinging arms, a hop between steps).

The game is landscape-only: in portrait it shows a rotate gate instead of a squeezed view. START
asks for fullscreen (the browser only allows that from a tap), and the pause menu can toggle it.
`PIXELS AUTO` supersamples to 2x when the display is large enough and drops back to 1x on its own
if frames cannot hold; pick `1x`/`2x` in the pause menu to override.

Hold a station and release when the needle is inside the green band. Perfect
timing pays more and keeps the streak alive. Three angry guests close the shift.

## Getting the file
`index.html` is the deliverable, committed on the working branch. Grab the bytes from
GitHub (public repo) rather than a preview URL — the sandbox preview needs an injected
`e2b-traffic-access-token` header and answers `403` when opened directly:

- Download: `https://github.com/summerknights1989/ruflo/raw/<commit>/games/midnight-diner/index.html?download=1`
- Fallback: the same path under `/blob/<commit>/...` and its **Download raw file** button
- Play it in the browser instead: use the workspace Preview control, which carries the token

## Development

The deliverable is generated from `src/`, which is split by concern:

```
src/00_head.html    page shell + canvas
src/10_core.js      build id, math, palette, bitmap font, pixel helpers
src/20_textures.js  procedural textures, icons, characters, sprite buffers
src/30_render.js    software 3D rasteriser, lighting bake, sprites, HUD primitives
src/40_scene.js     the diner: room, counter, stations, dining room, lights
src/50_game.js      rules: stations, orders, guests, serving, scoring, effects
src/60_ui.js        HUD, menus, input surface, procedural Web Audio
src/70_boot.js      canvas sizing, event wiring, frame loop, test API
```

```bash
node tools/build.mjs     # src/* -> index.html (the deliverable)
node tools/smoke.mjs     # 46 behaviour checks, runs the real game in a Node VM
node tools/render.mjs    # writes PNG frames of the game's renderer to .shots/
```

The renderer writes into a `Uint32Array` framebuffer, so the same code renders
headlessly in Node — every screenshot check runs without a browser.

Dev knobs: `?dev=1` (fps/quad counter), `&speed=`, `&patience=`, `&spawn=`,
`&zone=`, `&level=`, `&touch=1`, `&mute=1`.

See `GAME_SPEC.md` for the design contract, screen-region ownership and tuning tables.
