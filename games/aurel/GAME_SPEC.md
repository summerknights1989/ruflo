# AUREL — focused UI pass

- **Working base:** User-supplied `AUREL_BETA_TEST_1_build43.html` (Build 43).
- **Current output:** `index.html`, Build 44; standalone HTML with inline art and styles.
- **Baseline:** Build 43 control/HUD appearance remains available at `?ui=classic`; leave it reachable until the user asks to retire it.
- **Perspective:** Landscape-first, side-scrolling action platformer aboard a hostile ship.
- **Art direction:** Crisp procedural neo-retro pixel art; layered navy/cobalt instrument panels with cyan signal light, amber trim, stepped corners, and restrained glows.
- **Palette behavior:** Blue deck uses cyan/cobalt; orange and purple decks shift the control/HUD signal accent to match their environments. Weapon colors continue to drive FIRE and the power meter.
- **Core loop:** Clear ship rooms, defeat patrols, collect power cells and coins, and reach the exit.
- **Controls:** D-pad left (left/right, jump/drop); FIRE drag-stick right (aim and shoot); DASH above FIRE (tap ahead or drag to aim). Existing keyboard and gamepad bindings are unchanged.
- **Screen regions:** D-pad owns lower-left; FIRE/DASH own lower-right; HUD stays in the bottom band between thumb zones, using the same safe-area/control-size variables and a visible gutter.
- **Build 44 scope:** Visual-only redesign of touch controls and bottom HUD, plus pixel-crisp SVG sigils. Input/update paths, hitboxes, cooldowns, and tuning remain unchanged.
- **State work:** Ready/pressed/cooldown states for DASH; idle/held/aiming/overheat states for FIRE; directional pressed states for D-pad; HP/coin/power/HUD entrance feedback.
- **Optional device review:** Landscape gameplay with DASH ready, then during cooldown to inspect the timer/arc. A short report or screenshot is welcome, never required to continue.
- **Verification status:** HTML structure, CSS balance, and JavaScript syntax are checked locally; real-browser rendering and phone/thumb feel remain unverified here. This uncertainty is not a build gate.
- **Next step:** Continue with the user's next priority. Optional browser/device feedback can guide refinements when available; no screenshot is required.
