// CERAPHIM - every number and every line of text that changes how the game feels. No engine code here.

export const T = {
  // The probe. Nothing the Compact flies reaches its cruise speed.
  cruise: 2000, over: 9000, accel: 2.4, overAccel: 1.55,        // flight assist on: m/s, and how fast it gets there (1/s)
  // Steering, flight assist on. grip: how fast the path follows the nose (1/s). Turning keeps speed; only reversing gives it up.
  grip: 6, overGrip: 4.2, turnMax: 4.6,                         // turnMax: fastest look, rad/s
  carve: 1.25, carveSave: .45,                                  // overdrive: rad/s that sideways input turns you; share of overdrive's cost a hard turn saves
  free: { acc: 1500, overA: 6500, top: 5000, over: 13000 },     // flight assist off: pure momentum
  mass: 2000,                                                   // kg
  energy: 100, regen: 13, overDrain: 11, boltCost: .8, scanCost: 8, pulseCost: 24, snapCost: 8,
  reserve: .45,                                                 // auto-fire never spends below this: that is overdrive's share
  restart: 24,                                                  // energy needed to leave starvation
  pulseR: 2700, pulseGap: 3, snapGap: 4,
  pierce: 2500, ramShip: 1100, shock: 270,                                 // above these the probe goes straight through
  harvest: .55,                                                 // energy taken from every ship rammed
  // Structure in tonnes of TNT. 2 t of probe carry 1 t at cruise and 19 t at 9,000 m/s.
  hp: { anchor: 42, relay: 24, citadel: 88, warden: 15, carrier: 28 },
  cap: { anchor: .4, relay: .55, citadel: .22, warden: 1, carrier: .6 },   // most one impact can take from an intact target
  weakR: 800, weakMul: 2, analyzedMul: 1.35,
  bolt: 14000, boltDmg: .11, fireGap: .1, gun: 9500,
  breach: [0, 7000, 7900, 9600, 11200],                         // m/s to go through the shield, by anchors alive
  linked: .45,                                                  // share of damage that gets through while a relay feeds the target
  chainTime: 4, chainStep: .006, chainMax: .3,                  // each ship rammed in a row adds to overdrive's top speed
  sapDrain: 9, sapHold: 5, sapGap: .25, sapR: 430,              // ramming a sapper; how far one sets off the next
  aegisMin: 3, aegisBreak: 10500,                               // wardens needed to hold the dome; m/s that goes through it anyway
  tap: 6300,                                                    // m/s to go through the planet
  // The Compact. Fast rounds, slow turning: a gun follows only a limited angular speed (rad/s).
  slug: 4300, track: { ship: .5, gun: .36, lance: .1 }, spread: .006,
  slugDrain: 1.5, slugHold: .9, starvedHold: 1.9,              // what one round costs you: energy, containment
  gunReach: 12000, gunGap: 3.4,
  lanceReach: 95000, lanceCharge: 3.4, lanceGap: 24, lanceHold: 26, lanceDrain: 35,
  tetherReach: 6800, tetherBreak: 8600, tetherHold: 5.2, tetherDrag: .74, wardenSpeed: 420,
  shellHold: 3.2, debrisHold: 5,
  holdRate: 10, holdBurst: 40,                                  // however much hits you, containment climbs no faster than this per second, after one burst
  release: 8, releaseAfter: 1.3,                                // containment lost per second once nothing holds you
  launchGap: 38,
  // Core Ignition. rate: share of the way to the core per second and seed; each further seed adds a little less (share).
  ignite: { rate: .02, share: .08, surveyed: 1.3, cool: .012,   // surveyed: a tap you scanned burns faster; cool: lost per second without a seed
    firstCrew: 5, crewGap: 11, crewFrom: 14000, crewReach: 3400, crewBreak: .55, // crewBreak: a crew gives up below this share of its ships
    chokeTime: 11, recover: .12, restrike: .6, goneTime: 7,   // seconds to quench a seed; seconds between the point of no return and the end
    relief: 30, refund: 35 }                                    // what breaking a crew gives back: containment, energy
};
export const tnt = v => .5 * T.mass * v * v / 4.184e9;

