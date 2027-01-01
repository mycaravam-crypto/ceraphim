# CERAPHIM: Game Guideline

**Status:** Vision authority  
**Audience:** Design, engineering, art, audio, playtesting  
**Purpose:** Keep every feature pointed at the same game.

This document defines the experience CERAPHIM must deliver. The architecture explains how to build it; the prototype records what has actually been tested. If an implementation decision conflicts with this guideline, the guideline wins unless the vision is deliberately revised.

## 1. The game in one sentence

**You are a tiny, near-indestructible autonomous probe sent to erase civilizations. Entire planets mobilize fleets, weapons, networks and desperate strategies to stop you. You are not a fighter pilot trying to survive a fair fight. You are the incoming extinction event.**

CERAPHIM is a first-person science-fiction power fantasy built around the terrifying asymmetry between one impossibly advanced machine and the full military-industrial capacity of a civilization.

The player should feel like a technological singularity given a physical body: small, silent, precise, relentless and catastrophically powerful.

## 2. The fantasy is the product

The central promise is not simply "space combat". It is the contrast:

- **One probe versus an entire world.**
- **A smooth, almost featureless object versus vast, elaborate defenses.**
- **A few metres of machine versus planetary infrastructure.**
- **A civilization's best technology versus something it cannot truly understand.**
- **A calm, controlled predator versus mass panic, coordination and escalating resistance.**

The probe is the protagonist, weapon, vehicle and intelligence. It is not a conventional spacecraft with a pilot inside.

The player should repeatedly experience three emotional beats:

1. **Arrival:** a planet detects an object that should not be dangerous.
2. **Escalation:** the civilization commits more and more of its capability, and the player cuts through it.
3. **Inevitability:** defenses fail, the strategic system collapses, and the planet is destroyed or rendered unable to resist.

The intended feeling is awe and menace, not heroic dogfighting.

## 3. The probe: a technological anomaly

### Identity

- A small metallic teardrop / droplet, roughly metres in scale.
- Smooth, reflective, nearly featureless surface.
- No cockpit, windows, wings, visible guns, exhausts or conventional engine.
- No humanoid silhouette or expressive face.
- Motion is unnervingly deliberate. Acceleration and changes in direction should feel beyond ordinary spacecraft engineering.
- Damage should be rare and consequential. The probe should not look like a conventional fighter accumulating dents.

The probe should remain visually almost unchanged as it evolves. Its capabilities become more sophisticated; its exterior does not need to become busier.

### First-person presentation

The default view is the probe's own sensor perspective, not a cockpit. The player reads the world through sparse, precise information: contacts, vectors, classification, threat estimates, structural analysis and targeting cues.

The probe's physical body may be visible in reflections, impacts, brief external views or special presentation moments. Do not put a permanent ship model in front of the camera just to reassure the player that a vehicle exists.

### Power fantasy

The probe is physically overwhelming:

- Ordinary weapons should be ineffective or only tactically relevant.
- Kinetic impacts at extreme relative velocity are devastating.
- The probe can cross defensive formations, breach barriers and destroy major structures through direct force.
- Its small size makes interception and tracking difficult.
- It can attack from any vector and does not need to turn like a conventional fighter.

"Unstoppable" is the dominant fantasy, not a promise that nothing can ever threaten the player. Tension comes from being delayed, contained, outmaneuvered, deprived of energy, misled or forced to solve a defense problem. Avoid turning the probe into a fragile fighter with a large health bar.

## 4. Combat: Ender's Game scale, droplet asymmetry

Combat should combine the spatial readability and tactical orchestration of large-scale fleet battles with the asymmetry of a single superior object moving through them.

This is a design reference, not a request to reproduce another work's characters, scenes, ships or visual language.

### The battlefield must feel populated

A civilization does not defend a planet with one boss and ten polite drones. It mobilizes layers of resistance:

- Interceptor swarms that converge, flank, screen and sacrifice themselves.
- Missile and projectile curtains that shape movement through space.
- Carrier or command platforms coordinating large formations.
- Orbital stations, defense rings and weapon platforms.
- Sensor nets, tracking arrays, decoys and communication relays.
- Planetary shield systems and infrastructure nodes.
- Specialized units that emerge in response to what the probe has demonstrated.

The player should sometimes see dozens or hundreds of hostile contacts and the traces of much larger forces. Not every unit needs full individual simulation. The world must communicate mass, coordination and scale.

### Three combat scales

