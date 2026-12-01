# AUREL — Build 50 enemy-overhaul integration

- **Working base:** User-supplied `AUREL_BETA_TEST_1_build43.html` (Build 43).
- **Current output:** `index.html`, Build 50; standalone HTML with inline art, styles, and Web Audio synthesis.
- **Baseline:** Build 43 control/HUD appearance remains available at `?ui=classic`; preserve it.
- **Perspective:** Landscape-first, side-scrolling action platformer aboard a hostile ship.
- **Art direction:** Crisp procedural neo-retro pixel art; layered navy/cobalt instrument panels with cyan signal light, amber trim, stepped corners, and restrained glows.
- **Palette behavior:** Blue deck uses cyan/cobalt; orange and purple decks shift the control/HUD signal accent to match their environments. Weapon colors continue to drive FIRE and the power meter.
- **Core loop:** Clear ship rooms, defeat patrols, collect power cells and coins, and reach the exit.
- **Controls:** D-pad left (left/right, jump/drop); FIRE drag-stick right (aim and shoot); DASH above FIRE (tap ahead or drag to aim). Existing movement/fire/dash bindings are unchanged; Down also triggers the contextual gold-slot spin/reroll.
- **Screen regions:** D-pad owns lower-left; FIRE/DASH own lower-right; HUD stays in the bottom band between thumb zones, using the same safe-area/control-size variables and a visible gutter.
- **Build 44 scope:** Visual-only redesign of touch controls and bottom HUD, plus pixel-crisp SVG sigils. Input/update paths, hitboxes, cooldowns, and tuning remain unchanged.
- **Build 45 scope:** Reworked the next-room lighting transition and rebuilt the inter-floor elevator as a star-facing glass-tube ride with a staged, readable run report and a final descent off-screen. Combat, room progression, rewards, and carry-over values remain unchanged.
- **Build 46 refinements:** Added ceiling-origin light and preserved the wall-only blackout clip; clarified gold-slot prompts and Down reroll; pinned the lift report while the car leaves. The ceiling-origin light is superseded by Build 47; slot and lift work remain intact.
- **Build 47 refinements:** Restore a quiet light pool spilling through the open door into the next dark room. The room brightens together with a gentle, low-amplitude flicker instead of a vertical light front; the blackout remains clipped between the wall top and floor. Shooting direction drives Aurel’s facing and head/eye look, including vertical and diagonal aim, in both sprite models. FIRE and DASH presses gain restrained, coordinated tactile feedback.
- **Build 48 refinements:** Gave the charged beam a centered dark core with bright side rails; reshaped Spark as a six-pellet shotgun blast; added Rainbow’s curving chain, forked Arc branches, black sprite rings around Void, gooier Acid globs/trails, and Plasma ray sprites. Weapon audio layers bass, midrange, and bright transients; Rainbow notes follow a short pentatonic set.
- **Build 49 scope:** Tune weapon damage/range against Red Laser, align enemy durability to Red hit-count targets, and make the existing dev test room convenient for controlled comparisons. Build 47 gameplay/input behavior and `?ui=classic` remain intact.
- **Build 50 scope:** Integrate the clean-sheet enemy roster designs and their readable pattern tells into the existing game. Preserve the 14 production actor slots, normal spawn pools, hitbox dimensions, HP, attacker caps, player hit cost, and per-hit damage rules. Pattern geometry/sequencing follows the design proposal and still needs live gameplay sign-off; do not retune population or damage values as part of that review.
- **Roster mapping:** Robot → Rivet Hound; Black Slime → Morrow Slug; Flying Sentry → Kestrel Eye; Ceiling Slime → Choir Drip; Infected Robot → Grief Husk; Infected Sentry → Suture Kite; Big Slime → Broodwell; Warden → Lockjaw Bulwark; Hunter Slime → Fever Pouncer; Warden Prime → Cinder Regent; Alpha Hunter → Spine Sovereign; Foreman → Spindle Marshal; Tar Mother → Mother of Silt; Amalgam → Chiasm Engine. All retain their original species keys as behavior handles.
- **Provisional candidate:** Null Cantor is a dev-only test actor and broken-ring pattern, not an approved production identity or normal encounter. It is excluded from generated floors and `BOSS_BY_DECK`.
- **Build 50 patterns:** Rivet Hound uses a locked three-round burst; Kestrel Eye a locked three-bolt fan; Grief Husk a tar snap; Suture Kite paired crossing tar arcs; Broodwell a three-glob fan; Cinder Regent a surface-following shockwave; Spine Sovereign a two-stage leap; Mother of Silt a tar-rain safe column; Chiasm Engine a five-lance cross-lane tell; Null Cantor’s broken ring remains test-only. Existing damage values, attack caps, and spawn composition remain unchanged; pattern feel remains pending in-game review.
- **Red benchmark:** `D(P) = round(9 + min(15, P) × 0.7)`: 10 damage at PWR 1 and 20 at live PWR 15 (damage/range cap at 15 even though stored PWR can reach 20). Tier 1 HP stays 120, giving the requested 12 / 6 Red hits.

