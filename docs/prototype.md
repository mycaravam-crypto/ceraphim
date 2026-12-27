# Browser prototype: Hespera

A playable vertical slice of [the game guideline](game-guideline.md): one world, one defense doctrine, a visible mass battle, an enemy
that learns and fears, and the destruction of the planet. The Unreal version will share no code with it. What carries over is rules,
tuning and findings.

- [The idea](#the-idea)
- [The encounter](#the-encounter)
- [The probe](#the-probe): strike, powers, evolution, energy and containment
- [The Compact](#the-compact): ships, counters, nerve
- [Core Ignition](#core-ignition)
- [Findings for the full game](#findings-for-the-full-game)
- [Testing](#testing)
- [Gaps and open decisions](#gaps-and-open-decisions)

All numbers below are in `prototype/src/rules.js`, together with every line of text.

## The idea

**Nothing they fly can catch the probe, so the fight is about prediction, not pursuit.**

| | Probe | Civilization |
|---|---|---|
| Mass | 2 t, alone | up to 2,560 ships and a ring around the planet |
| Speed | 2,000 m/s flying, 30,000 m/s in a strike | ships about 1,100 m/s |
| Weapon | its own momentum: 215 t of TNT in a strike | coordination, numbers, sacrifice |
| Weakness | short on energy; can be held | slow to turn, slow to learn, afraid |

Four rules follow:

1. **They do not chase.** They take positions, close shells and fill lanes.
2. **You lose by being held, not by being shot down.** There is no hull bar.
3. **They learn habits, not skill.** Each counter answers one habit and opens something else.
4. **They are people.** Their radio traffic shows them misreading, understanding and fearing you.

Deliberately unreal: surviving your own impacts, sharp turns at strike speed, sound in space, a planet of 40 km radius.

## The encounter

The Compact defends Hespera with the Lattice: no unit fights alone.

1. **Arrival.** They log you as debris. Scanning the planet decodes their traffic and shows the core taps.
2. **Interception.** A vanguard moves across your lane.
3. **The Lattice.** Take it apart in any order:

   | Target | What it does |
   |---|---|
   | 4 shield anchors | hold the planetary shield |
   | 3 command relays | coordinate the formations around them and feed the anchors; any two feed the Citadel. A fed target takes 45% damage |
   | Citadel | aims the lance and runs their learning |
   | Wardens | hold you with tethers |
   | Carriers | launch reinforcements |

4. **Last stand.** Once the shield is down or breached, the rest of the fleet masses over a core tap. Wardens hold a dome over the taps,
   the Aegis, until only two are left or you strike it above 35,000 m/s.
5. **Core Ignition.** Dive a shaft, light the core, defend it, get clear.

**The shield can be breached at speed** instead of taken down: 23,300 m/s with one anchor left, 26,300 with two, 32,000 with three, 37,300
intact. The last two need speed from a chain or from Deep strike.

## The probe

### Strike

There is no gun. The probe is the projectile (`strike.js`).

1. **Hold.** The battle slows to 3.5% for up to five seconds. Diamonds mark formations within 60 km.
2. **Sweep.** Whatever the view crosses joins the line, up to six targets, nine with Parallel thought. White is free, amber costs energy, a
   red cross is where you would be stopped.
3. **Let go.** The probe runs the line, comes out the far side and glides on for about six kilometres. The next strike can start then.

Letting go without a target is a 12 km dash. One dash works even without energy, so there is always a way out.

**The puzzle is the order of targets:**

- Bulwark walls stop you head on. Come at them from behind, by way of another target.
- Ships hit within four seconds of each other build a **chain**, worth up to 30% more speed. Put the shield or the Aegis last.
- Structures take 5% (warden) to 30% (Citadel) of your speed for the rest of the line. Ships take almost none.
- The same speed drives flight, damage and the reading on screen.

### Powers

Four abilities go on the target you crossed last, while time stands still (`powers.js`).

| Power | On the target | Price on top of the target's 7 energy |
|---|---|---|
| Slip | pass through without touching it, walls and mines included; breaks tethers, takes 25 off containment | 6, no damage |
| Mass | about double damage on a station; hits ships up to 1.1 km away | 14, and 65% of your speed on a station |
| Gravity well | drags every ship within 9 km together for 5.5 s, then crushes the core | 16 |
| Turn | the formation fights its own side for 30 s | 12, no kills |

They combine: a well gathers three fleets, and the next strike goes through all of them.

### Evolution

A tree of 185 nodes grows outward from the probe (`tree.js`, drawn by `treeview.js`). You can take any node that touches one you own; each
costs one point. Tapping a distant node shows the shortest way to it and takes the whole path at once.

**It is larger than you can afford.** You start with three points and a full run pays up to 28: anchors and relays give two, the Citadel four,
wardens and carriers one, a clean escape two. One world buys about a sixth of the tree: a keystone, the large nodes around it and a start
somewhere else.

- **140 small nodes are passive** and are the road to the rest. Each group strengthens the large node it leads to.
- **35 large nodes change what you do.** Powers in bold.
- **10 keystones at the rim shape a whole build.** Each has a price, and each domain has two that close each other.

| Domain | 3 points | 4 points | 7 points | Keystones, 10 points |
|---|---|---|---|---|
| Propulsion | **Slip**, Vector snap | Gathering speed | Cold return, Clean exit, Deep strike | Ghost line or Free fall |
| Material | **Mass**, Momentum transfer | Through the heart | Spall, Devour, Strong-force skin | Neutron body or Single point |
| Physics | **Gravity well**, Gravity wake | Tidal force | Aftershock, Shock front, Singular pulse | Open wound or Standing field |
| Cognition | Recursion, Parallel thought | Pattern match | Tempo, Stillness, Structural insight | Instinct or Endless thought |
| Influence | **Turn**, Dread | Inside voice | Contagion, Feast of fear, False echo | Puppeteer or Terror |

Five more large nodes sit on the borders and reward a mix: Bow wave (Propulsion and Material), Hunger (Material and Physics), Decaying orbit
(Physics and Cognition), False orders (Cognition and Influence), Ghost story (Influence and Propulsion).

| Keystone | You gain | You pay |
|---|---|---|
| Ghost line | free Slip on every target but the last, which is hit 40% harder for each one passed | Slip no longer loosens containment |
| Free fall | three times the flying speed; flying alone cuts ships and stations | half the time to think |
| Neutron body | free Mass on every target | 20% strike speed, half the flying speed |
| Single point | three times the force on a structure, relays do not protect it | one target per strike |
| Open wound | a dash leaves a gravity well behind | half the strike range |
| Standing field | free pulse, twice as often | targets cost double |
| Instinct | targets cost a third | thinking hardly slows the battle |
| Endless thought | no time limit while thinking | 4 energy a second |
| Puppeteer | every formation on the line is turned, free | 40% softer on structures, shorter turns |
| Terror | strikes are seen twice as far and frighten 2.5 times as much | those who break turn on you twice as often |

Some builds that fit one or two worlds: *ghost assassin* (Ghost line, Gathering speed, Ghost story), *singularity* (Open wound, Tidal force,
Aftershock, Decaying orbit), *whisperer* (Puppeteer, Inside voice, Contagion), *wrecking ball* (Neutron body, Spall, Devour).

Neighbouring domains also touch close to the probe, so a specialist can cross over. All points can be taken back at any time, free of charge.
The tree carries over from run to run. Older saves get everything they spent back.

### Energy and containment

One pool of 100 energy pays for strikes, powers, scans and pulses, and refills by 13 a second. Tethers, shells, rounds, debris and the lance
raise **containment**. At 100 the probe is held and the run ends. It climbs by at most 10 a second after a first burst, and falls again once
nothing holds you.

## The Compact

### Ships

| Kind | Looks like | Answer |
|---|---|---|
| Dart | amber blade, fires volleys | anything |
| Bulwark | pale gold plate in tight walls | from behind, Slip or Turn |
| Sapper | pulsing red cage that lunges at you | a pulse sets it off, and its neighbours with it |

### Counters

They learn only while a unit is near enough to see you, pay for each counter, keep at most two active, and withdraw one that does not work.

| Habit | Counter | Effect | Opening |
|---|---|---|---|
| Hitting ships | Reactive plating | impacts x0.6, each ship costs energy | plated ships fire less |
| Long lines | Interdiction | 45% of the time to think | destroy any relay to end it |
| Straight runs | Debris curtains | clouds in your lane | go around, or pulse |
| Weaving | Pattern fire | shots lead your turns | slower fire |
| Same direction | Massed flank | formations gather there | the other sides are open |

Without the Citadel they learn much more slowly. Half of what they learned carries into the next run.

### Nerve

Formations are afraid of you (`nerve.js`). Nerve falls with their own dead, with strikes seen within 16 km and with every structure lost. It
recovers slowly, and faster while you are nearly contained.

| State | What they do |
|---|---|
| Steady | hold formation, fire volleys |
| Shaken | loosen, fire single shots, back away after each strike |
| Broken, running | flee for about 26 seconds, then rally |
| Broken, last run | turn round and blow themselves up around you for 14 containment. Cut them down first |

Whoever is still running when the last stand begins comes back for it. From then on, half of those that break choose the last run.

## Core Ignition

The first planetary deletion method of the guideline, built end to end in `ignition.js`. There is no general framework: a second method
should show what is worth sharing.

| Phase | What you do | What can go wrong |
|---|---|---|
| Analyze | scan a core tap | an unread shaft stays shut |
| Enter | strike it at 21,000 m/s or more, once shield and Aegis allow it | too slow: you bounce off |
| Dive | steer down through moving gates; holding Strike breaks them for energy | a closed gate throws you back |
| Defend | destroy the cutting crews while the seed grows | the shaft collapses; 40% of the growth survives, later crews are faster |
| Escape | get beyond 120 km within 14 seconds | too slow costs only two bonus points |

| Shaft | Depth | Gates | Seed needs |
|---|---|---|---|
| 1, short | 21 km | 5 | 58 s |
| 2, deep | 30 km | 8 | 42 s |
| 3, old and cracked: crews cut it 60% faster | 25 km | 6 | 36 s |

Losing all three ends the run. Inside the planet the battle outside waits, and containment cannot end the run.

## Findings for the full game

**Fantasy**

1. **Containment replaces the hull bar.** It keeps tension without making the probe fragile, and gives tethers, shells, the lance and
   debris one shared meaning. It needs a speed limit: without one, pilots went from free to lost in five seconds.
2. **One verb beats three buttons.** With a gun, an overdrive and aim assist, the best play was to hold a direction. Stopping time to draw a
   line keeps the probe fast and leaves the player something to think about.
3. **Momentum has to be seen.** When the probe stopped dead behind its target, it read as hitting a wall. Gliding on fixed that.
4. **Evolutions should be decisions.** Most of the first ten only changed numbers or worked in the background. Powers placed on a target
   are choices. So are keystones: a gain with a price, and one that closes another.

**Readability**

5. **Show what will stop you before it does.** The line marks walls, costs and lost speed in advance.
6. **Fast probe, slow enemy needs a tracking rule.** Guns that cannot turn fast enough lag behind, which also draws the tracer curtains.

**Engineering**

7. **Collision needs a shock front, not a ship-sized radius.** At strike speed a small radius hit almost nothing. 420 m takes dozens of ships
   in one pass. Hollow structures need a wider one still, or the probe slips through their middle.
8. **Formation logic is cheap.** 2,560 steered ships cost under 1 ms of CPU per frame in the test container.
9. **Test the rule, not only the win.** Shield walls did nothing for several versions while every pilot kept winning.

## Testing

`python tools/playtest.py` runs every job, or only those you name.

| Job | Checks |
|---|---|
| `siege` | relays, anchors, wardens, core: must win |
| `breach` | two anchors, through the shield, smash the gates: must win |
| `thumb` | siege through touch events: must win |
| `deep` | siege with powers: must win |
| `naive` | strikes the nearest thing head on: must not win |
| `phone`, `sideways`, `tablet` | every control can be reached, two thumbs work, a cancelled touch does not strike |
| `fps` | flight within 10 m and strikes within 200 m between 30 and 144 fps |
| `steer` | look speed does not depend on the screen; aim assist lets go |
| `tree` | every node can be reached, every passive changes a rule, keystones close each other, taking all back restores the rules |
| `builds` | the new large nodes, each in a small staged fight: does it do what its text says? |
| `nerve` | who gets frightened, runs, returns and makes a last run |

On 27 December 2026 all of them passed. The planning pilots won in 3 to 4 minutes; naive was still flying when its run was stopped. Pilots aim much faster
than a person.

In the browser console, `game.s` returns the current state.

## Gaps and open decisions

**Never tested:** a person playing, a real phone or graphics card, sound, and threat levels above 2. Difficulty is therefore a guess.

**Missing from the guideline:** other worlds and doctrines, the other nine deletion methods, counters that answer the powers.

**Simplified against the [architecture](architecture.md):** one simulation tier for all ships, no power or logistics layer in the defense
network, one evolution currency instead of three, and observations shared by the whole network at once.

**To decide:**

- Is an encounter this short acceptable? The target was 10 to 15 minutes.
- Are last runs too harsh for people? Lower `vow` and `vowHold` if so.
- Are the keystones equally good? Scripted pilots won with each of them, but they do not play to a build's strengths. With Free fall
  and Hunger together they often run short of energy and forget to scan a shaft.
- How strong should flight assist be on PC?