| Scale | What the player experiences | Typical opposition |
|---|---|---|
| Close | Immediate, high-speed physical encounters | Interceptors, drones, mines, point defense |
| Formation | Readable 3D battles against coordinated groups | Swarms, volleys, screens, carriers, command units |
| Planetary | A war against a defense ecosystem | Orbital infrastructure, shields, networks, strategic installations |

Encounters should move naturally between these scales. A swarm is not just a pile of health bars: its formation, timing, approach vectors and shared intent should matter.

### Tactical clarity

The player must be able to read a chaotic battle:

- Threats have distinct roles and recognizable behaviors.
- Attack patterns have tells, timing and spatial logic.
- Formations create openings and constraints.
- Command units and network nodes matter to the larger battle.
- Sensor information helps the player understand what is happening without turning the screen into a spreadsheet.

The player should feel outnumbered in the visual sense, never helpless because the screen is unreadable.

### The probe fights differently

The probe does not dogfight. It:

- Accelerates through formations.
- Changes vector independently of facing.
- Rakes through targets with kinetic passes.
- Uses precision attacks to remove key nodes.
- Exploits gaps, blind spots and timing.
- Breaks formations by destroying the units that coordinate them.
- Can choose direct violence or calculated disruption.

Weapons are useful, but the signature action is the probe itself becoming the projectile.

## 5. The civilization is the opponent

The enemy is not a collection of unrelated AI actors. The opponent is a civilization-wide defense system with local units, shared intelligence, logistics and strategic priorities.

### Defense layers

1. **Detection:** discover, classify and track the probe.
2. **Interception:** stop or divert it before it reaches critical infrastructure.
3. **Containment:** constrain its movement, energy or attack options.
4. **Adaptation:** learn from observed tactics and deploy countermeasures.
5. **Strategic defense:** protect command, power, shield and planetary systems.
6. **Last resort:** commit exceptional assets or sacrifice infrastructure to stop the probe.

The player should recognize escalation. The response to a tiny unknown contact becomes a planetary emergency.

### Adaptive enemies must be fair

The civilization may learn only from evidence it could plausibly observe.

- Track confidence, age and source of observations.
- Do not grant enemies knowledge of unseen player actions.
- Countermeasures cost time, resources and strategic opportunity.
- Every counter should create a weakness or trade-off.
- Adaptation should be visible through enemy behavior, deployment or sensor intelligence.
- The enemy should adapt to repeated patterns, not instantly negate a tactic after one use.

Examples: reactive armor counters repeated ramming but is vulnerable to energy attacks; predictive fire counters repeated lateral movement but fires less often; interception formations punish predictable overdrive approaches but reduce coverage elsewhere.

The goal is an arms race, not rubber-banding.

### A new civilization changes the question

Another civilization is not Hespera with other ships. It earns its place by changing what the player has to work out:

- **One rule of its own**, that can be said in one sentence and seen on the battlefield before it costs anything.
- **The same loop and the same controls.** Existing powers gain a new use against it; no new buttons.
- **A strength and the way to break it are the same thing.** What protects it also shows where it fails.
- **It escalates by restating its rule**, not by adding more units.
- **Brute force fails in a way that explains itself.**

