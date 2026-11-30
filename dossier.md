# Emberwood — dossier

## What it is

**Emberwood** is an original 2D top-down survival game, written from scratch in
plain HTML/CSS/JavaScript (Canvas 2D, no libraries, no network requests, all art
drawn in code and all sound synthesized with WebAudio). You are a wanderer lost
in the Emberwood forest. Survive the nights, keep your belly full, and build the
Signal Pyre to call the rescue boat home.

## Goal — how to win and lose

- **Win:** gather 12 wood + 6 stone and build the **Signal Pyre** (key `3`).
  The moment it is lit, the rescue boat answers your fire.
- **Lose:** your health reaches 0 — starving with an empty belly, or mauled by
  wolves after dark.
- **Score shown at the end:** days survived, resources gathered, wolves slain,
  structures built.

## Controls

| Input | Action |
|---|---|
| WASD / arrow keys | Move |
| Mouse click (far) | Walk to that point |
| Mouse click (near) / `E` / `Space` | Gather, chop, mine, pick — or swing the axe at a wolf |
| `1` | Build a campfire (5 wood + 2 stone) |
| `2` | Build a shelter (10 wood + 5 stone) |
| `3` | Build the Signal Pyre (12 wood + 6 stone) — wins the game |
| `Q` | Eat a berry (+30 food) |
| `Z` | Use a healing herb (+25 health) |
| `X` | Eat wolf meat (+45 food) |
| `E` near a shelter at night | Sleep until dawn (−25 food, +10 health) |
| `E` near a low or burnt-out campfire | Feed it 1 wood (+45 s of light and safety) |
| `P` / `Esc` | Pause · `M` mute · `R` restart (on end screens) · `Enter` start |

## Systems

- **Day/night cycle:** 80 s of day, 50 s of night, shown on the sun/moon dial.
  At night the world darkens, stars come out, and the only light is your
  lantern and your fires. Dawn and dusk tint the forest warm; at night
  fireflies drift through the dark and pollen drifts by day.
- **Health + hunger:** hunger drains steadily; at 0 hunger your health drains.
  Berries (+30), wolf meat (+45) and herbs (+25 health) keep you alive.
  Standing near a lit campfire slowly heals you.
- **Inventory (5 slots):** wood, stone, berries, herbs, meat — shown in the
  bottom bar with live counts.
- **Gathering:** trees take 3 axe chops (+2 wood each), rocks 3 hits
  (+2 stone each), berry bushes give +3 berries, herb flowers +1 herb.
  Bushes and herbs regrow after a minute. Every hit flashes white and floats
  its yield (“+2 Wood”, “+3 Berries”) above the spot, so a pickup reads instantly.
- **Building:** campfire (light radius 230 that wolves will not enter, heals
  nearby), shelter (sleep through the night), Signal Pyre (win condition).
  A campfire burns wood: it is lit for 75 s, then goes out — and with it its
  light, its healing and its protection. Feed it 1 wood with `E` for +45 s.
  Wood spent keeping the fire alive is wood that cannot become the Signal Pyre,
  so every night asks what the wood is for.
- **Threat:** 2–5 wolves spawn at the forest edge each nightfall and hunt you.
  They bite for 10 damage, circle outside campfire light, and flee at dawn.
  Your axe kills one in 2 hits; a slain wolf drops +2 meat. Wolves are bigger
  and darker than the wanderer, with glowing red eyes you can spot in the dark,
  and a wolf bite shakes the screen. Wolves still off-screen get a pulsing red
  edge marker pointing toward them, so the camera warns of danger before it arrives.
- **World:** a seeded 2400×1600 forest (74 trees in three kinds — oak, pine,
  autumn — 30 rocks, 26 berry bushes, 20 herb flowers, a pond with reeds and
  lily pads) — the same seed always builds the same forest.
- **Sound:** fully synthesized WebAudio effects (chop, pickup, growl, fire
  crackle, night crickets, wind, win/lose jingles) — no audio files. `M` mutes.

