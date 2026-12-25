# Browser prototype 0.3

Tests the design in `concept.md` and `architecture.md` before it is built in Unreal. It shares no code with the
Unreal project. What carries over is rules and tuning values.

## The encounter

1. **Approach** from 38 km. Scanning the planet decodes enemy traffic and shows what feeds the shield.
2. **Picket line.** Two squadrons. Break them or fly past.
3. **Shield.** Destroy four nodes, about 12 km out, or hit the shield in overdrive above 5,500 m/s. A breach costs
   hull and lasts 20 s. Two frigates with missiles arrive once two nodes are gone or the shield is breached.
4. **Station.** Six ring batteries, a lance, and a core that comes apart in stages.

Sectors repeat with more squadrons, tougher structures and a network that remembers half of what it learned.

## Coverage of the architecture

| Section | In the prototype | Missing or simplified |
|---|---|---|
| 2.1 Movement | six axes, independent orientation, three flight modes, swept collision, substeps | flight assist on by default |
| 2.2 Energy | one pool for thrust, overdrive (3x), weapon, scan, pulse; Overload when empty | |
| 2.2 Abilities | gravity pulse: throws rounds, missiles, debris and small craft away | other active defenses |
| 2.3 Sensors | four detection states, analysis exposes weak points, count of guns tracking you, aiming lines | |
| 2.4 Combat | impact energy from relative velocity, structure in t of TNT, probe passes through above 2,500 m/s, shockwave, bolts, staged damage, parts break off | |
| 3 Intelligence | five observations with confidence and decay, budget, deployment time, a weakness per counter, failed counters are withdrawn | observations are global, not per unit |
| 4 Evolution | three resources, three upgrades, one prerequisite | other domains |
| 5 Encounter | stages, squadrons, 20 to 28 interceptors at the start and more later, frigates | |
| 6 Presentation | first-person sensor view, velocity vector, no enemy health bars, intercepted traffic | |
| 7 Persistence | versioned save, 0.2 saves are converted | |

## Counters

| Observed | Counter | Effect | Opening |
|---|---|---|---|
| Kinetic impacts | Reactive plating | impacts x0.5; large targets make the probe bounce | bolts x1.6 |
| Energy weapon | Ablative coating | bolts x0.45 | impacts x1.35 |
| Overdrive runs | Debris curtains | clouds in the lane, harm grows with speed squared | go around, go slow, or pulse |
| Evasion pattern | Pattern fire | shots include your current turn | slower fire |
| Approach direction | Massed flank | squadrons gather on your usual side | the other sides are open |

At most two are active. A counter that does not hurt the player within 50 s while the habit continues is withdrawn.

## Tuning

Balance is in the block `T` at the top of `prototype/game.js`, upgrades in `UPS`, counters in `COUNTERS`, traffic in
`LINES`. In the browser console, `game.s` returns the current state.

## Findings for the architecture

1. **Speeds need a bigger encounter and far more thrust.** The arena grew from 6 km to about 100 km across, and
   overdrive near 10,000 m/s now works. The initial 100 m/s² does not: it needs 100 s and 500 km to reach the
   10,000 m/s limit. The prototype reaches most of its 9,000 m/s in about 1.5 s. The 50,000 m/s limit would cross
   this arena in 2 s. Suggested change: drop the 100 m/s² value, cap overdrive near 10,000 m/s for encounters and
   keep higher speeds for travel between them.
2. **Fast probe, slow enemy needs a tracking rule.** Without an angular limit on guns, speed alone does not protect.
   The architecture has no such rule yet.
3. **Impacts and weapons compete for energy.** Auto-fire leaves half the pool untouched.
4. **Impacts must clearly beat bolts.** In scripted runs, ramming clears a sector in about half the time or less,
   at higher risk.

## Playtest status

Scripted pilots only, in a software-rendered headless browser, sector 1, no upgrades:

- **ram** (overdrive dives, withdraws to recharge): cleared 4 of 6 runs with the current values, in about 3 to 4.5 minutes.
- **shoot** (weaves at cruise speed, never rams): cleared both runs, in about 8 to 9.5 minutes, before the final
  damage values, which are slightly lower.
- **naive** (flies straight in): lost within 30 s.

Not tested: a human, a real phone, frame rate, sectors beyond the first two. The 10 to 15 minute encounter in the definition of
done is not reached.

## Open decisions

- Adopt finding 1 and rewrite the tuning table in `architecture.md`?
- The `NV` class prefix and `NV-xxx` backlog IDs still come from the old name.