Hespera asks what to hit. The first trial of a second civilization, the Axiom, asks in which order: planes that turn the probe away hang from corners
that can be broken. What it is and why it was chosen over the others is in [prototype.md](prototype.md#trial-the-axiom).
What building it taught so far: the plan the player sees must follow the rule exactly, including what the line itself will already have broken.
Whether the rule is fun and can be read without help is open until people have played it.

## 6. Planet destruction is the destination

The game must not stop at destroying a space station. The promise is planetary-scale consequence.

A planet is a strategic system, not a single boss health bar. Its defenses are distributed across orbital, surface, network, power and shield infrastructure. The player dismantles or bypasses those systems until the world can no longer protect itself.

### Destruction sequence

A full encounter should build toward a clear planetary payoff:

1. Approach and detection.
2. Initial interception and escalating response.
3. Identify the defense architecture.
4. Break key formations and strategic infrastructure.
5. Disable, bypass or overwhelm planetary defenses.
6. Trigger the planet's destruction or irreversible defeat.
7. Witness the consequence from a scale that makes the probe's small size feel absurd.

The exact physical mechanism can vary by world and technology. The result must be unmistakable: the probe has destroyed a planet or rendered the civilization irreversibly incapable of survival.

Full geophysical simulation is not required. Use staged, authored destruction: orbital collapse, shield failure, atmospheric or surface events, crustal fractures, planetary breakup or other readable consequences appropriate to the encounter. Sell scale through timing, sound, light, debris and the probe's calm point of view.

### Meaningful variation

Not every world should be solved by shooting one central reactor. Civilizations should have different defensive doctrines, infrastructure layouts and vulnerabilities. The player learns to read a world and choose how to dismantle it.


### Planetary deletion arsenal

Planetary destruction is not one ultimate weapon with different visual effects. The probe should eventually possess several fundamentally different ways to end a world. Each method expresses a different physical principle, creates a different spectacle and asks the player to solve a different encounter problem.

The arsenal is a long-term progression space, not a requirement to build every planet-killer in the first slice.

| Method | Principle | Destruction identity | Gameplay character |
|---|---|---|---|
| **Dual Vector Foil** | A plane in which space has two dimensions; what touches it falls in and is drawn flat, and the plane grows | **Flatten** | Alignment-dependent and silent; harmless until it wakes, then nothing stops it, and the probe has to get away too |
| **Planar Severance** | Two planes pass through a body and leave no bond across them | **Cut** | Precise and directional; the world parts in clean pieces. Built, waiting for a world it fits |
| **Vacuum Bubble / Instanton** | Seeds a metastable vacuum transition that expands beyond its initial containment | **Rewrite** | Catastrophic and effectively irreversible once established; requires a difficult setup and a vulnerable deployment window |
| **Gravitational Singularity** | Creates an artificial singularity with a growing capture region | **Consume** | A visible escalation from local distortion to planetary collapse; defenders may disrupt the setup before it becomes self-sustaining |
| **Matter Disassembly Cascade** | Starts a propagating conversion of ordinary matter into an exotic inert state | **Dissolve** | Spreads through connected material; containment, isolation and interruption become the central tactical problem |
| **Tidal Shear Engine** | Applies opposing gravitational gradients across the planetary body | **Tear** | Builds stress over time, visibly deforming the world; the player must maintain or protect the effect while defenses attack its source |
| **Phase-State Conversion** | Converts planetary matter into a radically different physical phase | **Transform** | Changes the world's material state rather than simply blasting it apart; different planetary compositions can alter its effectiveness |
| **Core Ignition** | Seeds an exotic reaction deep inside the planet | **Detonate** | A deep-strike method requiring access to the interior or a prepared conduit; the planet becomes its own destructive energy source |
| **Dimensional Excision** | Removes a bounded region from normal spacetime | **Erase** | A precision method that can begin locally and expand through linked regions; visually quiet until the missing world becomes undeniable |
| **Antimatter Seeding** | Initiates a cascading matter-antimatter reaction | **Annihilate** | A volatile chain reaction with a clear propagation front; timing and placement determine how the event develops |
| **Temporal Fracture** | Creates regions with radically different time rates | **Unmake** | Geological and structural processes become incompatible across temporal boundaries; the world fails through accelerated, uneven change |

These are speculative science-fiction mechanisms, not claims about feasible real-world technology. Their value is in giving the player distinct strategic verbs and giving each world a different kind of catastrophe.

#### Weapon identity and encounter rules

Every planetary deletion method must have:

- **A distinct prerequisite:** target analysis, access, positioning, energy, infrastructure or a world-specific condition.
- **A readable tell:** the player and defending civilization can recognize that something exceptional is being prepared.
- **A setup phase:** deployment, alignment, seeding, charging or maintaining a connection.
- **Defender counterplay:** an opportunity to interrupt, delay, displace or force the player to change the plan before the irreversible threshold.
- **A point of no return:** once the mechanism crosses its defined threshold, the consequence becomes inevitable.
- **A unique consequence:** the planet's destruction should look and sound fundamentally different for each method.
- **A meaningful trade-off:** speed, precision, energy, exposure, reliability or environmental compatibility.

Do not turn these into interchangeable cooldown-based superweapons. They are strategic choices that change how the player approaches and dismantles a civilization.

The probe itself remains visually unchanged. The arsenal is expressed through sensor phenomena, field distortions, changes in light and geometry, and the consequences imposed on the world. No giant cannon needs to grow out of the droplet.

Different planets should favour different methods. Composition, atmosphere, rotation, internal structure, orbital infrastructure and defensive doctrine can make one method easier, riskier or more consequential than another.

The long-term endgame may allow the probe to combine deletion mechanisms. Treat combinations as exceptional, expensive strategic options with their own setup and consequences, not as a routine damage multiplier.

**Vertical-slice rule:** implement one complete planetary deletion method end to end. Design the data and encounter interfaces so further methods can be added without building a generic weapon framework prematurely. Core Ignition is that method. The Dual Vector Foil follows it in the Axiom trial, because there the setup is the civilization's own rule turned against it. The other methods remain design targets until the core loop proves itself.

## 7. Progression: the weapon evolves, not the silhouette

The probe's evolution should make the player increasingly capable of controlling the battlefield.

Technology domains:

- **Propulsion:** acceleration, vector control, extreme-speed movement.
- **Material:** durability, impact transfer, resistance and structural integrity.
- **Physics:** gravity, inertia, fields and other fundamental manipulation.
- **Cognition:** prediction, parallel targeting, threat analysis and autonomous decisions.
- **Influence:** intrusion, signal manipulation, deception and control of enemy systems.

Upgrades should unlock new ways to solve encounters, not only larger damage numbers. Keep the exterior restrained. Evolution is expressed through behavior, sensor capability and the scale of threats the probe can ignore.

## 8. World and campaign structure

The galaxy is semi-open and built from authored star systems and encounters. It should feel like a sequence of worlds with distinct civilizations, defenses and tactical problems, not a procedurally generated checklist.

A world encounter should have:

- A recognizable civilization and defensive doctrine.
- A readable strategic defense network.
- Multiple viable attack paths.
- Escalation as the civilization learns and commits resources.
- A planetary-scale climax.
- Persistent rewards and consequences that evolve the probe.

The campaign's larger question is not whether the probe can win a conventional battle. It is how far its capabilities can evolve, and what increasingly sophisticated civilizations can do when they realize what is coming.

## 9. Presentation and sound

### Visual language

Contrast is essential:

- The probe is small, clean, smooth and visually quiet.
- Enemy forces are numerous, complex, bright with activity and visibly coordinated.
- Planets and infrastructure dwarf both.
- Impacts are brief, violent and readable.
- The camera remains controlled. Avoid constant shake and noisy effects that make speed feel like loss of control.

Use scale cues: distant formations, orbital arcs, moving shadows, weapon trails, atmospheric horizons, long travel distances and delayed consequences.

### Audio language

- The probe itself should be quiet and controlled.
- Enemy communications and warning systems should become more active as escalation rises.
- Kinetic impacts need weight without turning every collision into an explosion.
- Large structures and planetary events need low-frequency scale and carefully timed silence.
- Avoid constant combat noise. Contrast makes the exceptional moments land.

## 10. Design pillars and decision filter

Every feature must support at least one pillar and must not undermine the others.

1. **Singular superiority:** one tiny probe can defeat forces that should overwhelm it.
2. **Mass opposition:** the civilization mobilizes visible, coordinated, escalating resistance.
3. **Tactical intelligence:** observation, prediction, positioning and adaptation matter.
4. **Physical spectacle:** speed, impacts and destruction communicate impossible power.
5. **Planetary consequence:** encounters culminate in the destruction or irreversible defeat of worlds.
6. **Restrained identity:** the probe remains a simple, iconic object; the world supplies the complexity.

Before implementing a feature, ask:

- Does this make the probe feel more extraordinary?
- Does this make the civilization feel larger, smarter or more desperate?
- Does it create an interesting tactical decision?
- Does it contribute to a planetary-scale payoff?
- Can we prove the experience with a smaller implementation first?

If the answer to all of these is no, it is probably not part of CERAPHIM.

## 11. Scope discipline

The vision is enormous. The first playable slice must be small enough for a solo developer.

**First vertical slice:** one authored planet, one distinct defense doctrine, a visible mass battle, a small set of strategic defense systems, adaptive countermeasures, and a convincing planetary destruction finale.

Represent mass with formations, instancing, shared behavior and simulation tiers. Keep nearby threats fully interactive; simulate distant groups as formations or aggregate combat entities. Never require hundreds of heavyweight AI actors just to make the sky look full.

Do not build a seamless galaxy, fully simulated civilization economy, procedural universe, multiplayer, or realistic planetary physics before the core fantasy works.

The browser prototype is a design laboratory. Unreal Engine 5 is the target for the full game. Prototype rules and discoveries may carry over; prototype code does not.

## 12. Quality bar

A successful prototype session should produce at least one moment where:

- The player sees a huge defensive force converge.
- The probe passes through or dismantles that force with deliberate control.
- Enemy tactics visibly respond to the player's behavior.
- The player identifies and breaks a strategic defense.
- The planet's defeat feels consequential and enormous.

**The defining image of CERAPHIM:** a tiny, smooth metallic droplet crossing the face of a planet while an entire civilization throws everything it has into stopping it, and the droplet keeps coming.
