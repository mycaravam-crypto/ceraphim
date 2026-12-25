# Browser prototype 0.2

Purpose: test the design in `architecture.md` cheaply, before it is built in Unreal.
It shares no code with the Unreal project. What carries over is rules and tuning values.

## Coverage

| Architecture | In the prototype | Missing or simplified |
|---|---|---|
| 2.1 Movement | six axes, orientation independent of velocity, Inertial / Powered / Overdrive, swept collision, substeps | flight assist is on by default |
| 2.2 Energy | thrust, overdrive (3x), weapons and scans draw from one pool; empty means Overload: weapons offline, thrust at 40% until 25 energy | gravitational manipulation, active defenses |
| 2.3 Sensors | Unknown, Detected, Identified, Analyzed; based on distance and attention, not on rendering; scanning the planet reveals the shield's power source | threat assessment |
| 2.4 Combat | impact damage from relative velocity, effective mass, material resistance and a cap; energy bolts; one damage entry point | staged structural damage, physical destruction |
| 3 Intelligence | four observations with confidence and decay, utility choice, budget, 7 s deployment, a weakness per counter; slots and volleys | effectiveness of a counter is not evaluated |
| 4 Evolution | matter, energy, intelligence; three upgrades with costs and one prerequisite | other technology domains |
| 5 Encounter | approach, interception, nodes or breach, station; 7 drones in sector 1, more as nodes fall; repeatable sectors | |
| 6 Presentation | first-person sensor view, velocity vector, no enemy health bars, structural overlay on analyzed targets | |
| 7 Persistence | versioned save in the browser: sector, upgrades, resources, threat memory at half strength | unlocked abilities |

## Two ways to win

- **Tactical:** destroy the three nodes that power the shield.
- **Direct:** hit the shield in overdrive above 1,700 m/s. It costs hull and opens the shield for 12 s.

## Counters

| Observed | Counter | Effect | Weakness |
|---|---|---|---|
| Kinetic impacts | Reactive plating | impact damage x0.4 | bolts x1.4 |
| Energy weapon use | Ablative coating | bolt damage x0.5 | impacts x1.4 |
| Overdrive approaches | Interception wall | drones mass ahead; an overdrive hit drains 25 energy | fewer volleys |
| Lateral evasion | Predictive fire | shots lead the probe | slower fire |

At most two are active. The pause menu shows what the network currently believes.

## Tuning

All balance values are in the block `T` at the top of `prototype/game.js`, upgrades in `UPS`,
counters in `COUNTERS`. In the browser console, `game.s` returns the current state.

## Findings for the architecture

1. **The initial flight values do not fit the encounter.** At 100 m/s², reaching the 1,000 m/s cruise
   speed takes 10 s and 5 km. The 10,000 m/s limit takes 100 s and 500 km. Overdrive has a speed limit
   but no acceleration; at 100 m/s², 50,000 m/s takes over 8 minutes. The whole encounter here is about
   6 km across. The prototype uses 700 m/s cruise and 2,400 m/s overdrive. The pause menu has a
   "Design doc speeds" switch to feel the original values; its 300 m/s² overdrive thrust is an assumption.
2. **Impacts and weapons compete for energy.** When auto-fire could drain the pool, overdrive never
   reached breach speed. Auto-fire now leaves half the pool untouched. The Unreal build needs a rule for this too.
3. **Zero damping is hard to fly on touch.** Flight assist is therefore the default and can be turned off.
   Whether the PC build wants an assist is open.

## Playtest status

Only scripted pilots have been measured, in a software-rendered headless browser:

- The shooting pilot cleared sector 1 in about 80 to 95 s.
- The ramming pilot, which never evades or changes tactic, lost in 35 to 45 s after the network countered it.

Not yet tested: frame rate on a real phone, how the controls feel, difficulty for a human. The 10 to 15 minute
encounter in the definition of done is not reached.

## Open decisions

- Flight values: larger encounter, or lower speeds?
- The `NV` class prefix and `NV-xxx` backlog IDs in `architecture.md` still come from the old name.
