# G0514: Crucible Interferometer

## Game Description

G0514: Crucible Interferometer is a browser-based puzzle platformer set in a
mechanical foundry. Move through each chamber, operate wave splitters, and
coordinate coupled gears to stabilize molten-slag channels.

The puzzles are inspired by wave superposition and destructive interference:
adjusting a splitter changes a ripple's phase or direction, and appropriately
aligned opposing waves can cancel. The game uses a simplified, deterministic
wave model for its puzzles; it is not a scientific simulation.

## Features

- Five playable puzzle levels with increasing complexity.
- Keyboard-controlled player movement, jumping, and platform drop-through.
- Interactable wave splitters and coupled mechanical gears.
- Ripple routing, phase alignment, and destructive-interference objectives.
- Cooling hazards and level-specific timing or moving hazards.
- Level selection, unlock progression, completion indicators, and replay for
  unlocked levels.
- Pause menu with resume, restart, level selection, settings, and control
  instructions.
- Separate music and sound-effects volume settings.
- Progress and audio preferences saved in browser `localStorage`.
- Synthesized Web Audio effects and a final victory sequence.
- Canvas-rendered foundry visuals and generated pixel-art sprites.

The game starts directly in the current or first unlocked chamber; it does not
have a separate title/main-menu screen.

## Gameplay Mechanics

Each chamber has one or more molten channels with ripple sources. Use a nearby
splitter to change its output and route ripples through the chamber. The
resulting waves combine at channels: phase alignment can create destructive
interference and stabilize a target.

Splitters and couplings also drive puzzle rings. A ring's position affects the
linked gear train and ripple paths, so the player must align the required rings
and stabilize all target channels together. Later levels add branching paths,
more targets, scheduled phase changes, moving obstructions, and limited
adjustment windows.

Unstabilized channels accumulate heat. Where a synchronization hold is
required, keep all targets stable for its duration; avoid critical cooling,
which can seize a channel. The pause state stops gameplay progression, including
cooling and synchronization timers.

## Keyboard Controls

| Action | Keys |
| --- | --- |
| Move left/right | `A` / `D` or `Left Arrow` / `Right Arrow` |
| Jump | `W`, `Up Arrow`, or `Space` |
| Drop through a one-way platform | `S` or `Down Arrow` |
| Interact with a nearby splitter or coupler | `E` |
| Pause or resume | `P` or `Escape` |
| Restart the current chamber | `R` |

The on-screen pause menu also provides the corresponding actions and control
instructions.

## Level Guide

1. **Foundry Initiation** — *Initiate*. Learn to balance opposing waves and
   stabilize one molten channel with a single splitter and calibration ring.
2. **Split-Lane Synchronization** — *Intermediate*. Coordinate two slag lanes
   and two coupled rings, then keep both targets synchronized through the hold
   window.
3. **Gearbound Resonance** — *Advanced*. Route branching ripples through
   linked gears and stabilize three channels together.
4. **Furnace of Fractured Waves** — *Expert*. Align five targets while managing
   shifting ripple directions, temporary channel instability, moving
   obstructions, and adjustment windows.
5. **Crucible Collapse** — *Master*. Arm both phase gates and synchronize six
   channels through branching west and east gear trains.

## Installation and Running

The game has no build step, package installation, or server requirement.

1. Get the project by either cloning the repository:

   ```sh
   git clone https://github.com/hariniharini73417-rgb/crucible-interferometer.git
   cd crucible-interferometer
   ```

   Or download the repository ZIP from GitHub and extract it.
2. Open `index.html` from the project folder in a modern desktop browser.
   The game is designed to run directly from the local file; its scripts and
   stylesheets use relative paths.
3. For the browser regression checks, open `tests/puzzle-engine.html` in the
   same way.

The browser must support HTML Canvas, `localStorage`, and Web Audio for the
corresponding game features. Audio starts after the first user interaction to
comply with browser autoplay policies.

Progress is stored under `g0514_crucible_progression_v1`; audio preferences
use `g0514_audio_settings_v1`. Browser storage is specific to the browser and
local-file origin in use.

## Technologies Used

- HTML5
- CSS
- JavaScript (browser-native, no framework or package dependencies)
- HTML Canvas 2D for rendering and generated sprite canvases
- Web Audio API for synthesized music and sound effects
- `localStorage` for progression and audio settings

## Project Structure

```text
.
├── .gitattributes
├── README.md
├── index.html
├── css/
│   └── styles.css
├── js/
│   ├── audio.js
│   ├── channels.js
│   ├── collision.js
│   ├── controls.js
│   ├── engine.js
│   ├── gears.js
│   ├── interferometer.js
│   ├── level.js
│   ├── main.js
│   ├── particles.js
│   ├── player.js
│   ├── progression.js
│   ├── puzzle.js
│   ├── renderer.js
│   ├── splitters.js
│   ├── sprites.js
│   ├── tutorial.js
│   └── ui.js
└── tests/
    └── puzzle-engine.html
```

Sprites are generated in JavaScript; there is no separate assets directory or
external runtime asset to download.

## Screenshots

No game screenshots are currently included in the repository.

## Testing and QA

- The browser regression page passed **90 assertions with 0 failures** in the
  most recent recorded regression run.
- A live browser QA pass completed all five levels and reached the final
  victory sequence. It also checked player movement and keyboard controls,
  splitter interactions, ripple interference, coupled gears, cooling hazards,
  completion and unlocking, replay, restart, pause/resume, settings and audio,
  and saved progress/settings.
- The browser error collection recorded no console errors during that QA pass.
- Fresh setup checks opened `index.html` directly from both a clean project
  copy and the downloaded GitHub `main` archive. All 18 scripts loaded, the
  Canvas 2D context initialized, and the browser reported no console or page
  errors. The test page from the fresh project copy also passed all 90
  assertions.
- The regression page and game use local scripts; no package installation or
  build is required.

These results describe the recorded browser runs; they are not a guarantee for
every browser or device.

## Credits and License

No third-party asset credits or license are recorded in the repository. No
`LICENSE` file is present, and no license is declared here.