export const STAGES = [
  ['Arrival', 'They have seen something. They do not know what.'],
  ['Interception', 'First contact with the Compact of Hespera.'],
  ['The Lattice', 'No unit here fights alone. Break what connects them.'],
  ['Last stand', 'Everything they have left is between you and the core.'],
  ['', '']
];

// ---------- Evolution. The exterior never changes. ----------
export const EVOS = [
  { id: 'snap', domain: 'Propulsion', name: 'Vector snap', cost: 1, text: 'Turn all momentum to where you look, at once. Breaks a lance lock.' },
  { id: 'deep', domain: 'Propulsion', name: 'Deep overdrive', cost: 2, need: 'snap', text: 'Overdrive reaches 11,900 m/s. Enough for an intact shield.' },
  { id: 'chain', domain: 'Material', name: 'Momentum transfer', cost: 1, text: 'Every ship you ram takes its neighbours with it.' },
  { id: 'skin', domain: 'Material', name: 'Strong-force skin', cost: 2, need: 'chain', text: 'Rounds no longer cost energy. Plating no longer stops you.' },
  { id: 'wake', domain: 'Physics', name: 'Gravity wake', cost: 1, text: 'Overdrive tears nearby ships out of formation behind you.' },
  { id: 'crush', domain: 'Physics', name: 'Singular pulse', cost: 2, need: 'wake', text: 'The pulse crushes everything close instead of pushing it.' },
  { id: 'multi', domain: 'Cognition', name: 'Parallel targeting', cost: 1, text: 'Four bolts at four targets, every shot.' },
  { id: 'insight', domain: 'Cognition', name: 'Structural insight', cost: 2, need: 'multi', text: 'Every target is analyzed on sight. Weak points take double.' },
  { id: 'subvert', domain: 'Influence', name: 'Subversion', cost: 1, text: 'Scan a formation and it turns on its own for 25 seconds.' },
  { id: 'echo', domain: 'Influence', name: 'False echo', cost: 2, need: 'subvert', text: 'The pulse leaves an echo. For 9 seconds they fight that instead.' }
];

// ---------- Adaptation: each counter answers one habit and opens another ----------
export const COUNTERS = {
  impact: { name: 'Reactive plating', cost: 35, value: 1.05, tell: 'Ramming ships costs energy. Bolts bite deeper.' },
  bolt: { name: 'Ablative coating', cost: 25, value: .9, tell: 'Bolts weaker. Impacts hit harder.' },
  over: { name: 'Debris curtains', cost: 30, value: 1.1, tell: 'The straight lane is mined. Go around, or pulse.' },
  strafe: { name: 'Pattern fire', cost: 25, value: .8, tell: 'They lead your turns, but fire slower.' },
  vector: { name: 'Massed flank', cost: 20, value: 1, tell: 'Your usual side is full. The others are open.' }
};
export const OBS = { impact: 'Kinetic impacts', bolt: 'Energy weapon', over: 'Overdrive runs', strafe: 'Evasion pattern', vector: 'Approach direction' };

