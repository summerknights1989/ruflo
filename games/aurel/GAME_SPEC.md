# AUREL — Build 45 transition and lift cinematic pass

- **Working base:** User-supplied `AUREL_BETA_TEST_1_build43.html` (Build 43).
- **Current output:** `index.html`, Build 45; standalone HTML with inline art and styles.
- **Baseline:** Build 43 control/HUD appearance remains available at `?ui=classic`; leave it reachable until the user asks to retire it.
- **Perspective:** Landscape-first, side-scrolling action platformer aboard a hostile ship.
- **Art direction:** Crisp procedural neo-retro pixel art; layered navy/cobalt instrument panels with cyan signal light, amber trim, stepped corners, and restrained glows.
- **Palette behavior:** Blue deck uses cyan/cobalt; orange and purple decks shift the control/HUD signal accent to match their environments. Weapon colors continue to drive FIRE and the power meter.
- **Core loop:** Clear ship rooms, defeat patrols, collect power cells and coins, and reach the exit.
- **Controls:** D-pad left (left/right, jump/drop); FIRE drag-stick right (aim and shoot); DASH above FIRE (tap ahead or drag to aim). Existing keyboard and gamepad bindings are unchanged.
- **Screen regions:** D-pad owns lower-left; FIRE/DASH own lower-right; HUD stays in the bottom band between thumb zones, using the same safe-area/control-size variables and a visible gutter.
- **Build 44 scope:** Visual-only redesign of touch controls and bottom HUD, plus pixel-crisp SVG sigils. Input/update paths, hitboxes, cooldowns, and tuning remain unchanged.
- **Build 45 scope:** Revamp the next-room blackout as a dimensional, tapered light sweep with a threshold spill and smoother fixture fade; rebuild the inter-floor elevator as a star-facing glass-tube ride with a staged, readable run report and a final descent off-screen. Combat, room progression, rewards, and carry-over values remain unchanged.
- **State work:** Build 44 touch-control states remain; Build 45 adds visual-only room-light progression and elevator phases. The lift report snapshots completed-run values so its readout stays accurate throughout the cutscene.
- **Optional device review:** Enter several rooms to assess the light sweep, then clear a floor to review the lift, report legibility, and exit timing on the target display. Feedback is welcome, never required to continue.
- **Verification status:** 126 HTML IDs are unique, CSS braces balance, both inline scripts pass `node --check`, no trailing whitespace, and the static preview returns HTTP 200. Real-browser rendering and physical-device feel remain unverified here; this is not a build gate.
- **Next step:** Optional playtest of the Build 45 transitions; refine from feedback if available, without waiting for screenshots.