## How each required element appears

- **Character on a world:** the hooded wanderer with an axe, walking a
  forested world with a pond, trees, rocks and flowers (screenshots 1–4).
- **Day and night:** bright green forest by day (shots 2, 3), dark starlit
  forest with lantern and firelight at night (shots 1, 4).
- **Health and hunger readouts:** the ♥ HP and 🍗 Food bars, top left, in
  every screenshot.
- **Small inventory:** the five-slot bar at the bottom (Wood / Stone / Berry /
  Herb / Meat) with live counts.
- **Something gathered:** the wanderer chopping a pine with a “+2 Wood”
  floater above it, Wood 16 / Stone 6 / Berry 3 in the pack (shot 2).
- **Something built:** a lit campfire and a shelter tent beside the player
  (shots 1, 3).
- **A threat on screen:** three wolves circling the campfire light at night,
  with the red “⚠ 3 wolves nearby!” warning (shots 1, 4).

## Screenshots

All four are real renders of the game's own code in headless Chromium
(1280×720 JPEG), staged by `game/src/shots.js`, which plays the real game
forward from a fresh seeded world with a scripted autopilot at a fixed 1/60
step — no compositing, no editing:

1. `1-cover.jpg` — the golden moment (cover): early night, the wanderer by a
   lit campfire with the shelter beside it, pack stocked (Wood 12, Stone 7,
   Berry 3, Herb 2), three wolves with glowing eyes circling the firelight
2. `2-gather.jpg` — day, chopping a pine with a “+2 Wood” floater, pack
   filling up before dark (Wood 16, Stone 6, Berry 3)
3. `3-build.jpg` — campfire and shelter built at dusk, inventory stocked
   (Wood 3, Stone 5, Berry 3)
4. `4-night.jpg` — deep night, wolves circling the campfire light

Reproduce them by serving `game/` and opening `?shot=cover|gather|build|night&seed=1`
in a desktop browser at 1280×720.

## Files

- `game/index.html` — the page (Canvas 2D, no external references)
- `game/src/config.js` — tuning constants
- `game/src/random.js` — seeded RNG (mulberry32)
- `game/src/world.js` — world state, generation and simulation
- `game/src/render.js` — canvas rendering, night lighting, HUD, screens
- `game/src/input.js` — keyboard + mouse input
- `game/src/audio.js` — synthesized sound effects
- `game/src/shots.js` — deterministic screenshot staging (autopilot)
- `game/src/main.js` — game loop and shot mode
- `main.ts` — hands game/ + screenshots/ to /output and writes dossier.json
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `serve.ts` — tiny static server for local play-testing

## Verification (local, 2026-11-30)

- Played in headless Chromium (Playwright): title → play → win and
  starve → game-over paths all work; eating, building, pausing, sleeping and
  the campfire fuel loop (stoke a low fire, fire burns out, relight it) all
  verified by automated tests (`test-play.mjs`, 10 checks, all PASS).
- Console: zero errors. Failed requests: none. External (non-localhost)
  requests: none.
- Balance, headless autopilot (`autopilot.mjs`, plays the real simulation at
  1/60 steps, 8 seeds each): a fast player wins 8/8 in 11–14 s; a cautious
  player who builds campfire + shelter on day 1, sleeps the night and gathers
  the pyre on day 2 wins 8/8 on day 2 (~136–139 s) with min HP 100 and min
  hunger 41 — the fire's wood cost (~1 wood a night) never blocks a win.
- Screenshots: 4 × 1280×720 JPEG, 44–52 KiB each (limit 256 KiB). The cover
  was also checked as a 768-wide contact sheet (cover on top, the other three
  beneath): HP/Food bars, day/night dial, wolves warning, campfire, shelter,
  stocked inventory and three wolves all read at a glance.
- `main.ts` run with `MAKEFUN_OUTPUT_DIR=out` writes `dossier.json` with no
  refusals (exit 0, dossier.json 329,818 bytes; see `out/dossier.json` after
  running it).