// ---------- Intercepted traffic ----------
export const LINES = {
  far: ['Hespera Orbital', 'Unscheduled object, two tonnes. Log it as debris.'],
  turn: ['Hespera Orbital', 'It changed course. Debris does not change course.'],
  seen: ['Compact Fleet', 'All pickets, close on the object. Identify and stop it.'],
  hit: ['Picket lead', 'It did not fire. It flew through us.'],
  picket: ['Picket lead', 'It is past. We cannot turn fast enough. It is past.'],
  fast: ['Compact Fleet', 'Do not chase. Nobody chases. Hold the lattice.'],
  miss: ['Gunnery', 'No solution. It crosses faster than we can turn.'],
  relay: ['Lattice Control', 'We lost a relay. Squadrons there are on their own.'],
  relays: ['Lattice Control', 'No relays left. If you can hear this, just shoot.'],
  anchor: ['Ring Authority', 'The anchor is gone. The ring is open to space.'],
  anchor2: ['Ring Authority', 'Shield is thinning. It can come through at speed.'],
  anchor3: ['Ring Authority', 'One anchor left. Move the families to the far side.'],
  citadel: ['Compact Fleet', 'The Citadel is silent. Who has command? Anyone?'],
  warden: ['Warden Second', 'Tether has it. Hold it. Hold it still.'],
  wdown: ['Warden Second', 'It went through the reactor. Through all of it.'],
  carrier: ['Compact Fleet', 'Carriers away. Every pilot we have.'],
  cdown: ['Compact Fleet', 'There were four thousand people on that carrier.'],
  lance: ['Citadel', 'Lance charging. Keep it in the light.'],
  shell: ['Lattice Control', 'Close the shell. Close it now.'],
  breach: ['Ring Authority', 'It is under the shield. It is under the shield.'],
  open: ['Ring Authority', 'Shield is down. All of it.'],
  last: ['Compact Fleet', 'To every ship: put yourself between it and the core.'],
  taps: ['Core Survey', 'If it puts something down a tap, we have minutes. Guard them.'],
  linked: ['Lattice Control', 'Relay is feeding the anchor. The plating holds.'],
  aegis: ['Warden Second', 'All wardens, raise the Aegis. This is the last thing we have.'],
  aegis0: ['Warden Second', 'The Aegis is gone. God help Hespera.'],
  sapper: ['Squadron lead', 'Sappers, let it hit you.'],
  chain: ['Gunnery', 'It gets faster when it hits us. Get out of its way.'],
  low: ['Lattice Control', 'It is slowing. It can be held. Again.'],
  impact: ['Defense analysis', 'It is the weapon. Plate everything.'],
  bolt: ['Defense analysis', 'Its light burns. Coat the hulls.'],
  over: ['Defense analysis', 'It always comes straight in. Fill the lane.'],
  strafe: ['Defense analysis', 'It weaves in a pattern. Model it.'],
  vector: ['Defense analysis', 'Same direction every time. Mass there.'],
  fail: ['Defense analysis', 'That did nothing. Pull it back.'],
  echo: ['Lattice Control', 'Contact is there. No, there. Which one is it?'],
  turned: ['Squadron lead', 'Cease fire, we are friendly! Cease fire!'],
  seed: ['Core Survey', 'It left something in the shaft. It is going down.'],
  crew: ['Core Survey', 'Quench crews to the tap. Flood it. Flood all of it.'],
  snuffed: ['Core Survey', 'It is out. It is out. Seal the shaft before it comes back.'],
  half: ['Core Survey', 'The mantle is lit. We can see it from the surface.'],
  gone: ['Core Survey', 'It feeds itself now. There is nothing left to flood.'],
  end1: ['Hespera Orbital', 'Every city on the night side just lit up.'],
  end2: ['Core Survey', 'It is not coming from above. It is us. It is the ground.'],
  end3: ['Hespera, open channel', 'Is anyone']
};

// ---------- Save ----------
const KEY = 'ceraphim-04';
export const fresh = () => ({ v: 4, level: 1, worlds: 0, best: 0, points: 0, evo: {}, mem: { impact: 0, bolt: 0, over: 0, strafe: 0, vector: 0 } });
export function load() {
  const s = fresh();
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.v === 4) { Object.assign(s, o); s.mem = Object.assign(fresh().mem, o.mem); } } catch (e) {}
  return s;
}
export const store = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
export const opt = { auto: matchMedia('(pointer:coarse)').matches, assist: true, chase: false, inv: false, snd: true, sens: 1, low: matchMedia('(pointer:coarse)').matches };
try { Object.assign(opt, JSON.parse(localStorage.getItem('ceraphim-opt4') || '{}')); } catch (e) {}
export const storeOpt = () => { try { localStorage.setItem('ceraphim-opt4', JSON.stringify(opt)); } catch (e) {} };