## Enemy readability criteria and deferred scope

- **Build 50 status:** Clean-sheet bodies and attack tells are integrated for all 14 production slots. Pattern changes are code-path tested, but real-browser rendering, device feel, dodge fairness, and balance sign-off remain pending.
- Treat combat as a **bullet-hell side-scroller**: use the large rooms as arenas for readable, space-filling projectile patterns with intentional dodge lanes. Make the attack pose/VFX communicate each pattern’s shape and direction; keep it fast without making it opaque or unavoidable.
- Enemy redesign target: distinct calm, alert, attack-windup, strike, and recovery reads. Slimes remain continuously deformable in flight, with curved undersides; robots signal intent through weight, servo posture, and weapon alignment; infected, specials, and bosses push the alien/Lovecraftian identity.
- **Damage-stakes fairness:** Current hits cost 1 HP and 1 PWR (PWR floors at 1) and grant 1.15 seconds of invulnerability. Keep that core rule for the first bullet-hell redesign, with a visible dodge route for each pattern and no extra hit/power penalty during invulnerability. If playtests show a punishing snowball, first tune pattern speed, overlap, telegraphs, or PWR recovery; do not remove the core penalty without review.
- **Deferred:** Mob count and spawn density per room are undecided and reserved for a later discussion; do not change them as part of this concept pass. The current roster has 14 named mobs and two Tier 4 Specials. Explore a third Special to reach 15; its design/name are not approved yet.

## Enemy durability ladder

| Tier | Category | Testable mobs | HP | Red hits at PWR 1 / 15 |
|---|---|---|---:|---:|
| 1 | Basic | Rivet Hound, Morrow Slug, Kestrel Eye | 120 | 12 / 6 |
| 2 | Moderate | Choir Drip, Grief Husk, Suture Kite | 180 | 18 / 9 |
| 3 | Hard | Broodwell, Lockjaw Bulwark, Fever Pouncer | 240 | 24 / 12 |
| 4 | Specials | Spine Sovereign (300), Cinder Regent (360) | 300 / 360 | 30 / 15; 36 / 18 |
| 5 | Bosses | Spindle Marshal (900), Mother of Silt (1,000), Chiasm Engine (1,200) | 900 / 1,000 / 1,200 | PWR 1: 90 / 100 / 120; PWR 15: 45 / 50 / 60 |

- Tier 4 is represented by elite versions of the existing Warden and Hunter behaviors; the normal Warden and Hunter remain in Tier 3. The Purple deck can promote one enemy to a Tier 4 Special. The first three tiers now have exactly three named mobs each.
- Species use their established aggression bands: Basic `.20–.45`, Moderate `.40–.65`, Hard `.60–.80`, and Specials `.85–1.00`; bosses use their fixed `.85 / .95 / 1.00` levels. Basic and Moderate attacker caps remain two; Hard, Specials, and Bosses may field three. Coin drops are capped at three.
- Warden and Warden Prime keep their 70% front-plate reduction; Arc’s center hit, Acid puddles, and Void collapse bypass it. DEV-spawned targets face the player at spawn so frontal tests are consistent.

## Weapon tuning reference

