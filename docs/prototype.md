# Browser prototype 0.6: Hespera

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
   wardens hold an **Aegis** over the taps: destroy wardens until two are left, or strike above 35,000 m/s.
5. **Core Ignition.** Read a core tap, dive its shaft, light the core, keep the shaft open, and get clear. See below.

Ways through: kill all four anchors; or kill some and breach the weakened shield at speed (26,300 m/s with two left); or evolve Deep
strike and go through an intact shield (37,300 m/s).

## Core Ignition

The first method from the guideline's planetary deletion arsenal, built end to end as architecture 3.3 asks: one small
definition and one state machine in `src/ignition.js`, numbers under `T.ign` in `src/rules.js`. There is no general
deletion framework; a second method should show what is worth sharing.

| Phase | What you do | What can go wrong |
|---|---|---|
| Unavailable, Analyzing | scan a core tap to read its shaft | an unread shaft is shut, at any speed |
| Prepared | strike it, once the shield and the Aegis allow it | too slow: you bounce off |
| Deploying | steer 21 to 30 km down through moving gates; holding Strike breaks a gate and costs energy | a closed gate throws you back |
| Sustaining | the seed grows for 36 to 58 seconds while cutting crews try to collapse the shaft; destroy the crews | the shaft collapses: 40% of the growth survives, that tap is gone, and later crews come sooner and cut faster |
| Irreversible | the planet feeds itself; 14 seconds to get beyond 120 km | too slow only costs you the bonus evolution point |
| Executing, Complete | the world burns from the inside out, then breaks apart | |

The three shafts are the trade-off:

| Tap | Shaft | Gates | Seed needs |
|---|---|---|---|
| 1 | short | 5 | 58 s |
| 2 | deep | 8 | 42 s |
| 3 | old, cracked: crews cut it 60% faster | 6 | 36 s |

Losing all three ends the run. While the probe is inside the planet, the battle outside holds still for it and containment
cannot end the run. The probe looks the same throughout; the method shows only in the world, the light and the sound.

## The strike

The probe has one weapon: itself. There is no gun and no overdrive button. `prototype/src/strike.js` plans the line and moves the probe;
what a hit does is still decided by the same impact, shield, Aegis and chain rules as before.

1. **Hold** (Strike, or the left mouse button). The battle slows to 3.5% for up to five seconds. Diamonds mark formations in reach (60 km).
2. **Sweep.** Every formation or structure the view crosses joins the line, up to six, nine with Parallel thought. The line is drawn as you
   go: white is free, amber costs energy (sappers, debris), a red cross means the strike ends there.
3. **Let go.** The probe runs the line with sharp turns, comes out the far side and glides on
   for about six kilometres while it sheds its speed. The ships it cut burn behind it. You can start the next strike during the glide.

Letting go without a target is a 12 km dash, plus the glide. One dash works even without energy, so there is always a way out. Each target costs 7 energy.

**Momentum.** The probe flies at 30,000 m/s, and that same speed sets the damage and the reading on screen. Ships barely slow it. A structure
takes a fifth to a third of its speed (`toll`), which counts for everything later on the line. If the ground or a closed shield is ahead, it
brakes harder. The sharp turns between targets are the one deliberate break with physics.

**The puzzle is the order.** Bulwarks only stop you head on, so come at them from another target. Sappers drain you unless a pulse sets them
off first. Ships cut on the way make the next hit faster, so the shield or the Aegis belongs at the end of the line.

## Powers

Evolutions used to change numbers. Now each technology domain has an ability that changes what you do. Four are **powers**: while time stands
still, tap one (or press 1 to 4) and it goes on the target you crossed last. Tap again to take it off. The code is in `prototype/src/powers.js`.

| Power | Domain | On a target | Price |
|---|---|---|---|
| Slip | Propulsion | pass through without touching: shield walls, mines and tethers do not exist, 25 containment drops off | 6 energy, no damage |
| Mass | Material | four times as heavy: about double the damage on a station, hits ships up to 1.1 km away on a pass | 14 energy, 65% of the speed on a station |
| Gravity well | Physics | a singularity drags every ship within 9 km together for 5.5 s, bends rounds, then crushes its core | 16 energy |
| Turn | Influence | the formation fights its own side for 30 s; its shield wall does not stop you | 12 energy, no kills |

**Recursion** (Cognition) is the fifth: cut four formations in one strike and the next strike's targets cost no energy. The probe starts with
one adaptation, so the first choice comes before the first fight. Turn replaces Subversion, which worked through the scanner.

They are meant to combine: a well gathers three fleets and the next strike goes through all of them; a slip puts you behind a wall that the
next target needs you to hit from there.

## Mass combat

Every formation is made of one kind of ship:

| Kind | Reads as | Answer |
|---|---|---|
| Dart | amber blade, fires volleys | anything |
| Bulwark | pale gold plate, tight walls | stops a strike head on; come from behind |
| Sapper | pulsing red cage, loose swarm that lunges at you | do not go through it; a pulse sets it off, and its neighbours with it |

Ships rammed within four seconds of each other build a **chain**, which raises the speed of the next hit by up to 30%. A formation is a
runway: rake it first, and the shield or the Aegis breaks at the end of it.

## Nerve

The guideline asks for a calm predator against mass panic. Every formation has nerve, from 1 to 0 (`prototype/src/nerve.js`, numbers under
`nerve` in `rules.js`). It falls with its own dead, with a strike it can see within 16 km, and with every structure that goes down. It comes
back slowly, and faster while the probe is nearly contained: seeing it held gives them hope.

| State | What they do | What it means for you |
|---|---|---|
| Steady | hold formation, fire volleys | |
| Shaken | loosen their ranks, fire single nervous shots, back away after each strike | harder to cut in one line, less dangerous |
| Broken: running | flee for about 26 seconds, then rally | no threat; do not waste a target on them |
| Broken: last run | turn round and blow themselves up around you: 14 containment | cut them down first, or be somewhere else |

