# Browser prototype 0.4: Hespera

**Purpose:** a playable vertical slice of [the Game Guideline](game-guideline.md): one world, one defense doctrine, a visible mass
battle, a strategic network, adaptation, and the destruction of the planet. It shares no code with the Unreal project. What carries
over is rules, tuning and findings.

## The encounter

Hespera is defended by the Compact. Its doctrine is the Lattice: no unit fights alone.

1. **Arrival.** 180 km out. They log you as debris. Scanning the planet decodes their traffic and reveals the core taps.
2. **Interception.** A layered vanguard moves across your lane.
3. **The Lattice.** Dismantle the network in any order:
   - four **shield anchors** on the orbital ring hold the planetary shield,
   - three **command relays** coordinate the formations around them; without one, those ships lose cohesion and stop firing volleys,
   - the **Citadel** above the pole aims the lance and runs the adaptation programme,
   - **wardens** hold you with tethers, **carriers** launch reinforcements.
4. **Last stand.** The shield is down or breached, and what is left of the fleet masses over the nearest core tap.
5. **The end.** Ram a core tap in overdrive. The probe goes through the planet, and the planet does not survive it.

Ways through: kill all four anchors; or kill some and breach the weakened shield at speed (7,900 m/s with two left); or evolve Deep
overdrive and go through an intact shield (11,200 m/s).

## What changed from 0.3, and why

| Guideline | 0.3 | 0.4 |
|---|---|---|
| Not a fragile fighter with a health bar (3) | hull bar | no hull. Hits drain **energy** and raise **containment**. You lose by being held, not shot down |
| Featureless droplet (3) | fins, light ring, exhaust | a mirror teardrop with no parts |
| Hundreds of contacts (4) | up to 32 interceptors | up to 2,560 ships in formations, all of them real and hittable |
| The probe is the projectile (4) | ramming one drone at a time | overdrive rakes through formations; ships rammed return energy |
| Defense network, not one boss (6) | station with four nodes | anchors, relays, Citadel, wardens, carriers, each with its own effect |
| Planet destruction (6) | station explodes | staged planetary breakup |
| Five domains that open new solutions (7) | three stat upgrades | ten abilities in five domains |

## Adaptive counters

| Observed | Counter | Effect | Opening |
|---|---|---|---|
| Kinetic impacts | Reactive plating | impacts x0.6, ramming ships costs energy | bolts x1.6 |
| Energy weapon | Ablative coating | bolts x0.45 | impacts x1.35 |
| Overdrive runs | Debris curtains | clouds in the straight lane | go around, slow down, or pulse |
| Evasion pattern | Pattern fire | shots include your current turn | slower fire |
| Approach direction | Massed flank | formations gather on your usual side | the other sides are open |

At most two are active. They learn only while one of their units is near enough to see you, pay for each counter, and withdraw one that
does not work. Destroying the Citadel makes them much slower to learn. Half of what they learned carries into the next run.

## Coverage of the architecture

| Section | In the prototype | Missing or simplified |
|---|---|---|
| 2.1 Movement | six axes, independent orientation, swept collision, substeps | flight assist on by default |
| 2.2 Energy | one pool for overdrive, weapon, scan, pulse and snap; starvation when empty | |
| 2.3 Sensors | detection states, analysis marks weak points | |
| 3 Combat | impact energy from relative velocity, staged structural damage, weak points | |
| 4.2 Mass | instanced ships, formation-level decisions, cheap members | one simulation tier; only the drawing changes with distance |
| 4.3 Adaptation | see above | observations are shared by the whole network |
| 5 Defense network | relationships between anchors, relays, Citadel, carriers | no power or logistics layer |
| 6 Evolution | five domains, prerequisites, points from strategic targets | matter, energy and intelligence are one currency |
| 7 Encounter | one authored world, replayable at rising threat levels | no other worlds or doctrines |
| 9 Persistence | versioned browser save | 0.3 saves are not converted |

## Tuning

Balance, evolutions, counters and every line of text are in `prototype/src/rules.js`. World layout is in `prototype/src/config.js`. In the
browser console, `game.s` returns the current state.

## Findings for the full game

1. **Containment works as a replacement for hull.** It keeps tension without making the probe fragile, and it gives tethers, shells,
   the lance and debris one shared meaning.
2. **Contact radius sells the mass battle.** At 9,000 m/s a ship-sized collision radius hit almost nothing. A 270 m overdrive shock front
   takes dozens of ships in one pass through layered formations.
3. **Fast probe, slow enemy needs a tracking rule.** Guns that cannot turn fast enough lag behind, which also draws the tracer curtains.
4. **Formation logic is cheap.** 2,560 steered ships cost under 1 ms of CPU per frame in the test container.
5. **Speeds:** 2,000 m/s cruise and 9,000 m/s overdrive fit a 40 km planet with a 58 km ring. The planet is far smaller than a real one so
   that crossing its face takes seconds.

## Playtest status

Scripted pilots only, in a software-rendered headless browser, threat level 1. They aim much faster than a person:

- **siege** (four anchors, then a tap): wins in about 2 minutes.
- **breach** (two anchors, then through the shield): wins in about 1 minute.
- **bolts** (never rams until the end): still working on the anchors after 7 minutes.
- **naive** (flies straight in): contained within about 40 seconds.

**Not tested:** a human, a real phone or GPU, frame rate, how it sounds, and threat levels above 2. Difficulty for people is therefore a guess.

## Open decisions

- Is an encounter this short for a skilled pilot acceptable, or should the network need more steps? The target was 10 to 15 minutes.
- Flight assist strength on PC.
- The `NV` backlog prefix in `architecture.md` still comes from the old name.
