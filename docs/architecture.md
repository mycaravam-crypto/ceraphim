# CERAPHIM

Technical Architecture & Prototype Backlog

Version: 0.2
Status: Design decisions locked
Target: Windows PC
Engine: Unreal Engine 5
Development model: Solo indie

---

1. Architecture

1.1 System domains

The game is organized into six functional domains:

Domain| Responsibility
Probe| Movement, sensors, energy, physical capabilities
Combat| Weapons, impacts, damage, target management
Intelligence| Enemy perception, prediction, adaptation
World| Star systems, planetary encounters, environmental objects
Evolution| Resources, technology, upgrades, progression
Presentation| Camera, sensor visualization, audio, UI

Dependency principles

- Probe does not depend on enemy AI.
- Combat interacts with targets through common damage interfaces.
- Enemy AI observes the player through perception interfaces.
- Evolution modifies capabilities through defined upgrade interfaces.
- World systems do not directly manipulate combat implementation.
- Presentation reads gameplay state but does not own gameplay logic.

1.2 High-level architecture

flowchart TD
    G[Game Instance / Save System]
    W[World and Encounter]
    P[Probe Controller]
    E[Enemy AI]
    C[Combat System]
    R[Resources and Evolution]
    U[Presentation and Sensors]

    G --> W
    W --> P
    W --> E
    P --> C
    P --> R
    E --> C
    C --> R
    P --> U
    E --> U
    W --> U

1.3 Unreal project structure

Source/
└── Ceraphim/
    ├── Core/
    │   ├── NVGameMode.h/cpp
    │   ├── NVGameInstance.h/cpp
    │   └── NVGameState.h/cpp
    │
    ├── Probe/
    │   ├── NVProbePawn.h/cpp
    │   ├── NVProbeMovementComponent.h/cpp
    │   ├── NVProbeEnergyComponent.h/cpp
    │   ├── NVProbeSensorComponent.h/cpp
    │   └── NVProbeAbilityComponent.h/cpp
    │
    ├── Combat/
    │   ├── NVCombatComponent.h/cpp
    │   ├── NVWeaponBase.h/cpp
    │   ├── NVKineticImpactComponent.h/cpp
    │   ├── NVDamageable.h
    │   └── NVTargetingComponent.h/cpp
    │
    ├── AI/
    │   ├── NVEnemyController.h/cpp
    │   ├── NVEnemyPerceptionComponent.h/cpp
    │   ├── NVThreatMemoryComponent.h/cpp
    │   └── NVAdaptationComponent.h/cpp
    │
    ├── World/
    │   ├── NVEncounterManager.h/cpp
    │   ├── NVDefenseInstallation.h/cpp
    │   ├── NVDefenseDrone.h/cpp
    │   └── NVDestructibleTarget.h/cpp
    │
    ├── Evolution/
    │   ├── NVResourceComponent.h/cpp
    │   ├── NVTechnologyManager.h/cpp
    │   └── NVUpgradeDefinition.h/cpp
    │
    ├── UI/
    │   ├── NVHUDWidget.h/cpp
    │   └── NVSensorWidget.h/cpp
    │
    └── Data/
        └── NVDataTypes.h

Content assets:

Content/
├── Core/
├── Probe/
│   ├── Meshes/
│   ├── Materials/
│   └── VFX/
├── Environment/
├── Combat/
├── AI/
├── UI/
├── Audio/
├── Data/
│   ├── Weapons/
│   ├── Enemies/
│   ├── Upgrades/
│   └── Encounters/
└── Maps/
    └── Prototype/

Keep the initial implementation in one game module. Separate modules are unnecessary until there is an actual reason.

---

2. Core technical systems

2.1 Probe movement

Class: "UNVProbeMovementComponent"

Responsibilities:

- Six-degree-of-freedom movement.
- Linear acceleration.
- Angular acceleration.
- Inertial movement.
- Powered movement.
- Overdrive.
- Velocity and angular velocity management.
- Collision handling.

Movement model

Represent movement using:

- Linear velocity vector.
- Angular velocity vector.
- Local acceleration.
- Maximum operational velocity.
- Energy consumption.

The probe's orientation must be independent of its velocity direction.

This permits strafing, reverse movement and independent targeting.

Movement states

enum class ENVFlightMode : uint8
{
    Inertial,
    Powered,
    Overdrive
};

Initial tuning configuration

Parameter| Initial value
Cruise speed| 1,000 m/s
Normal speed limit| 10,000 m/s
Overdrive speed limit| 50,000 m/s
Normal acceleration| 100 m/s²
Maximum rotation rate| 180°/s
Inertial damping| 0
Overdrive energy multiplier| 3.0

