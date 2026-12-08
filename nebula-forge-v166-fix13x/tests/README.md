# Regression checks

Run from the repository root:

- `node tests/regressions.cjs`: currencies, exchange limits, daily reset, duplicate rewards, event test availability, guild save repair.
- `node tests/flows.cjs`: empty equipment slot, partial online save, five classes, growth cost batches.
- `node tests/actions.cjs`: generates 210 class/progression/page states and validates 2010 inline handler references.
- `node tests/check.cjs`: screen/popup rendering and class costume save migration.

These checks use a Node VM with a minimal fake DOM. They test game logic and generated markup, not browser layout or real input events. The final startup script is excluded so game timers are not started by tests.

Browser validation separately covered 35 class/outfit combinations, the wardrobe, relic cropping, growth upgrades and reload persistence, 320/390/512px layouts, Haven shop tabs, and duplicate-tab blocking/recovery in Chromium. No production account data was modified during local checks. Web Locks session protection applies on browsers supporting the Web Locks API; unsupported browsers keep the prior startup behavior.

Player experience update adds `node tests/player-experience.cjs`: 26 assertions covering tutorial migration and action gates, all five growth previews against actual upgrades, successful-only activity tracking, duplicate claims and choice caps, daily/weekly/season ledgers, import comparison/cancellation/confirmation, reset clocks, and portrait metadata.

Browser QA for this update: completed all six tutorial steps, reloaded while in step six and resumed, claimed a new daily mission, checked the seasonal mission tab, tested Haven shop → arena → original shop tab, inspected save timestamps and imported a generated QA save into the comparison screen then cancelled, and visually inspected all 35 costume previews. Mobile layouts inspected at 320/390/512px in Chromium. File export invoked and timestamp persisted, but the browser download event could not be collected; actual downloaded-file completion remains unverified.

The current art update replaces 34 display portraits and their 136 combat frames with mature proportions. The archer event costume remains unchanged. `art-generation.json` records the first generation pass; `art-repairs.json` records 24 individually regenerated outfits after weapon review. `package-art.py` extracts frames through transparent gutters, uniformly scales each outfit, aligns feet and writes separate display/combat WebP files atomically. No anatomy or weapon artwork is drawn by the packing script.

`node tests/boss-and-art.cjs` adds 18 checks: real-time 30-second boss attempts, manual/hidden-tab/reload behavior, late damage rejection, single rewards, guarded retries, all 120 boss stages, dungeon isolation, pet paths and archer rank mapping. These tests complement the existing suites.

Current browser QA: reviewed all 35 outfit previews and 12 complete pet images; inspected the new royal celestial archer in the actual class screen and pet hero/cards. Checked the challenge prompt at 320/390/512px and the boss clock at 512px. A manual boss attempt expired at 30 seconds while another feature screen was open, returned the battle to stage 9, and displayed the timeout notice. Original and generated four-pose sheets were visually compared for costume identity, weapon count/model/length, cropping and neighboring-cell fragments. The 24 repaired outfits comprise all seven mage and paladin outfits, shadow legendary/event, all six non-event archer outfits, and warrior basic/rare. All runtime WebP files decode successfully.

Archer legendary now uses the navy/silver lunar design; celestial uses a newly generated more ornate version of the existing ivory/gold/crimson royal design. Asset and inventory indices retain the original tier rules. `evidence/celestial-review.png` captures the applied celestial preview.

Warrior presentation update: `web/client/combat-motion.js` / `.css` keep the same four painted poses and add compositor-driven approach/recovery, short pose crossfades, synchronized impact/recoil, and reusable effect/number/spark nodes. This is not a new skeletal animation set. Attack scheduling, damage, cooldowns, saves, and boss deadlines still use the existing game logic. Other professions use their existing animation paths. The compact boss timer is unchanged.

`node tests/combat-motion.cjs` adds nine checks with a WAAPI-capable fake DOM: ordered keyframes at three speeds; all five attack damage/cooldown results against the old presentation; 2,000 repeated effect/number uses with bounded nodes; one geometry measurement per combo; cancel/reuse; hidden/disabled graphics; stale encounter rejection; expired boss rejection; other-class fallback; and cached outfit color correction (some checks cover multiple conditions). All existing regression suites also passed.