`D` below is Red damage at the same PWR. Range is the existing 100–205 px at PWR 1–15 before view/surface caps; the multiplier scales the listed weapon’s reach.

| Weapon | Damage/package | Reach / behavior |
|---|---|---|
| Red Laser | `1D` per precise bolt; 0.22 s interval, +1 heat | `1.0×`; neutral benchmark |
| Heat Gun | Full charge `5D`; successive line targets take `1.0 / 0.7 / 0.5×` | `1.0×`; charge and release, pierces and knocks back |
| Spark | Six pellets, each `0.35D`; at most four count on one target (`1.4D` max on one, `2.1D` across a perfect six-pellet group) | `0.6×`; +2 heat per 0.44 s salvo |
| Electric Arc | `0.455D` each 0.1 s tick on the primary; chains at `0.45 / 0.25×` | `0.8×`; 40° lock cone, up to three targets |
| Acid Napalm | Three pellets at `0.45D` each; each puddle adds `0.625D` over a full 2.5 s stay at the unmodified Red-D rate | `0.65×`; +1.5 heat per 0.33 s salvo; up to three floor impacts per salvo can leave overlapping puddles |
| Homing Plasma | `0.8D` per homing orb; at max power, two half-strength split orbs can raise a perfect three-hit package to `1.6D` across targets | `0.9×`; slower fire and a fixed 6×6 collision box independent of the slimmer, higher-contrast art |
| Rainbow Stars | `0.8D` per star; 0.18 s interval and 520 px/s; one or two surface ricochets | `1.0×`; faster cadence and travel than Red, with reduced per-hit damage |
| Void Gun | `4D` per target within the 40 px collapse radius, after pulling nearby non-bosses | `0.6×`; 80 px pull zone, 0.8 s pull, +5 heat per 1.3 s shot |

- Arc chain weights, Spark’s four-pellet per-target cap, Plasma’s top-tier split (the split orbs cannot re-hit their parent target), and Acid’s lingering/stacking puddles are included in these package comparisons. Acid’s `0.625D` full-stay amount is per puddle; three distinct overlapping puddles can contribute up to `1.875D` over 2.5 s to a stationary target. A pellet that hits an enemy is consumed; only floor impacts create puddles. Actual damage still depends on how long a target stays in the field.
- The shared heat cap/cooling rules are unchanged. These are initial playable tuning values; browser/device feel and hit-rate feedback can drive the next adjustment.

## Testing

- Start with `?boot=0&dev=1&power=1`; for the classic UI use `?ui=classic&boot=0&dev=1&power=1`.
- Start a run and use the visible DEV HUD: **LOAD TEST ROOM**, choose **PWR 1** or **PWR 15**, select a gun, then spawn a target from its **T1–T5** group. Targets spawn close enough to check short-range guns; a numeric remaining/maximum HP readout is shown above each test target.
- **PROVISIONAL · DEV ONLY** contains Null Cantor for pattern testing; it is not part of normal generation. **NO OVERHEAT** and **UNLI LIFE** are optional. **CLEAR MOBS** also clears Acid puddles and projectiles between comparisons.

- **Verification status:**
  - Static checks pass: all inline JavaScript parses; Build 50 script passes `node --check`; 128 HTML IDs are unique, CSS braces balance (681 blocks), all 69 literal SFX calls resolve, and `git diff --check` passes.
  - JSDOM code-path checks pass with Canvas/animation frames stubbed: classic UI startup, DEV/test-room flow, all 15 DEV actors and art dispatches, existing player-weapon regressions, unchanged 14 production-slot dimensions/HP, Null Cantor exclusion across 40 generated floors, and the new stateful enemy telegraphs. Pattern checks cover Rivet/Kestrel shot angles and speeds, locked Tar Mother rain lanes after player movement, surface-following shockwaves, two-stage leap sequencing, and the preserved Amalgam five-lance count/spread/speed.
  - Local preview on port 4181 returns HTTP 200 for `/`, `/index.html`, and `/?ui=classic&boot=0&dev=1&power=1`.
  - These are static and simulated checks, not real-browser rendering. The live preview is available; in-game visual/device feel, dodge fairness, and user balance sign-off remain pending.
