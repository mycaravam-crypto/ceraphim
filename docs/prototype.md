# Browser prototype 0.5: Hespera

**Purpose:** a playable vertical slice of [the Game Guideline](game-guideline.md): one world, one defense doctrine, a visible mass
battle, a strategic network, adaptation, and the destruction of the planet. It shares no code with the Unreal project. What carries
over is rules, tuning and findings.

## The encounter

Hespera is defended by the Compact. Its doctrine is the Lattice: no unit fights alone.

1. **Arrival.** 180 km out. They log you as debris. Scanning the planet decodes their traffic and reveals the core taps.
2. **Interception.** A layered vanguard moves across your lane.
3. **The Lattice.** Dismantle the network in any order:
   - four **shield anchors** on the orbital ring hold the planetary shield,
   - three **command relays** coordinate the formations around them; without one, those ships lose cohesion and stop firing volleys.
     A relay also **feeds** its anchors, and any two relays feed the Citadel. A fed target takes 45% damage, so order matters,
   - the **Citadel** above the pole aims the lance and runs the adaptation programme,
   - **wardens** hold you with tethers, **carriers** launch reinforcements.
4. **Last stand.** The shield is down or breached, and what is left of the fleet masses over the nearest core tap. The
   wardens hold an **Aegis** over the taps: destroy wardens until two are left, or strike above 10,500 m/s.
5. **Core Ignition.** Ram a core tap in overdrive to plant a seed, then keep it burning until nothing can stop it. The planet breaks
   apart from inside.

Ways through: kill all four anchors; or kill some and breach the weakened shield at speed (7,900 m/s with two left); or evolve Deep
overdrive and go through an intact shield (11,200 m/s).

## Core Ignition

The first complete deletion method from the [arsenal](game-guideline.md). Rules in `prototype/src/ignition.js`, numbers under `ignite` in `rules.js`.

| Step | What happens |
|---|---|
| Access | An open core tap: shield down or breached, Aegis broken or pierced, more than 6,300 m/s in overdrive |
| Seed | The probe drives a seed down the shaft and is thrown clear. Cracks spread from that tap as the core burns |
| Sustain | One defended seed takes about a minute, two half that, three about 20 seconds. A scanned tap burns 30% faster. More seeds mean more to defend |
| Counterplay | Quench crews gather over seeded taps. A working crew stops that burn and puts the seed out in 11 seconds |
| Your answer | Break the crew by ramming or pulsing: it frees you of 30 containment and returns 35 energy. Ramming the tap again drives the seed deeper |
| Losing it | With every seed out the core cools slowly. Seed a tap again to carry on from there |
| Point of no return | At 100% the fleet scatters and nothing can contain you. Seven seconds later the finale starts |

`python tools/playtest.py ignite` checks these rules one by one.

## Mass combat

Every formation is made of one kind of ship:

| Kind | Reads as | Answer |
|---|---|---|
| Dart | amber blade, fires volleys | anything |
| Bulwark | pale gold plate, tight walls | bolts bounce off; ram it |
| Sapper | pulsing red cage, loose swarm that lunges at you | do not ram it; one bolt sets off its neighbours |

Ships rammed within four seconds of each other build a **chain**, which raises overdrive's top speed by up to 30%. A formation is a
runway: rake it first, and the shield or the Aegis breaks at the end of it.

## What changed from 0.3, and why

| Guideline | 0.3 | Now |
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
4. **Formation logic is cheap.** 2,560 steered ships of mixed kinds cost 0.75 to 0.9 ms of CPU per frame in the test container.
5. **Structures need the shock radius too.** With a 14 m contact radius the probe slipped through thin lattices at full speed without a hit.
6. **Containment needs a speed limit.** Several holds at once took a pilot from free to lost in five seconds. It now climbs by at most 10 a
   second after a burst of 40. A breached shield also stays open to the probe; it used to seal behind it.
7. **Speeds:** 2,000 m/s cruise and 9,000 m/s overdrive fit a 40 km planet with a 58 km ring. The planet is far smaller than a real one so
   that crossing its face takes seconds.

8. **Turning must not cost speed.** Overdrive used to pull the velocity straight towards the nose, so a quarter turn lost 29% of the speed
   and slid 4.9 km. The path now swings round at full speed (`grip`, `overGrip`); only reversing costs speed.

## Steering (flight assist on)

| Input | Effect |
|---|---|
| Sideways in overdrive (A, D, left thumb) | turns the probe; at cruise it still slides sideways |
| Hard turn in overdrive | costs up to 45% less energy (`carveSave`), so turning through formations beats flying straight past |
| Quick flick on a touch screen | the view carries on briefly; the next touch stops it |
| Steering away from a target | the aim assist lets go |

The view banks with the turn, and in the outside view the droplet noses into it. Reduced motion turns both off. `tools/steer.js` measures
the response through real pointer and key events: `python tools/playtest.py steer`.

| Measure | Before | Now |
|---|---|---|
| Quarter turn in overdrive until the path follows the nose (within 10 degrees) | 1.23 s | 0.53 s |
| Speed kept in that turn | 71% | 100% |
| Slide in that turn | 4.9 km | 2.5 km |
| Turn from two seconds of sideways input in overdrive | 0 degrees | 135 degrees |
| Steering 11 degrees away from a caught target | 4 degrees | 7 degrees |

## Playtest status

Scripted pilots only, in a software-rendered headless browser, threat level 1. They aim much faster than a person:

- **siege** (relays, four anchors, wardens, then Core Ignition): wins in about 4 minutes, 5 of 6 runs.
- **breach** (two anchors, through the shield, wardens, then Core Ignition): wins in about 3 minutes, 6 of 6 runs.
- Before breaking a crew gave anything back, the two won only 10 of 14 runs. An occasional loss in `playtest.py` is therefore chance.
- **bolts** (never rams until the end): has not won; still flying after 7 minutes in one run, contained after 5 in another.
- **naive** (flies straight in): contained within about 30 seconds.

**Not tested:** a human, a real phone or GPU, frame rate, how it sounds, and threat levels above 2. Difficulty for people is therefore a guess.

## Open decisions

- Is an encounter this short for a skilled pilot acceptable, or should the network need more steps? The target was 10 to 15 minutes.
- Flight assist strength on PC.
- The `NV` backlog prefix in `architecture.md` still comes from the old name.