Browser QA in Chromium inspected warrior outfits 0–5 and the event outfit, 320/390/512px layouts, normal/skill impact frames, repeated five-hit attacks (96 total impact uses), and navigation cleanup. The repeated attack run stabilized at 5 effect + 5 number + 8 spark pool nodes and four pose layers; no application errors were reported. `evidence/warrior-combat.png` is a paused impact-frame crop from the local fixture. This verifies layout and bounded reuse, not sustained phone FPS, thermal behavior, or every mobile browser. `node tests/make-combat-preview.cjs` recreates the isolated local fixture; remove generated `dist/client/_combat-game.html` and `dist/client/_combat-qa.html` before packaging. The fixture does not write game saves.

## Tactical pairs and navigation update (2026-11-06)

The new `web/client/tactics.js` / `.css` adds independent paired encounters, 40 skills, roles/statuses and per-class build presets. `web/client/guided-ui.js` / `.css` replaces the six-step modal guide with four direct actions and adds the searchable menu. Existing artwork and save identity remain in use. The all-class presentation now supersedes the earlier Warrior-only limitation above.

- `node tests/tactics.cjs`: 25 behavioral checks for paired HP/targeting, six-kill stage advance, exact-once rewards, AoE and delayed-hit boundaries, migration, all five class loadouts, cooldown persistence, statuses, guide actions, all menu routes and four difficulty boundaries.
- `node tests/build-balance.cjs`: deterministic 60-second equal-stat comparisons of hunting versus boss presets for all five classes, against one and two targets. Results and limitations are recorded in `docs/idle-rpg-review.md`.
- Existing eight suites pass. `actions.cjs` now checks 210 rendered states and 2,160 handlers. The former tutorial test was updated to assert actual actions and pause persistence for the replacement guide. Motion tests now assert all five classes use the same bounded layer system.

`node tests/make-tactics-preview.cjs` creates isolated UI fixtures with disposable state and no save writes. Remove `_tactics-game.html` and `_tactics-qa.html` from dist before publishing. Browser QA evidence is separate from simulated logic/performance measurements.

Current Chromium QA completed all four direct tutorial actions, confirmed two independent kills from the initial AoE, tested search → skill navigation, manual slot swap and saved-preset reapplication, and inspected all five class combat styles including the unchanged archer event atlas. At 320px, a repeat run exceeded 200 effect uses with bounded allocations and no application error; the final kill/transition reached 240 uses with 4 effect, 4 number and 24 spark nodes. Boss visibility recovered after paired enemies were killed, with the compact countdown retained. Widths 320/390/512 reported no horizontal document overflow. Screenshots in `evidence/nebula-tactics-*.png` are local QA views; the combat image is a deliberately paused impact frame, not an FPS measurement. Browser-extension metadata errors are not game errors. No sustained physical-phone performance claim is made.

## Three-monster arrival update (2026-11-06)

Supersedes the pair counts above: 3 monsters × 3 waves = 9 kills per ordinary stage. `tactics.cjs` now passes 30 checks, including all three targets, AoE, proportional v1/legacy save migration, exactly nine rewards, entry damage/cast gates, reload during entry and x2 timing. `combat-motion.cjs` now passes 11 checks, including exactly three staggered entrance animations and stale callback isolation. Existing suites pass; the cooldown activity test explicitly settles the entry before testing a cast. The equal-stat build comparison now uses one and three targets (current figures in the design review).

Chromium UI verified offscreen start and staggered intermediate positions, all three independent HP bars and selecting the third target at 320px, three actual AoE hits, 3 → 6 → 9 kills advancing stage 41 to 42, and boss transition retaining the compact timer. Widths 320/390/512 showed no horizontal document overflow. Mage multi-hit AoE also damaged all three targets, with the existing pools capped at 8 effects, 9 numbers (maximum 12) and 24 sparks; no application errors appeared. The captured image `evidence/nebula-three-monsters.png` is the settled 390px local QA view. This is not a sustained physical-phone FPS measurement.

## Player incoming-hit feedback (2026-11-06)

