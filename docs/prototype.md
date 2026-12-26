# Browser prototype 0.4

**Purpose:** validate movement, combat, adaptation, mass battle and the planetary finale cheaply before the Unreal build. The prototype shares no code with Unreal; only tested rules, tuning and design findings carry over.

The authoritative creative direction is [the Game Guideline](game-guideline.md). The prototype is deliberately smaller than that vision.

## The encounter

1. **Approach** from 38 km. Scanning the planet decodes enemy traffic and maps the defense network.
2. **Picket line.** Three wings and a squadron. Break them or fly past.
3. **Defense network.** Four installations, each screened by a wing. The station shield falls when both of its feeds are gone, or opens for a while when it is breached in overdrive.
4. **Station.** Ring batteries, a lance, and a core that comes apart in stages.
5. **The world is open.** Nothing left can stop the probe. It dives, the planet breaks up, the droplet flies on.

| Installation | When it is destroyed |
|---|---|
| Tracking array | every gun follows at half the angular speed |
| Command relay | no more adaptation, active counters end, wings stop closing spheres |
| Power plant | no lance, batteries fire at half rate, shield breach drops from 5,500 to 3,600 m/s and lasts twice as long |
| Shield emitter | same effect on the shield |

## The asymmetry

| | Probe | Civilization |
|---|---|---|
| Speed | 1,600 m/s cruise, 9,000 m/s overdrive | wings 420 m/s, interceptors 380 m/s, carriers 150 m/s |
| Mass | 2 t | 900 m carriers, a 3.7 km station, up to 840 craft in wings |
| Weapon | its own momentum: 0.6 t of TNT at cruise, 19 t in overdrive | numbers, coordination, prediction |

**No health.** Hits drain energy and slow the probe. Only without energy do hits and containment fields build up *containment*; at 100% the probe is held and the run ends. Containment falls again once pressure stops.

**They cannot chase, so they predict and enclose.** Wings stand between the probe and what they guard. If it lingers, a wing closes a sphere around it and after 5 s projects a containment field. Ways out: overdrive, a gravity pulse, or destroying the wing's command craft, which breaks the formation.

**Their guns are fast, turning them is not.** A gun follows only a limited angular speed. Flying straight at it is what gets the probe hit; crossing close is safe.

## Current coverage

| System | Implemented | Simplified / missing |
|---|---|---|
| Movement | Six axes, independent orientation and velocity, three flight modes, swept collision and substeps | Flight assist is enabled by default |
| Energy | One pool for thrust, overdrive, weapon, scan and pulse; overload when empty | |
| Sensors | Unknown, Detected, Identified, Analyzed; aiming lines; count of guns tracking the probe; intercepted traffic | Formation intelligence |
| Combat | Relative-velocity impacts in tonnes of TNT, pass-through above 2,500 m/s, a wake that cuts lanes through formations, shockwave, staged station damage | Physical breakup is authored |
| Simulation tiers | Near: single interceptors, batteries, carriers, missiles. Mid: wings of 60 with one brain, slots and shapes, instanced | Far tier; members are not promoted to full units |
| Enemy intelligence | Five observations with confidence and decay, budget, deployment time, a weakness per counter, failed counters are withdrawn | Observations have no source |
| Evolution | Three resources, three upgrades | Physics and Influence domains; upgrades that open new tactics |
| Finale | Dive, impact, shock front, fractures, breakup | One planet, one doctrine |
| Persistence | Versioned save; 0.2 saves are converted | Campaign consequences |

## Adaptive counters

| Observed behavior | Counter | Effect | Weakness |
|---|---|---|---|
| Kinetic impacts | Reactive plating | Impacts x0.5, large targets deflect the probe | Bolts x1.6 |
| Energy weapon use | Ablative coating | Bolts x0.45 | Impacts x1.35 |
| Overdrive runs | Debris curtains | Clouds in the lane; loss grows with speed squared | Go around, go slow, or pulse |
| Evasion pattern | Pattern fire | Shots include the probe's current turn | Slower fire |
| Approach direction | Massed flank | Free wings gather on the usual side | Other sides are open |

At most two are active. A counter that does not hurt the probe within 50 s while the habit continues is withdrawn.

## Tuning

Balance is in `T` at the top of `prototype/game.js`, installations in `ROLES`, formations in `SHAPES`, upgrades in `UPS`, counters in `COUNTERS`, traffic in `LINES`. In the browser console, `game.s` returns the current state.

## Findings for the full game

1. **Speed asymmetry works at about 100 km.** 9,000 m/s is playable when the thrust is high enough to reach most of it in about 1.5 s, targets are hundreds of metres wide, and aim is assisted during overdrive.
2. **A fast probe needs an angular tracking limit on guns.** Without one, speed alone gives no protection. The architecture has no such rule yet.
3. **Energy can replace health.** It turns every hit into lost initiative and keeps the probe near-indestructible. Being held is the only way to lose.
4. **Mass is cheap at wing level.** Up to 840 craft are 14 instanced draws plus lights. The cost to watch is collision against members, so only wings near the probe are tested.
5. **The signature ram must stay viable.** Auto-fire leaves half the energy untouched, and ramming clears a world far faster than shooting.
6. **Command craft make a swarm readable.** One marked target per wing gives the player something to decide.

## Playtest status

Only scripted pilots have been measured, in a software-rendered headless browser, first world, no upgrades, four runs each:

- **ram** (overdrive dives, withdraws to recharge): destroyed the planet 4 of 4 times in 2:15 to 4:10, with 230 to 370 craft destroyed.
- **shoot** (weaves at cruise speed): 4 of 4 times in 6:50 to 7:55.
- **naive** (parks at the first target): contained every time within 26 s.

Not yet tested: a human player, frame rate on a real phone, difficulty beyond the first worlds. The 10–15 minute target is not reached.

## Open decisions

- Is losing by containment the right failure, or should a world only ever be delayed, never lost?
- A second world with a different doctrine and layout is the next real test of variety.
- PC flight assist settings need human playtesting.
