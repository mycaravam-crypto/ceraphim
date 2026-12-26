# Browser prototype 0.5

**Purpose:** validate the core of the game cheaply before the Unreal build. The prototype shares no code with Unreal; only tested rules, tuning and design findings carry over.

The authoritative creative direction is [the Game Guideline](game-guideline.md). The prototype is deliberately smaller than that vision.

## One verb: the strike

Version 0.4 was still a shooter with a strong ship. Version 0.5 is built around a single action:

1. **Hold.** The probe thinks faster than the battle moves. Time runs at 3.5% for up to 5 seconds.
2. **Sweep.** Every ship the view crosses joins a line, up to seven at first.
3. **Let go.** The probe runs the line at about 26,000 m/s, turning at any angle inside each target.
4. **Silence.** It stops dead. The view shows the droplet from the front, and the ships behind it burn one after another.

Without targets the same button is a dash. The energy gun, the scan button and the overdrive button are gone from the touch controls. Removing them did more for the fantasy than anything added in 0.4.

## How the pillars show up

| Pillar | In the prototype |
|---|---|
| Singular superiority | one strike cuts seven warships of 900 m in half; hits only cost energy, and only so much gets through at once |
| Mass opposition | up to 264 warships in lines of battle and 840 small craft in wings; new lines rise from the planet |
| Tactical intelligence | order and direction of the line matter, flagships protect the network, the enemy counters habits |
| Physical spectacle | hulls split and drift, detonations are delayed until the probe has stopped, fire can spread through tight ranks |
| Planetary consequence | the planet breaks apart |
| Restrained identity | a smooth droplet, one main button |

## The puzzle inside a strike

- **Plated bows** glow amber. Hit head-on they stop the strike and cost energy. Warships turn slowly, so a line that goes past and comes back takes them from behind. A strike that would fail is drawn red before release.
- **Debris** in the way costs energy and is drawn amber.
- **Flagships** command their line. Each one that is still in command hardens the installations and the station. Without its flagship a line stops turning, drifts apart and fires blindly.

## The encounter

1. Three lines of battle and several wings stand between the probe and the planet.
2. Four installations: tracking array, command relay, power plant, shield emitter. Each changes the battle when it is lost.
3. The station, behind a shield that falls with its two feeds or opens for a while when it is struck directly.
4. One press ends the world.

## Counters

| What the enemy notices | Counter | Way out |
|---|---|---|
| How you kill | Plated bows on half the fleet, which then turns even slower | come from behind |
| How far you strike | Debris curtains in the long lanes | go around, or pulse |
| How you plan | Interdiction: less than half the time to think | destroy any flagship |
| Where you come from | The fleet masses on your usual side | come from another side |

Counters cost budget, take time, are withdrawn when they do not work, and end when the command relay is destroyed. Half of what was learned carries over to the next world.

## Evolution opens tactics

| Upgrade | Domain | Effect |
|---|---|---|
| Parallel thought | Cognition | two more ships in every strike |
| Whisper | Influence | striking a command ship turns its line against the others |
| Collapse | Physics | the gravity pulse crushes warships around the probe |
| Deeper core | Material | more energy |

Older saves are converted, and what was spent on removed upgrades is refunded.

## Where this departs from the architecture document

- **No energy weapon for the player.** Section 3.1 lists one. In play it competed with ramming for energy and attention and made the probe feel like a fighter.
- **Time dilation** is new. It stands for cognition, makes a battle at these speeds readable, and gives touch players time to aim.
- **Brief outside view** after a strike. The guideline allows it; the default stays first person.

## Tuning

Balance is in `T` at the top of `prototype/game.js`, installations in `ROLES`, upgrades in `UPS`, counters in `COUNTERS`, enemy traffic in `LINES`. In the browser console, `game.s` returns the current state.

## Playtest status

Only scripted pilots have been measured, in a software-rendered headless browser. Their clock does not count time spent thinking.

- World 1, two runs of each of three styles with the final build: the planet was destroyed every time, in about 2:00 to 2:30. Pilots that fight the fleet destroy 83 to 94 warships; the one that goes straight for the network destroys 11 to 25.
- Worlds 2 and 3 with four upgrades, six runs: also won every time, in about 1:30 to 3:00.
- **No scripted pilot was contained.** They aim perfectly. For now the counters slow the player down but do not threaten to stop them. A person has to judge whether that is right.

Not yet tested: a human player, frame rate on a real phone. The 10–15 minute target is not reached.

## Open decisions

- Should the player be able to lose at all?
- Is the outside view after each strike worth the interruption, or should it be kept for long strikes?
- The next real test of variety is a second civilization with a different doctrine.
