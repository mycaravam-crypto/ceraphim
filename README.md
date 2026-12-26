# CERAPHIM

**A planet-ending intelligence in the shape of a metallic droplet.**

You are a tiny, technologically superior autonomous probe. A civilization sees a small object approaching its world and mobilizes everything it has: interceptor swarms, fleets, orbital weapons, shields, networks and desperate countermeasures. It is not a fair fight. You are the incoming extinction event.

CERAPHIM is a first-person science-fiction action game about one near-indestructible probe against entire civilizations. Combat combines massed 3D battles and tactical formations with the extreme asymmetry of a single, physically overwhelming object. The destination is planetary destruction.

The full game targets **Unreal Engine 5 on Windows**. This repository currently contains a playable browser prototype and the design documentation.

Formerly named Null Vector.

## Start here

- [Game guideline](docs/game-guideline.md): the authoritative vision, fantasy, combat scale, planetary destruction and design pillars.
- [Technical architecture](docs/architecture.md): Unreal Engine architecture and implementation backlog.
- [Browser prototype notes](docs/prototype.md): implemented systems, simplifications, playtest findings and open decisions.

## Play the browser prototype

```sh
python3 -m http.server 8000 --directory prototype
```

Open http://localhost:8000. It needs WebGL and loads three.js and a font from public CDNs.

| | Touch | Desktop |
|---|---|---|
| Fly and strafe | left thumb | WASD |
| Up, down | Up, Down (flight assist off) | Space, C |
| Roll | Roll L, Roll R (flight assist off) | Q, E |
| Aim | right thumb | mouse |
| Fire | automatic on target, or Fire | left button |
| Overdrive and ram | Overdrive | Shift |
| Gravity pulse | Pulse | R |
| Scan | Scan | right button or F |
| Brake | Brake (flight assist off) | X |
| Chase view | pause menu | V |
| Pause | pause button | P or Esc |

## Repository layout

| Path | Contents |
|---|---|
| `prototype/` | Browser build: `index.html` (HUD and menus), `game.js` (game simulation) |
| `docs/game-guideline.md` | Authoritative creative and gameplay direction |
| `docs/architecture.md` | Unreal Engine technical architecture and backlog |
| `docs/prototype.md` | Prototype coverage, known gaps and playtest findings |
| `tools/playtest.py` | Headless playtest with scripted pilots |
| `archive/` | Original 0.1 prototype |

## Design rule

The probe must feel unstoppable. The civilization must feel enormous, intelligent and desperate. The battle must culminate in a planetary-scale consequence. Features that do not strengthen that experience are out of scope until the core loop proves itself.

## License

Apache 2.0, see `LICENSE`.