All values must be editable through configuration assets.

Collision requirement: High-speed movement must use swept collision and appropriate substepping. Ordinary discrete frame-based collision is insufficient.

The simulation should use a controlled movement timestep where necessary, independently of the rendering frame rate.

2.2 Energy system

Class: "UNVProbeEnergyComponent"

Energy is the primary operational constraint.

Energy consumers:

- Powered acceleration.
- Overdrive.
- Energy weapons.
- Gravitational manipulation.
- Active defensive abilities.

The energy system should support:

- Current energy.
- Maximum capacity.
- Regeneration.
- Consumption rates.
- Overload conditions.
- Upgrade modifiers.

Energy depletion must affect operational capabilities, not simply display a warning.

2.3 Sensor system

Class: "UNVProbeSensorComponent"

The player does not see the world through a conventional cockpit.

The sensor system provides:

- Object detection.
- Classification.
- Distance estimation.
- Relative velocity.
- Threat assessment.
- Structural analysis.
- Target tracking.

Objects should have detection states:

enum class ENVDetectionState : uint8
{
    Unknown,
    Detected,
    Identified,
    Analyzed
};

Information becomes available progressively.

A planet should initially appear as an unknown object. Scanning reveals its defenses, infrastructure and strategic vulnerabilities.

2.4 Combat system

Class: "UNVCombatComponent"

Combat uses modular capabilities.

Initial implementation:

1. Kinetic impact.
2. Basic energy weapon.
3. Target locking.
4. Damageable structures.
5. Energy consumption.

Kinetic damage

Use relative velocity rather than absolute velocity.

RelativeVelocity = ProbeVelocity - TargetVelocity

KineticEnergy = 0.5 * EffectiveMass * RelativeVelocity²

Effective mass is a gameplay parameter, not necessarily the actual mass of the probe.

Convert impact energy into damage through configurable material resistance and damage curves.

Do not attempt to simulate every physical consequence of an impact.

Use deterministic damage calculations and selective physical destruction.

Damage interface

All damageable targets implement a common interface:

interface INVDestructible
{
    ApplyDamage(DamageData);
    GetStructuralIntegrity();
    GetDamageState();
}

The actual Unreal implementation should use "UINTERFACE".

Damage data should include:

- Damage amount.
- Damage type.
- Impact location.
- Impact direction.
- Instigator.
- Optional impact energy.

---

3. Enemy intelligence

3.1 Architecture

Each enemy unit uses:

- AI Controller.
- Blackboard.
- Behavior Tree.
- Perception component.
- Threat memory.
- Tactical utility scoring.

Use behavior trees for execution and utility scoring for selecting among tactical options.

Do not implement a general-purpose autonomous agent framework.

3.2 Threat memory

The enemy maintains observations about the probe.

Initial tracked characteristics:

Observation| Stored information
Movement| Velocity and acceleration patterns
Combat| Weapon and attack frequency
Maneuvers| Common approach vectors
Energy| Estimated energy signatures
Infiltration| Detected intrusion patterns

Observations should have confidence values and decay over time.

The AI must distinguish between observed facts and assumptions.

3.3 Adaptation algorithm

Initial implementation:

Observe player behavior
        |
Update threat memory
        |
Calculate confidence
        |
Evaluate countermeasures
        |
Select highest utility response
        |
Execute response
        |
Evaluate effectiveness

Example:

Repeated high-speed impacts increase the strategic value of layered armor and interception barriers.

Adaptation must have limits:

- Countermeasures cost resources.
- Adaptation requires observations.
- Adaptation takes time.
- Some counters introduce vulnerabilities elsewhere.

This prevents adaptive AI from becoming an arbitrary difficulty multiplier.

---

4. Evolution system

4.1 Resources

Resource| Acquisition| Usage
Matter| Physical destruction and extraction| Physical upgrades
Energy| Energy sources and extraction| Operational capacity
Intelligence| Scanning and analysis| Cognitive upgrades

4.2 Upgrade architecture

Use Unreal Primary Data Assets for upgrade definitions.

An upgrade should define:

- Unique identifier.
- Name.
- Description.
- Technology domain.
- Prerequisites.
- Resource cost.
- Effects.
- Unlockable abilities.

Initial technology domains:

1. Propulsion.
2. Material.
3. Physics.
4. Cognition.
5. Influence.

For the prototype, implement only three upgrades:

- Increased acceleration.
- Improved energy capacity.
- Predictive targeting.

The remaining technology domains should be represented in the architecture but not fully implemented.

---

