# Browser prototype: Hespera

A playable vertical slice of [the game guideline](game-guideline.md): one world, one defense doctrine, a visible mass battle, an enemy
that learns and fears, and the destruction of the planet. The Unreal version will share no code with it. What carries over is rules,
tuning and findings.

- [The idea](#the-idea)
- [The encounter](#the-encounter)
- [The probe](#the-probe): strike, powers, evolution, energy and containment
- [The Compact](#the-compact): ships, network, counters, nerve, survival, emergency
- [Core Ignition](#core-ignition)
- [Trial: the Axiom](#trial-the-axiom)
- [The foil](#the-foil)
- [What the player is told](#what-the-player-is-told)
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

1. **Arrival.** They log you as debris, and until you act you fall like it. Three unarmed survey flights come out to look; the first ring forms
   round your path. Scanning the planet decodes their traffic and shows the core taps. Your first strike shows them what you are. Do nothing
   and they find out after about 27 seconds. From threat level 2 on they know you, and the flights are armed.
2. **Interception.** A vanguard moves across your lane, with the picket squadron behind it.
3. **The Lattice.** Take it apart in any order:

   | Target | What it does |
   |---|---|
   | 4 shield anchors | hold the planetary shield |
   | 3 command relays | link the formations around them to the [network](#network) and feed the anchors; any two feed the Citadel. A fed target takes 45% damage |
   | Citadel | aims the lance and runs their learning |
   | Wardens | hold you with tethers |
   | Carriers | launch reinforcements, link and refit formations near them |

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
wardens, carriers and whole squadrons one, a clean escape two. One world buys about a sixth of the tree: a keystone, the large nodes around it and a start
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
| Standing field | free pulse, twice as often | targets cost double, breaking a ship with the pulse still costs 24 |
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

### Navy

Few large warships and many small fighters (`navy.js`, numbers in `T.navy`). Five squadrons, 8 destroyers and 12 corvettes in all:

| Squadron | Ships | Job |
|---|---|---|
| Picket | 2 destroyers, 4 corvettes | the outer line, across the way in. Falls back to the anchors once half of it is gone; one corvette stays behind as rear guard |
| Home, two of them | 2 destroyers, 2 corvettes | move on interior lines to whichever anchor, later core tap, is under threat |
| Carrier escort, two of them | 1 destroyer, 2 corvettes | arrive with the carriers. The destroyer stands between carrier and probe, the corvettes cover its sides |

- **Battle line.** They show you their side, so every gun bears. From the side a strike only cripples a destroyer. Along the line, bow to stern,
  it finds the reactor in every one of them. A scanned destroyer, or one hit with Mass, dies from any side. Corvettes always die.
- **Salvo.** The destroyers of a squadron charge together and fire together; hit one while they charge and the salvo is off.
- **Open order.** After destroyers have been raked, squadrons that still hear orders widen and stagger the line. Then they no longer fire jointly.
- **Reactors** take whoever is alongside. Corvettes stand by crippled ships, which puts two in one blast.
- **Carriers** keep their distance when you come close, and each has a fighter wing over it from the alarm on.
- **Cut off** squadrons get no new post, do not open the line and fire one ship at a time.
- **Carriers** take three strikes from the side, two if scanned or hit with Mass, one along the length. Once two thirds are gone the flight
  deck is dead: no launches, no refits, no sailing. A lost carrier breaks up from one end to the other.
- **Damage stays** for the whole battle. The hull shader cuts a ragged tunnel from the plate the probe entered by to the plate it left by, up to
  four per ship. Its edges glow and cool, fire and gas come out, lights around it are dead. Crippled ships go dark, lean over and lose parts.
- **A pulse** breaks the nearest big ship with a hole in it, if the wave reaches the hull. Only one per pulse, and only the real pulse: Shock front's
  free one is too weak. After a strike that a big ship survives, the probe stops dead beside it, so the pulse can follow at once. Rounds it throws back hit warships too; enough of them cripple one.
- **A hit** starts at the plate and lasts the same moment for every hull, however thick, and each ship in a strike sounds deeper than the last. They go up only once the probe is
  through, in the order it hit them, while a camera beside the line watches. Any look input ends that shot. Every hull gives energy and speed.

## Network

A formation is **linked** while the relay of its region lives, or within 14 km of any living relay, carrier or the Citadel (`network.js`).
Destroying a relay cuts its formations off:

| | Linked | Cut off |
|---|---|---|
| Where you are | shared: relays see 70 km, the Citadel 95 km, everyone else 26 km, nobody through the planet | only what it sees itself, otherwise the last place it was told |
| Report what you do | at once | kept to itself until it is linked again |
| Use countermeasures | yes | no, and they do not pay for them either |
| Orders | sent at you from 13 km, close shells, mass on a flank | defend themselves within 8 km, two at a time; the rest is in [Survival](#survival) |
| Last stand | called at once, over the tap you threaten | 20 seconds later, when they have seen the shield fall, over the tap nearest to them |

When the last relay falls, every countermeasure ends and they learn nothing more. Carriers and the Citadel can still give orders.

### Counters

They learn only while a unit that can report is near enough to see you, pay for each counter, keep at most two active, and withdraw one that does not work.

| Habit | Counter | Effect | Opening |
|---|---|---|---|
| Hitting ships | Reactive plating | impacts x0.6, each ship costs energy | plated ships fire less |
| Long lines | Interdiction | 45% of the time to think | destroy any relay to end it; needs a living relay |
| Straight runs | Debris curtains | clouds in your lane | go around, or pulse |
| Weaving | Pattern fire | shots lead your turns | slower fire |
| Same direction | Massed flank | formations gather there | the other sides are open |

Your powers get an answer too, but only after two uses in the same run that somebody could report. All four reach linked formations or fed
stations only, so cutting a relay is always a way out. While you plan, the power's name on the line says whether the target has the answer.

| Power | Counter | Effect | Opening |
|---|---|---|---|
| Slip | Catch nets | slipping through a formation adds 8 containment instead of taking 25 off; it still gets you through | no closing shells; stations have no nets |
| Mass | Shock bracing | a station fed by a relay takes half | the relay takes the other half, up to 55% of its strength |
| Gravity well | Open order | ships resist the pull; about 40% as many are crushed | shield walls have gaps, go straight through |
| Turn | Challenge codes | a turned formation lasts 40% of its time | everyone checks first and fires a third less |

They announce every counter on the radio seven seconds before it works.

Without the Citadel they learn much more slowly, and without any relay not at all. Half of what they learned carries into the next run.

### Nerve

Formations are afraid of you (`nerve.js`). Nerve falls with their own dead, with strikes seen within 16 km and with every structure lost. It
recovers slowly, and faster while you are nearly contained.

| State | What they do |
|---|---|
| Steady | hold formation, fire volleys |
| Shaken | loosen, fire single shots, back away after each strike |
| Broken, running | flee for about 26 seconds, then rally. With nobody in command nearby they stay shaken |
| Broken, last run | turn round and blow themselves up around you for 14 containment. Cut them down first. Two at most at once, and only at a probe they can see |

Whoever is still running when the last stand begins comes back for it. From then on, half of those that break choose the last run.

### Survival

One plan per formation, decided every 0.7 s (`survival.js`).

| Plan | When | What it does |
|---|---|---|
| Protect | cut off, steady, over half its ships, its structure still stands | stays with it. In the last stand it covers the core tap nearest to itself |
| Regroup | cut off with nothing to guard, or too weak | makes for the nearest relay, carrier or Citadel and fights under it |
| Refit | linked, 35% of its ships left | falls back to a carrier, which fills it up instead of launching a new formation |
| Evacuate | the planet is lost: seed planted, or shield, relays and Citadel all gone | two frightened formations leave with each carrier |

Carriers follow the same logic: they reinforce, go to meet ships that regroup on them (and launch nothing meanwhile), and finally evacuate.

### Emergency

The marks above the small network picture. Each step follows from an event and never goes back.

| Level | Event |
|---|---|
| 1 Unknown contact | they track you |
| 2 Hostile | you destroyed a ship or passed the pickets |
| 3 Under attack | a relay, anchor or the Citadel is hit, or the shield breached |
| 4 Command lost | the Citadel or the last relay is gone |
| 5 Planet lost | the shield no longer protects it |

Whoever is dead does not talk on the radio. Someone else says it, or nobody.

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

## Trial: the Axiom

A second civilization ([#11](https://github.com/mycaravam-crypto/ceraphim/issues/11)), as a separate short encounter behind its own button. It pays no points and changes nothing for Hespera.
Code: `axiom.js`, numbers: `T.axiom`. It is a slice to find out whether the rule is fun, not a second world yet.

**Why this one.** Hespera asks *what* to hit. The next civilization should change something else.

| Archetype | What the player would learn | Contrast with Hespera | Cost |
|---|---|---|---|
| Chorus | cut the links | low: relays and cut off formations already do this | low |
| Remnant | do not repeat yourself | low: the counters already do this | medium |
| Bloom | mind what you leave behind | high | high: growth, wreckage and new bodies |
| **Axiom** | **the order of the line is the weapon** | high: force does not help | low: a few large bodies and flat planes |

**The rule.** Corners hang round a heart, planes stand between them. A plane turns the probe away at any speed, and stands only while all
its corners do. Break a corner and its planes go at once, also for the rest of the same strike. So: a corner first, then what lies behind it. A line is judged
once, when you let go, and flown as it was drawn, although the figure keeps turning. Corners it runs into on the way break and count too.

- **Tells.** While planning, a blocked target is red and the reason is named. A new plane flickers until it holds. Corners visibly grow back.
- **Its strength.** What is left closes a new figure after about 4 seconds, and lost corners return. Inside a closed figure containment rises.
- **Its weakness.** It has no weapon, and every plane depends on things you can break, from outside or from inside.
- **Escalation.** The heart takes three wounds. After each of the first two it restates itself: 6 corners; 8 with 4 within; 12 with 6 within.
- **The end.** After the third, its world is open to [the foil](#the-foil).

| Power | Here |
|---|---|
| Slip | through a plane, breaking nothing: you are inside and the figure is whole |
| Mass | throws the corner into its neighbour: two gone |
| Well | while it lasts, nothing closes and nothing grows back |
| Turn | the corner stands but holds no plane for 20 seconds |

All four powers are available in the trial. Known gaps: it has no voice of its own, and its world is Hespera's planet without the defenses.

## The foil

The second planetary deletion method, the *Dual Vector Foil* of *Death's End*: not a blade, but a plane in which space has one dimension less.
What touches it is drawn in, every layer of it, and the plane grows by what it takes. Code: `axiom.js` for the rule, `flat.js` for the picture,
numbers: `T.axiom.world`. It turns the Axiom's rule round: until now planes hung from its corners, now you hang your own.

| Of every method | Here |
|---|---|
| Prerequisite | the heart of the Axiom is broken |
| Setup | twelve corners stand round the world. Three struck in one straight line hang a plane through it |
| Tell | while planning, the plane is shown: blue runs through the world, red misses it |
| Counterplay | containment rises while it hangs, and it lets go after 14 seconds, but needs 24 to wake. Strike one of its corners to keep it |
| Point of no return | it wakes |
| Escape | it pulls everything towards it, harder each second. Get 60 km above or below it. A corner that stands off the plane is the fastest way |
| Consequence | no fire. The world sinks into the plane from both sides and ends as one picture: core, mantle, crust, ground, and sea and air as ice |
| Trade-off | no shaft and no seed to defend, but you start inside the danger. Caught: the world is gone, and so are you |

Each corner past three in one strike holds the plane 5 seconds longer; all six of a ring outlast the wait. Turn on a corner doubles the time.
The corners are those of a cuboctahedron, where going straight on always leads round the middle of the world and turning never does, so the player
needs no geometry, only a straight sweep.

In the books nothing ever stops the foil. Here the picture stops growing at 4.6 planet radii, so that it can be seen whole.

**The Cut** (`cut.js`) came first, from an older description of the foil in the guideline: two planes part the world into four pieces with smooth faces.
It works and is tested, but no civilization uses it yet.

## What the player is told

- **One verb first.** The start screen teaches hold, sweep, let go. All other controls are in the pause menu.
- **Three steps.** Shield, Aegis and Core stand above the objective, each with a line that fills.
- **One next target.** The objective and the marked contact are always the same thing: the relay while it feeds the anchor, then the anchor.
- **One button.** Scan, Pulse or Strike lights up when it is what helps now: something to read, a tether or a shell, the first formation.
- **The line explains itself.** While you plan, the words under the eye say what the line ends on or why it is stopped, and its price. The bright
  part of the energy arc is what would be left.
- **In the Axiom, the next strike is drawn.** Its rule is new, so words were not enough. The targets carry numbers to sweep over in order, a dot shows
  the sweep, arrows lead to what is out of view, and one sentence says what to do now. Its planes are called walls on screen.
  A test pilot that only follows the numbers must win.
- **So is Hespera** (`way.js`), on the first threat level, from the fall to the escape. It picks easy formations, leads round the planet, and says
  when to scan, pulse, wait or get out. In the shaft the marker sits in the next opening. The `led` test does only what the screen says and must win.
- **Scan reads the shaft first** once a shaft is what is needed, even with ships in front of it.
- **A way into the tree.** With nothing picked it offers the four powers. It also opens from the pause menu and from the results, where most
  points are earned.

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
   Drawing is what costs. Formations more than 30 km from the probe are steered 15 times a second and coast in between.
9. **Test the rule, not only the win.** Shield walls did nothing for several versions while every pilot kept winning. The price of plating,
   fewer shots, did nothing either: volleys grew as they became rarer.
10. **Look for what the enemy knows by accident.** It picked what to defend by reading the player's own target selection.
11. **A counter needs a test of its size.** Ships that felt 40% of a gravity well all died anyway, and warnings were lost whenever the radio was busy.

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
| `network` | who can report, who gets orders and countermeasures, what a cut off formation does |
| `attack` | a formation ordered to strike reaches the probe, breaks off and gathers again |
| `nerve` | who gets frightened, runs, returns and makes a last run |
| `counters` | power counters: earned, announced, never a full stop, and each opening is real |
| `guide` | the opening with and without input, the marked target, the button that lights up, the reason for every stopped line, ways into the tree and back |
| `navy` | crippled from the side, raked along the line, order of the explosions, open order, joint and broken salvoes, withdrawal, carrier escort, lasting damage, stages of a carrier, pulse on damaged ships, returned rounds, lance lock |
| `axiom` | planes, corners, the closed figure, all four powers, every straight line of the foil and that bent ones miss, waking, pull and escape, the Cut, that the plan shown is what happens, that reading it wins and rushing it loses, and that Hespera is untouched afterwards |
| `survival` | shared contact, reports, survival plans, carriers, emergency levels, radio, the price of plating. Fixed dice, same result every time |

On 31 December 2026 all of them passed. The planning pilots won in 2.7 to 4.3 minutes; naive was still flying when its run was stopped. Pilots aim much faster
than a person, and say nothing about whether a person can read any of this.

`python tools/playtest.py bench` measures frame cost in four fixed views; `bench20480` does it with that many ships. Neither is part of a full run.
Open the game with `?perf` in the address to see frame, CPU and graphics card times while playing, where the browser offers a GPU timer.

In the browser console, `game.s` returns the current state.

## Gaps and open decisions

**Never tested:** a person playing, a real phone or graphics card, sound, and threat levels above 2. Difficulty is therefore a guess.

**Missing from the guideline:** other worlds and doctrines, the other eight deletion methods.

**Simplified against the [architecture](architecture.md):** one simulation tier for all ships, no power or logistics layer in the defense
network, one evolution currency instead of three, and relays, carriers and Citadel that always reach each other.

**To decide:**

- Is an encounter this short acceptable? The target was 10 to 15 minutes.
- Are last runs too harsh for people? Lower `vow` and `vowHold` if so.
- Are the keystones equally good? Scripted pilots won with each of them, but they do not play to a build's strengths. With Free fall
  and Hunger together they often run short of energy and forget to scan a shaft.
- How strong should flight assist be on PC?
- Do people notice that a formation is cut off, regrouping or falling back? Its label and the count under the objective say so.
- Are the power counters noticed, and do they change what people do? Their numbers (`T.answer`) come from tests, not from play.
