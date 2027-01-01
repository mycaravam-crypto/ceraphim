# CERAPHIM

Technical Architecture & Prototype Backlog

**Version:** 0.3  
**Status:** Implementation architecture  
**Target:** Windows PC  
**Engine:** Unreal Engine 5  
**Development model:** Solo indie

> **Vision authority:** [Game Guideline](game-guideline.md). This document describes implementation, not a replacement for the game's creative direction.
>
> **Evidence:** the [browser prototype](prototype.md) has tested parts of this design. Where a finding affects a section, it is marked *Prototype*.

## 1. Architecture principles

The game is a first-person experience in which one tiny, near-indestructible probe fights an entire civilization and ultimately destroys or irreversibly defeats its planet. The architecture must support three simultaneous scales:

- **Probe scale:** precise 6DOF movement, sensors, energy, impacts and targeting.
- **Battle scale:** large formations, swarms, volleys, interception and tactical adaptation.
- **Planetary scale:** defense networks, strategic infrastructure, shield systems and authored destruction sequences.

The first vertical slice should prove all three at modest scope. Do not build a full galaxy or simulate hundreds of heavyweight actors before the experience is validated.

### 1.1 System domains

| Domain | Responsibility |
|---|---|
| Probe | Movement, sensors, energy, physical capabilities |
| Combat | Weapons, impacts, damage, target management |
| Intelligence | Enemy perception, prediction, coordination, adaptation |
| World | Star systems, planetary encounters, environmental objects |
| Defense Network | Strategic objectives, command links, shields, deployment and logistics |
| Evolution | Resources, technology, upgrades, progression |
| Presentation | Camera, sensor visualization, audio, UI, destruction staging |

Dependency principles:

- Probe does not depend on enemy AI.
- Combat interacts with targets through common damage interfaces.
- Enemy AI observes the player through perception interfaces.
- Formation controllers coordinate groups; individual units retain local behavior.
- The Defense Network owns strategic state, not individual unit movement.
- Evolution modifies capabilities through defined upgrade interfaces.
- Presentation reads gameplay state but does not own gameplay logic.

### 1.2 High-level architecture

```mermaid
flowchart TD
    G[Game Instance / Save System]
    W[World and Encounter]
    P[Probe Controller]
    E[Enemy Intelligence and Formations]
    C[Combat System]
    D[Planetary Defense Network]
    R[Resources and Evolution]
    U[Presentation and Sensors]
    G --> W
    W --> P
    W --> E
    W --> D
    P --> C
    E --> C
    D --> E
    C --> D
    C --> R
    P --> R
    P --> U
    E --> U
    D --> U
    W --> U
```

### 1.3 Unreal project structure

```text
Source/
└── Ceraphim/
    ├── Core/
    ├── Probe/
    ├── Combat/
    ├── AI/
    │   ├── Units/
    │   ├── Formations/
    │   └── Adaptation/
    ├── DefenseNetwork/
    ├── World/
    ├── Evolution/
    ├── UI/
    └── Data/

Content/
├── Core/
├── Probe/
│   ├── Meshes/
│   ├── Materials/
│   └── VFX/
├── Environment/
├── Combat/
├── AI/
│   ├── Units/
│   ├── Formations/
│   └── Effects/
├── DefenseNetwork/
├── UI/
├── Audio/
├── Data/
│   ├── Weapons/
│   ├── Enemies/
│   ├── Formations/
│   ├── Upgrades/
│   └── Encounters/
└── Maps/
    └── VerticalSlice/
```

Keep the initial implementation in one game module. Separate modules are unnecessary until there is an actual reason. Use C++ for core simulation and reusable systems; use Blueprints and data assets for encounter composition, tuning and authored presentation.

## 2. Probe

### 2.1 Movement

Core component: `UProbeMovementComponent`.

Responsibilities:

- Six-degree-of-freedom movement.
- Linear and angular acceleration.
- Independent orientation and velocity.
- Inertial, powered and overdrive movement.
- Collision handling at extreme velocity.
- Energy consumption.

Represent linear velocity, angular velocity, local acceleration and energy use explicitly. The probe must be able to strafe, reverse and target independently of its travel direction.

High-speed movement requires swept collision and controlled substepping. Ordinary discrete frame-based collision is insufficient. Simulation must remain stable independently of render frame rate.

**Tuning:** keep speeds data-driven and validate them against encounter dimensions, reaction windows and collision reliability before locking numbers.

