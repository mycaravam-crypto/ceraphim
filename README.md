# Ceraphim

You are a tiny, technologically superior probe fighting an entire civilization.
The full game targets Unreal Engine 5 on Windows. This repository currently holds a
browser prototype of the first encounter, The Orbital Gauntlet, plus the design documents.

Formerly named Null Vector.

## Play the prototype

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

## Layout

| Path | Contents |
|---|---|
| `prototype/` | playable browser build: `index.html` (HUD, menus), `game.js` (everything else) |
| `docs/concept.md` | the core idea and the rules that follow from it |
| `docs/architecture.md` | technical architecture and backlog 0.2 for the Unreal build |
| `docs/prototype.md` | what the prototype covers, where it departs from the architecture, open decisions |
| `tools/playtest.py` | headless playtest with three scripted pilots |
| `archive/` | the original 0.1 prototype, unchanged |

## License

Apache 2.0, see `LICENSE`.