5. World and encounter architecture

5.1 Semi-open galaxy

The galaxy consists of discrete star systems connected through navigation.

Each system contains:

- Star.
- Planets.
- Orbital installations.
- Asteroid fields.
- Defensive units.
- Strategic objectives.

For the first prototype, there is only one planetary encounter.

Do not build seamless interstellar travel yet.

5.2 Encounter manager

"ANVEncounterManager" owns:

- Encounter initialization.
- Enemy deployment.
- Objective tracking.
- Encounter completion.
- Resource rewards.
- Difficulty configuration.

It should not control individual enemy behavior.

5.3 Prototype encounter

The Orbital Gauntlet

Environment:

- One blue planet.
- One orbital defense station.
- Ten defense drones.
- Several static weapon installations.
- Asteroid field.
- Background starfield.

Objectives:

1. Enter detection range.
2. Survive initial interception.
3. Destroy or disable the defense station.
4. Demonstrate enemy adaptation.
5. Complete the encounter.

The encounter should support both direct combat and tactical approaches, even if the tactical approach is initially limited to predictive targeting and disabling installations.

---

6. UI and presentation

The interface should represent the probe's perception rather than a human spacecraft cockpit.

Initial HUD elements:

- Velocity vector.
- Current speed.
- Energy level.
- Target information.
- Threat indicators.
- Sensor status.
- Flight mode.

Avoid:

- Conventional cockpit graphics.
- Excessive health bars.
- Permanent minimaps.
- Floating damage numbers.
- Unnecessary visual clutter.

The world itself should remain the primary visual experience.

---

7. Persistence

Use "USaveGame".

Persist:

- Player technology.
- Resource balances.
- Unlocked abilities.
- Encounter completion.
- Civilization intelligence.
- Enemy adaptation records.

Use versioned save data so the format can evolve during development.

Do not implement cloud saves or multiplayer persistence.

---

8. Prototype backlog

Priority definitions:

- P0: Required for the first playable build.
- P1: Required for the vertical slice.
- P2: Deferred until the core game is validated.

Epic NV-01: Project foundation

Goal: Establish a working Unreal project and development environment.

ID| Task| Priority
NV-001| Create Unreal C++ project| P0
NV-002| Configure input mappings| P0
NV-003| Establish folder structure| P0
NV-004| Create base game mode and game instance| P0
NV-005| Configure logging and debugging| P0
NV-006| Establish initial test map| P0

Acceptance criteria:

- Project compiles from source.
- Game launches into the prototype map.
- Input works.
- No unnecessary third-party dependencies.

Epic NV-02: Probe movement

Goal: Deliver satisfying six-degree-of-freedom flight.

ID| Task| Priority
NV-010| Implement probe pawn| P0
NV-011| Implement custom movement component| P0
NV-012| Implement inertial movement| P0
NV-013| Implement powered acceleration| P0
NV-014| Implement independent orientation| P0
NV-015| Implement angular movement| P0
NV-016| Implement overdrive| P0
NV-017| Implement swept collision| P0
NV-018| Implement movement debugging| P0
NV-019| Tune movement and camera| P0

Acceptance criteria:

- All six movement axes work.
- Orientation and velocity are independent.
- Inertia behaves consistently.
- High-speed collisions are detected.
- Movement remains stable at different frame rates.
- Overdrive has a meaningful energy cost.

Epic NV-03: Energy and sensors

Goal: Establish operational constraints and world perception.

ID| Task| Priority
NV-020| Implement energy component| P0
NV-021| Integrate movement energy consumption| P0
NV-022| Implement sensor component| P0
NV-023| Implement object detection| P0
NV-024| Implement target identification| P0
NV-025| Implement scanning interaction| P1
NV-026| Implement sensor visualization| P0

Acceptance criteria:

- Energy is consumed and regenerated correctly.
- Sensor detection is independent of visual rendering.
- Unknown and identified objects are distinguishable.
- Target information is available to the HUD.

Epic NV-04: Combat and destruction

Goal: Make the probe feel physically overwhelming.

ID| Task| Priority
NV-030| Implement damage interface| P0
NV-031| Implement destructible target| P0
NV-032| Implement kinetic impact| P0
NV-033| Implement impact damage calculation| P0
NV-034| Implement basic energy weapon| P0
NV-035| Implement target locking| P0
NV-036| Implement impact feedback| P0
NV-037| Implement structural damage states| P1
NV-038| Implement selective Chaos destruction| P1

Acceptance criteria:

- Impacts calculate damage from relative velocity.
- Different target materials react differently.
- Energy weapons consume energy.
- Destroyed targets transition into appropriate destruction states.
- Impact feedback communicates the force of the collision.