*Prototype:* 2,000 m/s flying and 30,000 m/s in a strike fit a 40 km planet. Overdrive as a held flight mode was replaced by the strike: hold to slow time, draw a line through targets, release. Whether Unreal keeps an overdrive mode is open.

### 2.2 Energy

Core component: `UProbeEnergyComponent`.

Energy constrains powered acceleration, overdrive, weapons, scans and advanced abilities. It includes capacity, regeneration, consumption, overload behavior and upgrade modifiers.

Energy depletion must change available capabilities. Avoid a system where the player can use every ability continuously with no trade-off. Conversely, do not let routine actions make the signature ram fantasy unusable.

*Prototype:* an automatic gun drained the energy that ramming needed. It is gone.

### 2.3 Sensors

Core component: `UProbeSensorComponent`.

No conventional cockpit. Sensor output includes detection, classification, distance, relative velocity, threat assessment, structural analysis and target tracking.

Detection states:

```cpp
enum class EProbeDetectionState : uint8
{
    Unknown,
    Detected,
    Identified,
    Analyzed
};
```

Sensor knowledge is separate from rendering. Information should be revealed progressively and should help the player understand formations, strategic targets and threats.

## 3. Combat and destruction

### 3.1 Combat model

Core component: `UProbeCombatComponent`.

Initial capabilities:

1. Kinetic impact / ramming.
2. Energy weapon.
3. Target acquisition and tracking.
4. Damageable structures and units.
5. Strategic target interaction.

*Prototype:* it plays without an energy weapon; the strike does its job. Decide whether Unreal needs one before building it.

Kinetic damage uses relative velocity:

```text
RelativeVelocity = ProbeVelocity - TargetVelocity
KineticEnergy = 0.5 * EffectiveMass * RelativeVelocity^2
```

Effective mass is a gameplay parameter. Convert impact energy into damage using configurable material resistance and damage curves. Use deterministic damage calculations and selective physical destruction; do not simulate every physical consequence.

All damageable targets implement a common interface with damage application, structural integrity and damage state. Damage data includes amount, type, impact location/direction, instigator and optional impact energy.

### 3.2 Combat readability

The player must be able to parse large 3D battles. Give units and formations distinct roles, silhouettes, movement patterns and attack tells. Avoid filling the screen with identical health bars or arbitrary damage numbers.

The probe is not a conventional dogfighter. It uses high-speed passes, independent vector control, precision attacks, formation disruption and strategic target removal.


### 3.3 Planetary deletion systems

Planetary deletion is a strategic encounter system, not a large damage value on the planet actor. The encounter owns prerequisites and world state; the deletion method owns its setup, interruption rules, execution and authored consequence.

The first implementation should use one method end to end. Avoid building a generic framework for every speculative weapon before a second method is actually needed.