Bulwarks have the most grit, darts the least. Whoever is still running when the last stand begins comes back for it, and half of those that
break from then on choose the last run. Cutting crews never break. `python tools/playtest.py nerve` checks these rules.

In 13 pilot runs 20 to 41% of all formations were shaken on average, 20 to 39 broke per run and 6 to 20 of those made a last run. It makes the
fight harder: containment caused averaged 127, against 72 in 14 runs without nerve, and the pilots won 12 of 13 instead of 14 of 14. Run times
stayed at 3 to 4.5 minutes. `vow` and `vowHold` are the numbers to lower if last runs prove too much for people.

## What changed from 0.3, and why

| Guideline | 0.3 | Now |
|---|---|---|
| Not a fragile fighter with a health bar (3) | hull bar | no hull. Hits drain **energy** and raise **containment**. You lose by being held, not shot down |
| Featureless droplet (3) | fins, light ring, exhaust | a mirror teardrop with no parts |
| Hundreds of contacts (4) | up to 32 interceptors | up to 2,560 ships in formations, all of them real and hittable |
| The probe is the projectile (4) | ramming one drone at a time | a strike runs through several formations; ships cut return a little energy |
| Defense network, not one boss (6) | station with four nodes | anchors, relays, Citadel, wardens, carriers, each with its own effect |
| Planet destruction (6) | station explodes | staged planetary breakup |
| Five domains that open new solutions (7) | three stat upgrades | ten abilities in five domains |

## Adaptive counters

| Observed | Counter | Effect | Opening |
|---|---|---|---|
| Kinetic impacts | Reactive plating | impacts x0.6, every ship hit costs energy | plated ships fire less |
| How you plan | Interdiction | 45% of the time to think | destroy any relay to end it |
| Long straight runs | Debris curtains | clouds in the straight lane | go around, slow down, or pulse |
| Evasion pattern | Pattern fire | shots include your current turn | slower fire |
| Approach direction | Massed flank | formations gather on your usual side | the other sides are open |

At most two are active. They learn only while one of their units is near enough to see you, pay for each counter, and withdraw one that
does not work. Destroying the Citadel makes them much slower to learn. Half of what they learned carries into the next run.

## Coverage of the architecture

| Section | In the prototype | Missing or simplified |
|---|---|---|
| 2.1 Movement | six axes, independent orientation, swept collision, substeps | flight assist on by default |
| 2.2 Energy | one pool for strikes, scan, pulse and snap; starvation when empty | |
| 2.3 Sensors | detection states, analysis marks weak points | |
| 3 Combat | impact energy from relative velocity, staged structural damage, weak points | |
| 3.3 Planetary deletion | Core Ignition, end to end | the other methods |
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
2. **Contact radius sells the mass battle.** At strike speed a ship-sized collision radius hit almost nothing. A 270 m shock front (420 m in a strike)
   takes dozens of ships in one pass through layered formations.
3. **Fast probe, slow enemy needs a tracking rule.** Guns that cannot turn fast enough lag behind, which also draws the tracer curtains.
4. **Formation logic is cheap.** 2,560 steered ships of mixed kinds cost 0.75 to 0.9 ms of CPU per frame in the test container.
5. **Structures need the shock radius too.** With a 14 m contact radius the probe slipped through thin lattices at full speed without a hit.
6. **Containment needs a speed limit.** Several holds at once took a pilot from free to lost in five seconds. It now climbs by at most 10 a
   second after a burst of 40. A breached shield also stays open to the probe; it used to seal behind it.
7. **Speeds:** 2,000 m/s cruise and 30,000 m/s strikes fit a 40 km planet with a 58 km ring. The planet is far smaller than a real one so
   that crossing its face takes seconds.

8. **One verb beats three buttons.** With a gun, an overdrive and aim assist, the best play was to hold a direction. Stopping time to draw a
   line keeps the probe fast and leaves the player something to think about.
9. **Show what will stop you before it does.** Shield walls felt random until the line marked them.

## Steering (flight assist on)

| Input | Effect |
|---|---|
| Quick flick on a touch screen | the view carries on briefly; the next touch stops it |
| Steering away from a target | the aim assist lets go |

The view banks with the turn, and in the outside view the droplet noses into it. Reduced motion turns both off. `tools/steer.js` measures
the response through real pointer and key events: `python tools/playtest.py steer`.

## Playtest status

Scripted pilots only, in a software-rendered headless browser, threat level 1. They aim much faster than a person:

- **siege** (relays, anchors, wardens, then Core Ignition): won all three latest runs in 3.5 to 4.5 minutes.
- **thumb** (siege through touch events on the Strike button): won all three in 3 to 5 minutes.
- **breach** (two anchors, through the shield, then Core Ignition, smashing the gates): won in about 5 minutes.
- **naive** (strikes the nearest thing head on, again and again): never won; contained in two of three runs, still flying after 3.5 minutes in one.

`playtest.py` also checks, through real touch events on a phone (upright and sideways) and a tablet, that every control can be reached and
does not overlap, that the stick and a second thumb work together, and that a cancelled touch does not strike. Between 30 and 144 fps,
flight may differ by 10 m (2.6 measured) and a strike by 200 m of about 18 km (62 measured).

**Not tested:** a human, a real phone or GPU, frame rate, how it sounds, and threat levels above 2. Difficulty for people is therefore a guess.

## Open decisions

- Is an encounter this short for a skilled pilot acceptable, or should the network need more steps? The target was 10 to 15 minutes.
- Flight assist strength on PC.
- The `NV` backlog prefix in `architecture.md` still comes from the old name.