`web/client/player-hit.js` / `.css` reports actual HP deducted by normal, boss and dungeon attacks, after the existing mitigation calculation. Damage numbers appear above the player's health label; HP is painted immediately. A short filter-only tint leaves attack transforms and cooldowns intact. Reduced-effects mode retains static damage text; hidden/menu views suppress the presentation. Four reusable slots, versioned callbacks and navigation/visibility cleanup bound allocations. Low health (30% or less) changes the bar tint, and healing restores its normal color.

`node tests/player-hit.cjs` passes 10 checks: immediate HP/bar accounting; mitigated hits from three enemies; no false notifications from entry/stun; boss/dungeon attacks; overkill/invalid inputs; attack/cooldown isolation; reduced-motion information; hidden views; 200-hit bounded reuse and stale callbacks; and recovery of low-HP tint. The tactics (30), combat motion (11), boss/art (18) and player experience (26) suites also pass. Chromium QA inspected warrior and archer feedback, normal/boss attacks, reduced effects, ordinary expiry and 320/390/512px layouts with no application errors. `evidence/nebula-player-hit.png` deliberately pauses the local fixture's feedback for inspection; the normal display lasts about 0.9 seconds.

## Monster visibility and Haven music (2026-11-06)

Entrance/death effects now have explicit per-actor ownership. Finished death effects release their transparent fill, reused actors cancel the preceding effect, and queued old callbacks cannot hide a new monster. The existing 250 ms presentation tick also settles overdue effects if animation finish events are delayed. Ordinary waves clear the legacy single-enemy spawn-hiding class. The tactical hint banner is removed; target selection, role labels, statuses and enemy damage are retained.

Village music is limited to Haven, its five facilities, guild detail dialogs and arena/world-boss results. A saved manual village selection obeys the same boundary. Exiting stops both active and outgoing village voices immediately, including while the next track loads, and invalidates stale loads. Ordinary and dungeon soundtrack choices remain available. Popup open/back/dismiss and navigation synchronize the soundtrack.

`combat-motion.cjs` passes 15 checks, including transparent-fill release, stale death callbacks, delayed finish recovery and legacy hiding cleanup. `music-scope.cjs` passes 9 checks covering scene selection, manual choices, deferred loads, crossfades, nested navigation, 25 rapid hub transitions, hidden pages and music-off. All other functional suites pass, including 210 rendered states and 2,160 handler checks.

Chromium QA completed 12 consecutive waves while farming stage 9 with no hidden or transparent live actors after arrival, no application errors and no hint banner. Five facility routes play the village track; growth, forge, skills, dungeon selection and the ordinary shop switch away, including with the village track manually selected. The test inspected Web Audio transport state, not acoustic quality. The local fixture uses disposable progress and never saves. `evidence/nebula-visibility-fixed.png` shows the settled combat screen; no sustained physical-phone performance claim is made.

## Campaign survival balance (2026-11-06)

Normal and stage-boss attack multipliers, recovery and defeat handling are calibrated in `docs/campaign-balance.md`. `campaign-survival.cjs` passes 11 behavioral checks. `campaign-balance.cjs` passes 26 progression checks across five classes, three starter seeds, modest growth, equipped builds and a 15-minute resurrection scenario. Its JSON output is stored in `evidence/campaign-balance.json`. The mitigation test in `tactics.cjs` now uses sufficient HP to measure the actual reduction without overkill clipping; incoming-feedback tests use the current damage coefficients.

`make-balance-preview.cjs` produces isolated `_balance-game.html` / `_balance-qa.html` browser fixtures and never saves progress. Remove those generated files before packaging. The fixture observes actual incoming damage, ordinary defeat/revival and fully restored enemy HP, then compares an upgraded build. Browser checks verify behavior and presentation, not long-term economic progression or sustained mobile FPS.

Growth balance adds `node tests/growth-steps.cjs` (9 checks): exact smaller increments/display, one-purchase starter damage for every class, smooth opening HP, attack-curve isolation, old-save bonus and cap migration, repeated loads, equivalent-price progression, partial batches and saved-monster health ratios. The current campaign table and updated level units are in `docs/campaign-balance.md`. Chromium clicked the real attack upgrade button and verified 10 gold spent, +2% growth, attack 50 → 51, and an opening monster surviving the next ordinary hit at 89/140 HP. Screenshot/JSON observations are in `evidence/nebula-balance-*`. All 12 existing functional suites passed after these changes.