*Prototype:* [Core Ignition](prototype.md#core-ignition) runs through this whole lifecycle.

Conceptual lifecycle:

```text
Unavailable -> Analyzing -> Prepared -> Deploying -> Sustaining
     ^                         |             |           |
     |                         +-------------+-----------+
     |                              interrupted
     +---------------------- reset / reconfigure

Sustaining -> Irreversible -> Executing -> Consequence Complete
```

Each method should expose a small, data-driven definition:

| Property | Purpose |
|---|---|
| Identifier and display data | Stable identity, name, sensor presentation |
| Prerequisites | Required analysis, target conditions, access and resources |
| Setup parameters | Position, alignment, deployment duration and energy |
| Interruption rules | What defenders can damage, disrupt or force to reset |
| Irreversible threshold | Exact gameplay transition after which the event cannot be stopped |
| Execution parameters | Timing, propagation and authored visual/audio sequence |
| World consequence | Resulting planetary and encounter state |
| Compatibility | Planet traits and conditions that modify the method |

Keep the runtime contract deliberately small. A future `UPlanetaryDeletionMethod` (or equivalent data-driven encounter component) should support:

- `CanPrepare(Context)`
- `BeginSetup(Context)`
- `UpdateSetup(DeltaTime)`
- `Interrupt(Reason)`
- `CanCommit(Context)`
- `Commit()`
- `Complete()`

The exact Unreal class structure should follow the first working implementation. Do not introduce a plugin system, arbitrary effect graph or general-purpose scripting language for this.

#### Distinct method families

| Method | Core simulation concern | Main counterplay |
|---|---|---|
| Dual Vector Foil | Three field anchors in one plane through the world, kept until it wakes; then the probe's own escape | Let go of an anchor, contain the probe |
| Vacuum Bubble / Instanton | Seed stability and irreversible expansion threshold | Interrupt deployment before threshold |
| Gravitational Singularity | Capture radius and escalating gravitational influence | Displace or destabilize the seed before runaway |
| Matter Disassembly Cascade | Propagation through connected material | Isolate regions or interrupt propagation nodes |
| Tidal Shear Engine | Sustained opposing gradients and structural stress | Break gradient sources or force loss of lock |
| Phase-State Conversion | Material compatibility and conversion front | Change local conditions or disrupt conversion links |
| Core Ignition | Deep access, seed placement and internal propagation | Defend access route or destroy the conduit |
| Dimensional Excision | Boundary definition and expansion topology | Disrupt boundary anchors before closure |
| Antimatter Seeding | Seed containment and reaction propagation | Intercept the seed or break containment before initiation |
| Temporal Fracture | Stable time differential and overlapping regions | Disrupt synchronization points |

These are fictional gameplay abstractions. Do not attempt to model speculative physics literally. Simulate only the variables that create meaningful player decisions and readable consequences.

#### Presentation contract

The deletion method must be legible through the probe's sensors and the world, not through a conventional weapon model. Show preparation, escalation, defender response, the irreversible threshold and the final consequence. Each method needs its own visual grammar and audio signature.

Planetary destruction can be authored and staged. Do not require full geophysical simulation. The result should update encounter completion, campaign state, rewards and the world presentation consistently.


## 4. Enemy intelligence and mass combat

### 4.1 Layers of control

Use three levels:

- **Unit AI:** local steering, aiming, evasion and immediate survival.
- **Formation AI:** slots, approach vectors, screening, synchronized volleys, flanking and interception.
- **Defense network:** strategic priorities, threat assessment, reinforcement, countermeasure selection and protection of critical infrastructure.

Use Behavior Trees for execution and utility scoring for tactical selection. Do not build a general-purpose autonomous-agent framework.

### 4.2 Mass without heavyweight simulation

The game must be able to present large forces. It does not need hundreds of fully simulated AI controllers.

Use simulation tiers:

| Tier | Distance / relevance | Simulation |
|---|---|---|
| Near | Immediate combat and visible threats | Full movement, targeting, collision and behavior |
| Mid | Active formations in the encounter | Formation-level decisions; simplified member updates |
| Far | Distant battle groups and background forces | Aggregate formation state, authored trajectories and visual effects |

Use instancing for repeated visuals, pooled projectiles/effects, bounded perception updates and staggered AI ticks. Promote an entity to full simulation when it becomes tactically relevant; demote it when it leaves the active combat area.

Do not sacrifice visible mass to an arbitrary small enemy count. Performance is an implementation problem to solve with representation and simulation tiers.

### 4.3 Threat memory and adaptation

Track observed movement, acceleration, attack frequency, approach vectors, energy signatures and detected intrusion patterns. Store confidence, source and age. Observations decay.

Adaptation loop:

1. Observe the probe.
2. Update threat memory and confidence.
3. Evaluate available countermeasures.
4. Pay deployment and resource costs.
5. Coordinate the response.
6. Evaluate effectiveness and retain evidence.

Rules:

- No omniscient knowledge.
- No instant hard counters.
- Countermeasures consume resources and time.
- Counters create weaknesses elsewhere.
- The player can change tactics and exploit the trade-off.
- Adaptation must be visible and explainable.

## 5. Planetary Defense Network

Core system: `APlanetaryDefenseNetwork`.

Owns strategic state and relationships between:

- Sensor arrays and tracking systems.
- Command and communication nodes.
- Power generation and distribution.
- Shield emitters and support infrastructure.
- Orbital stations, carriers and weapon platforms.
- Planetary defense assets and last-resort systems.

The network defines what the civilization is protecting and what changes when nodes are destroyed. It should support multiple solutions: dismantle the network, bypass it, overload it or survive long enough to breach it.

A planet is not a single boss health bar. The encounter manager tracks strategic objectives and triggers authored consequences when the defense ecosystem fails.

## 6. Evolution

Resources:

| Resource | Acquisition | Usage |
|---|---|---|
| Matter | Physical destruction and extraction | Material and physical upgrades |
| Energy | Energy sources and extraction | Operational capacity |
| Intelligence | Scanning and analysis | Cognitive upgrades |

Technology domains:

1. Propulsion.
2. Material.
3. Physics.
4. Cognition.
5. Influence.

Use Unreal Primary Data Assets for upgrades. Each definition includes identifier, description, domain, prerequisites, cost, effects and unlocked abilities. Upgrades should unlock new tactical solutions, not only larger numbers. The probe's exterior remains restrained as its capabilities evolve.

## 7. World and encounters

The galaxy is semi-open: discrete star systems connected by navigation, with handcrafted planetary encounters. No seamless interstellar simulation is required for the first slice.

Each encounter defines:

- Civilization identity and defense doctrine.
- Planet and orbital environment.
- Strategic defense network.
- Enemy unit and formation composition.
- Escalation and adaptation budget.
- Multiple viable attack paths.
- Planetary destruction or irreversible defeat sequence.
- Rewards and persistent consequences.

### First vertical slice: The Orbital Gauntlet

The browser prototype's encounter is the first systems test, not the final scale target.

The Unreal vertical slice should prove:

1. A tiny probe approaches a defended planet.
2. The civilization detects it and deploys a visible mass of forces.
3. Multiple formations coordinate attacks and volleys.
4. The player uses speed, ramming, sensors and precision attacks.
5. The defense network adapts to observed tactics.
6. The player breaks or bypasses strategic defenses.
7. The planet is destroyed or irreversibly defeated in an authored sequence.

Start with a small number of formation controllers and a manageable set of fully simulated nearby units. Use instancing and simulation tiers to create the impression of a much larger battle.

## 8. Presentation

The interface represents probe perception, not a human spacecraft cockpit.

Prioritize:

- Velocity vector and speed.
- Energy and operational state.
- Target classification and structural analysis.
- Formation and threat indicators.
- Strategic network state.
- Clear attack tells and spatial awareness.

Avoid permanent minimaps, excessive health bars, floating damage numbers and decorative cockpit clutter. The world remains the primary visual experience.

Sound and effects should contrast the quiet probe with the activity of the civilization. Large impacts and planetary events need scale, timing and moments of silence.

## 9. Persistence

Use `USaveGame` with versioned data. Persist technology, resources, abilities, encounter completion, civilization intelligence, adaptation records and campaign consequences. No cloud saves or multiplayer persistence.

## 10. Backlog and delivery

The existing NV-prefixed backlog is retained temporarily to avoid breaking external references. New work should use CER identifiers when the backlog is next reorganized.

| Phase | Deliverable | Exit condition |
|---|---|---|
| 1 | Project foundation | Unreal project builds and launches |
| 2 | Probe flight | Six-axis movement feels precise and extraordinary |
| 3 | Energy and sensors | Energy creates choices; sensors reveal useful information |
| 4 | Combat | Ramming and precision attacks feel radically powerful |
| 5 | Mass combat | Formations coordinate and create readable pressure |
| 6 | Defense network | Strategic nodes alter the battle when destroyed |
| 7 | Adaptation | Enemy countermeasures are observed, bounded and exploitable |
| 8 | Planetary finale | World destruction delivers the core fantasy |
| 9 | Evolution and polish | Upgrades change tactics; slice is stable and replayable |

### Definition of Done: vertical slice

- The probe is immediately recognizable as a small, smooth metallic droplet.
- Six-degree-of-freedom movement and independent orientation work reliably.
- High-speed collisions are detected and feel devastating.
- Energy creates meaningful choices without disabling the core fantasy.
- A visible mass of enemy forces coordinates across formations.
- Enemies adapt only to plausible observations and expose counterplay.
- Strategic defense systems change the encounter when disabled.
- The player can destroy or irreversibly defeat the planet.
- The encounter is replayable and performance is stable on target hardware.

## 11. Explicit non-goals for the first slice

- Multiplayer.
- Seamless galaxy simulation.
- Planetary surface exploration.
- Humanoid player characters, crew or fleet management.
- Fully procedural civilizations.
- LLM-controlled enemy AI.
- Full geophysical planetary simulation.
- Complex economic simulation.
- Modding framework.
- VR.

These are scope boundaries, not statements about the distant future.

## 12. Guiding principle

Build the smallest implementation that proves the largest part of the fantasy.

The defining question is:

**Does it feel like a tiny, unstoppable intelligence has arrived to destroy a planet, while an entire civilization throws everything it has into stopping it?**

Everything else serves that experience.
