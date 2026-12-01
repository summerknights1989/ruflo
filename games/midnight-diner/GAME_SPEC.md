# MIDNIGHT DINER — Game Spec

Guide: **HTML EII V16.4** (neo-retro production guide) — the preview URL is for play only,
the artifact ships as a commit-pinned GitHub raw link with the file page as fallback
Build: `0.4.0` (single `BUILD` constant in `src/10_core.js`; shown on the title screen)
Stage: **3/5 — Procedural Assets & Game Feel** (playable slice, art pass in progress)
Working base: `games/midnight-diner/index.html` (generated from `src/` by `tools/build.mjs`)
Status: playable prototype — one shift, endless guests, three stations, scoring, pause, game over.

## Contract
- Title: MIDNIGHT DINER (working title; not a trademark check)
- Genre / hook: first-person counter rush — cook, plate and serve before patience runs out
- Perspective: first-person, software 3D (no WebGL, no libraries)
- Platform: desktop + touch, landscape-first, standalone single HTML file
- Setting: 24h American diner at night, warm interior against cold street light

## Core loop
1. A guest walks in from the door and takes one of three counter spots.
2. Their ticket shows 1–3 items: burger, fries, soda.
3. Walk to a station, hold, release when the needle is inside the green band.
4. Carry up to 4 items; stand in front of the guest and serve the full order.
5. Every 4 served guests raises the level: shorter patience, tighter timing, bigger orders.
6. Three angry guests close the shift.

## Controls
- Walk: `W A S D` / left-half drag (touch)
- Look: mouse or right-half drag, drag right turns right, drag up looks up; arrow keys turn and tilt
- Panning: input moves the aim, the camera eases onto it (about 40 ms of trail), so flicks and
  key taps both glide instead of snapping
- Cook & serve: hold `Space` or `E` / HOLD button (bottom-right, touch layouts)
- Pause: `Esc` or `P`; `M` mutes; `Enter` confirms menus
- Portrait is blocked with a rotate gate (the game is landscape-only); START, RETRY, `Enter` and
  the gate button all request fullscreen inside the gesture, and pause carries a FULLSCREEN toggle
- Rendering: `PIXELS AUTO` (2x supersample when the display can show it), `1x`, or `2x`; the auto
  mode drops back to 1x by itself if frames cannot hold, and the choice is remembered
- Dev knobs: `?dev=1&speed=&patience=&spawn=&zone=&level=&sharp=0|1|2&touch=1&mute=1`

## Art direction
- Warm burger-joint scheme: toasted cream walls with a fine mustard pinstripe, tomato red
  checkered floor, tufted red vinyl booths, walnut counter and chairs, cream subway tile in the
  kitchen, chrome and brass fittings, teal as the only cool accent
- Dining room: six tables with condiment caddies and napkins, four tufted booths, framed pictures,
  a jukebox, plants, a coat rack, a standing menu board, pendant lamps over every table
- Kitchen: reach-in fridge, steel prep counter with board, bowl and stacked pans, hanging pan
  rail, tool rail, ticket rail, a pass ledge with plates, a bin, stacked crates
- Counter top dressing: pie case, napkin dispenser, ketchup and mustard, service bell, register

## Service
- A served guest walks to a free chair or booth bench, sits down, eats for 3-6 s, then leaves
- Patience drains at half speed; the room seats 20, so a busy shift fills the dining room
- Neo-retro pixel 3D: 320×180 software framebuffer, nearest-neighbour upscale, hard edges
- Palette `PAL` in `src/10_core.js`: cream / diner red / teal tile / chrome / warm amber
- Procedural only: textures, characters, icons and type are drawn in code, no image files
- Lighting: baked per-face key + point lights, warm interior, cool night windows, fog to 24 m
- Depth cue: additive glow sprites for lamps, neon, steam and heat; vignette on the frame
- Type: 5×7 bitmap font (`FONT`), all UI is drawn into the framebuffer, no webfonts

## Screen regions (fixed owners)
- Top strip: score (left), streak (centre), hearts + level (right)
- Right column under the strip: COUNTER ticket stack (three spots, patience bars)
- Bottom-left: tray (4 slots)
- Bottom-centre: cooking meter (while holding) or context hint
- Bottom-right: HOLD button (touch layouts only); free centre belongs to the world
- Menus own the centre; the 3D scene stays visible behind them

## Tuning tables
- Stations: `STATIONS` (id, item, x/z) and `SLOTS` (three counter spots)
- Action difficulty: duration `1.6 - 0.075*(level-1)`, band `0.135 - 0.009*(level-1)`
- Patience: `(17 + 4*items) * max(0.5, 1 - 0.055*(level-1))`
- Spawn interval: `max(2.4, 6.2 - 0.35*level)`, at most 3 guests
- Pay: `items*14 + perfects*10 + patienceFrac*20`, × streak (max ×2.5), rounded to $5

## Feature truth
- Playable: movement, look, three stations, timing quality, tray, orders, serving, patience, scoring, streak, levels, pause, game over, best score (localStorage)
- Playable: procedural audio — room tone, lounge loop, sizzle, dings, cash, angry buzz
- Prototyped: steam/spark/coin particles, floating text, camera lean while cooking
- Planned: shift timer and closing-time ending, combo bonuses shown in-world, guest variety barks, classic-vs-new art toggle

## Layout
- Framebuffer: 320x180 logical, width adapts 232-448 to the window, letterboxed, nearest upscale
- Render scale: 1x (320x180) or 2x (640x360) supersampled; the HUD is drawn through helpers that
  scale with it, so layout stays in logical pixels
- Landscape first; portrait still plays and the title says to rotate
- Touch: left half = walk stick, right half = look drag, HOLD button bottom-right

## Verification
- `node tools/smoke.mjs` — 48 behaviour checks: world, render content, five screens, aisle
  bounds, station focus/action/perfect/ruin/burn, tray limit, partial-order refusal,
  serving, scoring, streak, patience, game over, spawning, level-up, a full order loop,
  and a 16 ms render budget
- `node tools/shots.mjs` — writes the PNG gallery in `.shots/` from the game's renderer
- Measured here (Node VM, 2064 quads): 5.2 ms/frame at 1x, 14.4 ms/frame at 2x
- Still unverified: real-browser frame pacing, touch feel on a phone, the audio mix
- Deliverable size: 127 KB, one file, zero network requests
