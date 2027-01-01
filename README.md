# CERAPHIM

**A planet-ending intelligence in the shape of a metallic droplet.**

You are one small, near-indestructible probe. A whole civilization mobilizes to stop you: fleets, shields, networks, and finally people who would rather die than let you pass. It is not a fair fight. You are the extinction event.

The full game targets Unreal Engine 5 on Windows. This repository holds a playable browser prototype and the design documents.

## Play

```sh
python3 -m http.server 8000 --directory prototype
```

Open http://localhost:8000. It needs WebGL 2 and has no build step. three.js is included; only the font comes from the network.

**You are the weapon.** Hold Strike and time almost stops. Sweep the view across targets to draw a line. Let go, and you have been through them.

| | Touch | Desktop |
|---|---|---|
| Strike | hold Strike, sweep, let go | hold left button, sweep, let go |
| Put a power on the last target | tap it while holding Strike | 1 to 4 while holding |
| Dash | tap Strike | click |
| Fly | left thumb, Up, Down | WASD, Space, C |
| Look | right thumb | mouse |
| Scan | Scan | F or right button |
| Gravity pulse | Pulse | R |
| Evolve | Evolve, pause menu or results | T |
| Chase view | pause menu | V |
| Pause | pause button | P or Esc |

With flight assist off, Q and E roll and X brakes.

You start with three points for the evolution tree, enough to reach your first power. The tree has 185 nodes and a full run pays for about 30, so you pick a build. Points can be moved at any time, free of charge. The pause menu lists all controls. Hespera falls in three steps: break the shield, get past the last stand, light the core.

## Documents

| Document | Answers |
|---|---|
| [Game guideline](docs/game-guideline.md) | What is this game? The vision; it wins every conflict |
| [Prototype notes](docs/prototype.md) | What works today, what did we learn, what is open? |
| [Technical architecture](docs/architecture.md) | How will the Unreal version be built? |

## Code

Everything is in `prototype/src/`, as plain ES modules:

| Files | Contents |
|---|---|
| `rules.js`, `config.js` | all balance and text; world layout |
| `game.js`, `main.js`, `input.js` | the encounter; screens, camera and loop; controls |
| `strike.js`, `powers.js` | the probe's weapon and what it can place on a target |
| `tree.js`, `treeview.js` | the evolution tree and its screen |
| `navy.js` | destroyers, corvettes and carrier escorts: how they defend, and what a strike does to a warship |
| `fleet.js`, `network.js`, `nerve.js`, `survival.js` | ships and formations; who knows what and how the enemy learns; how it fears; what it does when cut off or losing |
| `axiom.js`, `flat.js`, `cut.js` | the second civilization; the foil that flattens its world; the Cut, kept for a later one |
| `ignition.js` | Core Ignition, the way this planet ends |
| `way.js` | what a newcomer is told to do next |
| `planet.js`, `structures.js`, `probe.js`, `fx.js`, `post.js`, `hud.js`, `audio.js` | what you see and hear |

`archive/` holds the original 0.1 prototype, when the game was called Null Vector.

## Test

```sh
pip install playwright && playwright install chromium
python tools/playtest.py                # everything, or name jobs: siege, deep, phone, guide ...
```

Scripted pilots play whole encounters in a headless browser. [What each job checks](docs/prototype.md#testing)

## License

Apache 2.0, see `LICENSE`.
