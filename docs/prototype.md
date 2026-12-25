# Browser prototype 0.2

**Purpose:** validate movement, combat, adaptation and touch controls cheaply before the Unreal build. The prototype shares no code with Unreal; only tested rules, tuning and design findings carry over.

The authoritative creative direction is [the Game Guideline](game-guideline.md). The prototype is deliberately smaller than that vision.

## Current coverage

| System | Implemented | Simplified / missing |
|---|---|---|
| Movement | Six axes, independent orientation and velocity, Inertial / Powered / Overdrive, swept collision and substeps | Flight assist is enabled by default |
| Energy | Thrust, overdrive, weapons and scans share a pool; overload disables weapons and cuts thrust until recovery | Advanced physics and defensive abilities |
| Sensors | Unknown, Detected, Identified, Analyzed; detection is independent of rendering; scanning reveals shield power source | Full formation intelligence and strategic network analysis |
| Combat | Relative-velocity impact damage, effective mass, material resistance and cap; energy bolts; shared damage entry point | Staged structural destruction and full physical breakup |
| Enemy intelligence | Four observations with confidence and decay, utility choice, deployment budget, counters with weaknesses, slots and volleys | Large-scale formation simulation and counter-effectiveness evaluation |
| Evolution | Matter, energy, intelligence; three upgrades with costs and a prerequisite | Full technology domains and ability tree |
| Encounter | Approach, interception, shield nodes or direct breach, station; seven drones in sector one, reinforcements as nodes fall, repeatable sectors | Planetary-scale destruction finale |
| Presentation | First-person sensor view, velocity vector, no enemy health bars, structural overlay on analyzed targets | Full mass-battle visual language |
| Persistence | Versioned browser save: sector, upgrades, resources and threat memory at half strength | Full campaign and civilization persistence |

## Current encounter solutions

- **Tactical:** destroy the three nodes powering the station shield.
- **Direct:** strike the shield in overdrive above 1,700 m/s. This costs hull and opens the shield for 12 seconds.

## Adaptive counters

| Observed behavior | Counter | Effect | Weakness |
|---|---|---|---|
| Kinetic impacts | Reactive plating | Impact damage x0.4 | Bolts x1.4 |
| Energy weapon use | Ablative coating | Bolt damage x0.5 | Impacts x1.4 |
| Overdrive approaches | Interception wall | Drones mass ahead; an overdrive hit drains 25 energy | Fewer volleys |
| Lateral evasion | Predictive fire | Shots lead the probe | Slower fire |

At most two counters are active. The pause menu shows what the network currently believes. This is the first small proof of civilization-level adaptation, not the final AI design.

## Tuning

- Core balance values live in `T` near the top of `prototype/game.js`.
- Upgrade definitions live in `UPS`.
- Counter definitions live in `COUNTERS`.
- In the browser console, `game.s` returns the current state.

## Findings for the full game

1. **Scale and speed must be tuned together.** The original architecture's 1,000 m/s cruise and 10,000 m/s normal limit do not fit a roughly 6 km encounter. The prototype uses 700 m/s cruise and 2,400 m/s overdrive. Do not lock Unreal speeds until encounter dimensions, reaction windows and collision reliability are tested together.
2. **The signature ram must remain viable.** Weapons and overdrive compete for energy. Auto-fire must not consume so much energy that the player cannot use the defining high-speed impact.
3. **Touch usability changes the movement model.** Zero damping is difficult to control on touch, so flight assist is enabled by default and can be disabled. PC flight feel remains an open tuning decision.
4. **Mass combat is a presentation and simulation problem, not a reason to cap the fantasy at a handful of enemies.** The full game should use formation-level logic, instancing, pooled effects and simulation tiers. Nearby threats can be fully simulated while distant forces remain aggregated.
5. **The current encounter is a systems test, not the promised planet-destroying experience.** The Unreal vertical slice must add visible formations, strategic defense-network objectives and a planetary-scale finale.

## Playtest status

Only scripted pilots have been measured in a software-rendered headless browser:

- The shooting pilot cleared sector one in about 80 to 95 seconds.
- The ramming pilot, which never evades or changes tactics, lost in 35 to 45 seconds after the network countered it.

Not yet tested: frame rate on a real phone, human control feel, human difficulty or the full 10–15 minute target experience.

## Open decisions

- Flight values and encounter dimensions must be tuned together.
- PC flight assist settings need human playtesting.
- The browser prototype needs real-device performance and touch-control testing.
- The full game's planetary destruction sequence and civilization-specific defense doctrines need vertical-slice design.