Epic NV-05: Enemy intelligence

Goal: Create coordinated defenses that learn from player behavior.

ID| Task| Priority
NV-040| Implement defense drone| P0
NV-041| Implement enemy AI controller| P0
NV-042| Implement perception| P0
NV-043| Implement patrol behavior| P0
NV-044| Implement interception behavior| P0
NV-045| Implement threat memory| P1
NV-046| Implement tactical utility scoring| P1
NV-047| Implement adaptive countermeasures| P1
NV-048| Implement coordinated attacks| P1

Acceptance criteria:

- Drones detect and track the probe.
- Drones attempt interception.
- Multiple drones coordinate their actions.
- Repeated player behavior influences countermeasure selection.
- Adaptation is observable and bounded.

Epic NV-06: Orbital encounter

Goal: Create the first complete playable scenario.

ID| Task| Priority
NV-050| Create planetary environment| P0
NV-051| Implement orbital defense station| P0
NV-052| Implement static defense installations| P0
NV-053| Deploy defense drone group| P0
NV-054| Implement encounter manager| P0
NV-055| Implement encounter objectives| P0
NV-056| Implement encounter completion| P1
NV-057| Implement reward calculation| P1

Acceptance criteria:

- Encounter initializes correctly.
- Defense units engage the player.
- The player can destroy the primary objective.
- The encounter can be completed and restarted.
- Basic encounter results are displayed.

Epic NV-07: Evolution and progression

Goal: Demonstrate technological development.

ID| Task| Priority
NV-060| Implement resource component| P1
NV-061| Implement upgrade data assets| P1
NV-062| Implement technology manager| P1
NV-063| Implement acceleration upgrade| P1
NV-064| Implement energy capacity upgrade| P1
NV-065| Implement predictive targeting upgrade| P1
NV-066| Implement save/load| P1

Acceptance criteria:

- Resources are awarded.
- Upgrades have costs and prerequisites.
- Upgrades change actual gameplay behavior.
- Progression persists across sessions.

Epic NV-08: Presentation and polish

Goal: Establish the visual and auditory identity.

ID| Task| Priority
NV-070| Create probe model| P0
NV-071| Create first-person sensor camera| P0
NV-072| Implement basic HUD| P0
NV-073| Implement velocity visualization| P0
NV-074| Create planetary lighting| P1
NV-075| Implement kinetic impact effects| P1
NV-076| Implement sound design| P1
NV-077| Performance profiling| P1

Acceptance criteria:

- Probe identity is immediately recognizable.
- Flight direction and velocity are understandable.
- Impacts feel powerful.
- HUD does not obscure the environment.
- Performance is stable at the agreed target.

---

9. Development order

The backlog should be executed in dependency order, not simply epic order.

Phase| Deliverable
1| Project foundation
2| Flight and movement
3| Energy and sensors
4| Combat and destruction
5| Basic enemy AI
6| Orbital encounter
7| Adaptive intelligence
8| Evolution and persistence
9| Presentation and polish

Some presentation work can happen alongside development, but the flight model must be validated before investing heavily in environmental art.

---

10. Explicit non-goals

These features are deliberately excluded from the initial prototype:

- Multiplayer.
- Seamless galaxy simulation.
- Planetary surface exploration.
- Walking or humanoid player characters.
- Fleet management.
- Crew management.
- Procedurally generated civilizations.
- LLM-controlled enemy AI.
- Full planetary destruction simulation.
- Complex economic simulation.
- Modding framework.
- VR support.

These are not rejected forever. They simply do not help validate the central gameplay fantasy.

---

11. Definition of Done

The prototype is complete when:

1. The player can control the probe comfortably in six degrees of freedom.
2. High-speed movement and kinetic impacts feel exceptional.
3. Energy management creates meaningful decisions.
4. Sensors provide useful tactical information.
5. Enemy defenses coordinate their attacks.
6. Enemy behavior adapts to repeated player tactics.
7. The player can defeat an orbital defense installation.
8. The encounter can be completed and replayed.
9. At least three upgrades meaningfully change gameplay.
10. The game runs reliably on the target hardware.

Final milestone: A polished 10–15 minute playable encounter that demonstrates the entire core gameplay loop.

---

12. Guiding development principle

Build the smallest implementation that proves the intended experience.

Do not implement systems simply because they are part of the final vision.

Every system must justify its existence through gameplay.

The central question remains:

Does it feel extraordinary to be a tiny, technologically superior intelligence fighting an entire civilization?

Everything else serves that experience.