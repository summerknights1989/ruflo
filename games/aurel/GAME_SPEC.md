# AUREL — Build 46 transition, slot readability, and lift polish

- **Working base:** User-supplied `AUREL_BETA_TEST_1_build43.html` (Build 43).
- **Current output:** `index.html`, Build 46; standalone HTML with inline art and styles.
- **Baseline:** Build 43 control/HUD appearance remains available at `?ui=classic`; leave it reachable until the user asks to retire it.
- **Perspective:** Landscape-first, side-scrolling action platformer aboard a hostile ship.
- **Art direction:** Crisp procedural neo-retro pixel art; layered navy/cobalt instrument panels with cyan signal light, amber trim, stepped corners, and restrained glows.
- **Palette behavior:** Blue deck uses cyan/cobalt; orange and purple decks shift the control/HUD signal accent to match their environments. Weapon colors continue to drive FIRE and the power meter.
- **Core loop:** Clear ship rooms, defeat patrols, collect power cells and coins, and reach the exit.
- **Controls:** D-pad left (left/right, jump/drop); FIRE drag-stick right (aim and shoot); DASH above FIRE (tap ahead or drag to aim). Existing movement/fire/dash bindings are unchanged; Down also triggers the contextual gold-slot spin/reroll.
- **Screen regions:** D-pad owns lower-left; FIRE/DASH own lower-right; HUD stays in the bottom band between thumb zones, using the same safe-area/control-size variables and a visible gutter.
- **Build 44 scope:** Visual-only redesign of touch controls and bottom HUD, plus pixel-crisp SVG sigils. Input/update paths, hitboxes, cooldowns, and tuning remain unchanged.
- **Build 45 scope:** Revamp the next-room blackout as a dimensional light sweep and rebuild the inter-floor elevator as a star-facing glass-tube ride with a staged, readable run report and a final descent off-screen. Combat, room progression, rewards, and carry-over values remain unchanged.
- **Build 46 refinements:** Room light now originates at the ceiling fixtures and descends within the room wall, with the blackout clipped clear of the ceiling and floor. Gold-slot prompts and controls make Roll Again / Down easier to read and use. The elevator report stays pinned while the car leaves.
- **State work:** Build 44 touch-control states remain; Builds 45–46 add visual-only room-light progression, clearer slot prompts, Down-key reroll support, and elevator phases. The lift report snapshots completed-run values so its readout stays accurate throughout the cutscene.
- **Optional device review:** Enter several rooms to assess the ceiling-down light, try the gold slot prompt and Down shortcut, then clear a floor to check that the lift report stays still as the car exits. Feedback is welcome, never required to continue.
- **Verification status:** 126 HTML IDs are unique, CSS braces balance, both inline scripts pass `node --check`, the light-front calculations progress from ceiling to floor, whitespace and `git diff --check` are clean, and the static preview returns HTTP 200. Real-browser rendering and physical-device feel remain unverified here; this is not a build gate.
- **Next step:** Optional playtest of the Build 46 refinements; refine from feedback if available, without waiting for screenshots.
