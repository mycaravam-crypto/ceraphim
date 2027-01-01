// CERAPHIM - every number and every line of text that changes how the game feels. No engine code here.

export const T = {
  // The probe. Nothing the Compact flies reaches its cruise speed.
  cruise: 2000, over: 30000, accel: 2.4,                        // m/s flying, m/s in a strike, and how fast cruise is reached (1/s)
  // Steering, flight assist on. grip: how fast the path follows the nose (1/s). Turning keeps speed; only reversing gives it up.
  grip: 6, turnMax: 4.6,                                        // turnMax: fastest look, rad/s
  free: { acc: 1500, top: 5000 },                               // flight assist off: pure momentum
  mass: 2000,                                                   // kg
  energy: 100, regen: 13, scanCost: 8, pulseCost: 24, finishCost: 24,
  restart: 24,                                                  // energy needed to leave starvation
  pulseR: 2700, pulseGap: 3, returned: 14,                                 // returned: t of TNT a round does to a warship once a pulse has sent it back
  pierce: 2500, ramShip: 1100, shock: 270,                                 // above these the probe goes straight through
  harvest: .55,                                                 // energy taken from every ship rammed
  // Structure in tonnes of TNT. 2 t of probe carry 1 t at cruise and 215 t at 30,000 m/s.
  hp: { anchor: 467, relay: 267, citadel: 978, warden: 167, carrier: 311, destroyer: 150, corvette: 50 },
  toll: { anchor: .75, relay: .85, citadel: .7, warden: .95, carrier: .8, destroyer: .96, corvette: .985 },  // speed left after going through one
  cap: { anchor: .4, relay: .55, citadel: .22, warden: 1, carrier: .6, destroyer: 1, corvette: 1 },   // most one impact can take from an intact target
  weakR: 800, weakMul: 2, analyzedMul: 1.35,
  // The strike. focus: s of thought, crawl: how fast the battle moves meanwhile, interdict: share of thought left under that counter
  focus: 5, crawl: .035, interdict: .45, strikeMax: 6, strikeCost: 7,          // targets per strike, energy per target
  strikeReach: 60000, strikeShock: 420, dash: 12000, dashGap: 4, // m to a formation, m around the probe, m without a target, s between dashes on no energy
  glide: 5,                                                                    // how fast the probe sheds its speed after a strike (1/s): v / glide is the distance it flies past
  slipFree: 25,                                                 // containment a slip takes off
  massHit: 4, massCap: 2.2, massToll: .35, massShock: 2.6,      // damage, share of the cap, speed left, width of the path
  wellR: 9000, wellCore: 700, wellLife: 5.5, wellSpeed: 1900, wellLook: 2300, // m it reaches, m it crushes at the end, s, m/s ships fall in, m drawn
  turnTime: 30, recur: 4,                                       // s a turned formation fights for you; formations to cut for a free strike
  // What the large nodes of the tree do
  gather: .04, bowFrom: 30000, bowMax: 2, coldHit: 2, coldCap: 1.6, coldWide: 1.4,       // speed per target on the line; m/s and width of the bow wave; the target after a Slip
  passHit: .4, passCap: .2, spearHit: 3, spearCap: 2, puppetHit: .6,                      // keystones: force and share of the cap for each target passed, for a single one, for a puppeteer
  heartToll: .25, spallR: 3500, spallMax: 40, devour: 15, exitFree: 4,
  tide: 30, tideR: .5, again: .5, woundCost: 10, exhale: .5,                              // t of TNT per second, share of the well it reaches; life of the second well; energy; share of the pulse
  tempo: 2.5, tempoCost: .5, thinkCost: 4, learn: 1, orders: .5,                          // s, share of the price; energy per second of endless thought; how fast they learn; share of turnTime
  moleTime: 20, spreadR: 12000, spreadMax: 3, spookFear: .45, feastEnergy: 12, feastFree: 10, echoTime: 9, echoGap: 18,
  strikeHarvest: .06, strikeGrip: 900, wallCost: 16,                           // energy from each ship on the line; m around the probe for the structure you aimed at, so a hollow one is still hit; energy for running into a wall of shields
  breach: [0, 23300, 26300, 32000, 37300],                   // m/s to go through the shield, by anchors alive
  linked: .45,                                                  // share of damage that gets through while a relay feeds the target
  chainTime: 4, chainStep: .006, chainMax: .3,                  // each ship rammed in a row adds to the speed of the next hit
  sapDrain: 9, sapHold: 5, sapGap: .25, sapR: 430,              // ramming a sapper; how far one sets off the next
  aegisMin: 3, aegisBreak: 35000,                               // wardens needed to hold the dome; m/s that goes through it anyway
  // Nerve: each formation goes from 1 (steady) to 0. What it loses is divided by its grit.
  nerve: { shaken: .55, broken: .2, grit: { dart: 1, bulwark: 1.6, sapper: 1.3 },
    own: .9, seen: .3, sight: 16000, massacre: 45, fall: .1,       // lost for its own dead, for a strike it saw (m; ships for full effect), for each structure
    mend: .012, hope: .03, hopeAt: 55, rallied: .7,              // regained per second, more while the probe is nearly contained; nerve after rallying
    recoil: 3200, recoilTime: 5, recoilFrom: 22000, flee: 45000, run: 26, quiet: 25, // m and s; quiet: seconds between messages
    alone: .45,                                                  // nerve after running, with nobody in command nearby
    vowMax: 2, vow: .22, vowLast: .5, vowReach: 480, vowHold: 14 },          // chance to turn back instead of running, and in the last stand; m; containment
  // The Axiom, see axiom.js. proofs: corners of the outer and the inner figure, one pair for each wound the heart takes. m and s
  axiom: { at: 112000, from: 36000, outer: 12500, inner: 6000, heartR: 950, cornerR: 620, proofs: [[6, 0], [8, 4], [12, 6]], spin: .02, // where it stands, how far off you begin; rad/s
    reform: 3.2, fade: 1.2, back: 11, grow: 2.5, restate: 6, advance: 260, leash: 30000,     // until what is left closes again, until a new plane holds, until a lost corner returns and how long it grows; m/s it comes nearer, and how far
    hold: 18, drain: 12, cage: [5, 9], relief: 40, toll: .96,                                // containment and energy for running into a plane; containment per second inside one figure, and two; taken off by a wound; speed left after a hit
    world: { r: 60000, corner: 2000, hold: 14, more: 5, wake: 24, pull: 2.2, slip: 15, far: 2, // the foil: how far out its corners stand and how big they are, how long a plane of yours holds and how much longer for each corner past three, how long until it wakes, containment per second meanwhile and when it falls; reach of a strike there, times T.strikeReach
      clear: 60000, drag: 130, thick: 900 } },                                               // how far from the plane you are safe; m/s it pulls harder each second; how near is too near
  // The navy, see navy.js. Distances in m, times in s
  halt: 700,                                                    // how far the probe still runs past a big ship that survived its strike
  snapHit: .4, snapWide: .25,                                   // Vector snap: what a right angle on the line adds to the next hit, and to its path
  navy: { picketAt: 103000, standOff: 9000, gap: 1350, openGap: 1.9, stagger: 1100,       // where the picket waits; how far before its post a line stands; between ships
    speed: { destroyer: 420, corvette: 760 }, accel: { destroyer: 90, corvette: 190 }, turn: { destroyer: .28, corvette: .6 },
    reach: 15000, charge: 2.6, rounds: 4, salvoGap: 9, corvetteReach: 8000, corvetteGap: 5, coverTime: 14, standoff: 30000, flight: 480, // flight: speed of a carrier keeping its distance
    rake: .75, blast: 1250, fuse: .4, gap2: .24, run: .34, deckFuse: .7, hold: { carrier: .2, destroyer: .13, corvette: .07 },                                // how close to bow-to-stern counts; reach of a reactor; silence, then one after another, light along the hull
    feed: { carrier: 20, destroyer: 14, corvette: 8 }, tear: 1.1, relief: { carrier: 10, destroyer: 8, corvette: 4 }, chain: 6, fear: .12 },
  // Who hears whom, and what the ones cut off do. m unless noted
  net: { relaySight: 70000, citadelSight: 95000,   // how far a relay and the Citadel see the probe; everyone else: sight, below
    local: 14000, flagship: .8,                                  // how near a relay, carrier or Citadel links a formation; coordination under a carrier or the Citadel
    reach: 110000, sturdy: .5, relief: .15,            // farthest it goes to regroup; share of ships to stay and guard; nerve regained when linked again
    battered: .35, escort: 2, hurry: 700 },                      // share of ships left to fall back for a refit; formations leaving with each carrier; m/s of a carrier in a hurry
  // What the counters to the powers change. seen: how sure one use makes them; repeat: how much of that they need in this run before they answer
  answer: { seen: .2, repeat: .35, netHold: 8, netMax: 95,       // containment from slipping through nets, which alone never holds the probe for good
    brace: .5, spread: 1.5, resist: .15,                         // share of a Mass hit that goes to the relay; width of open order; share of a well's pull left
    codes: .4, slow: .65 },                                      // share of the time a turned formation lasts; rate of fire while they check each other
  // Core Ignition, the first planetary deletion method. Each shaft trades length against how long its seed takes.
  ign: {
    taps: [
      { name: 'Short shaft', depth: 21000, gates: 5, hold: 58, spin: .7, weak: 1 },
      { name: 'Deep shaft', depth: 30000, gates: 8, hold: 42, spin: 1, weak: 1 },
      { name: 'Old, cracked shaft', depth: 25000, gates: 6, hold: 36, spin: 1.3, weak: 1.6 }   // weak: how much faster crews cut it
    ],
    radius: 420, slow: 1900, fast: 4200, burn: 9, look: 900, side: 760,   // m, m/s, energy per second, m per radian, m/s
    smash: 15, clean: 5,                                         // energy: breaking a gate costs, passing one clean pays
    crews: 2, crewGap: 8, cut: 3.4, rout: .45, mend: 1.2, keep: .4, bold: .7,   // crews at once, s between them, shaft lost per second and crew, share left when one gives up; share of the growth a lost shaft leaves; how much faster crews cut after each one
    glow: 4.2, escape: 14, escapeRate: .272, clear: 120000        // breakup clock at the point of no return, s to get out, its speed until then, m from the centre
  },
  tap: 21000,                                                   // m/s to go through the planet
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
  // The opening: flights sent out to look at the debris. ahead: m down the lane where each waits, aside: m off it, from: m farther out where it starts
  survey: { ships: 30, r: 540, ahead: [26000, 34000, 42000], aside: [0, 2600, -3200], from: 9000, hail: 14000 }, // hail: how near they come before the player is told to strike
  sight: 26000, selfDefense: 8000, standDelay: 20,              // m a unit sees you; m at which a formation without a relay attacks; s until those join the last stand
  gain: { start: 3, anchor: 2, relay: 2, citadel: 4, warden: 1, carrier: 1, squadron: 1, clear: 2 } // evolution points, about 30 in a full run; every node of the tree costs one, and there are 185
};
// Powers: placed on a target of the strike while time stands still. cost: energy on top of the target's own
export const POWERS = {
  slip: { name: 'Slip', cost: 6 }, mass: { name: 'Mass', cost: 14 }, well: { name: 'Well', cost: 16 }, turn: { name: 'Turn', cost: 12, only: 'fleet' }
};
export const GIVES = { slip: 'phantom', mass: 'neutron', turn: 'puppet' }; // keystones that lay a power on targets by themselves, free; owning one is owning the power
export const tnt = v => .5 * T.mass * v * v / 4.184e9;

export const STAGES = [
  ['Arrival', 'They have seen something. They do not know what.'],
  ['Interception', 'First contact with the Compact of Hespera.'],
  ['The Lattice', 'No unit here fights alone. Break what connects them.'],
  ['Last stand', 'Read a shaft, dive it, and light the core.'],
  ['', '']
];

// ---------- Adaptation: each counter answers one habit and opens another ----------
export const COUNTERS = {
  impact: { name: 'Reactive plating', cost: 35, value: 1.05, tell: 'Every ship you hit costs energy. Plated ships fire less.' },
  chain: { name: 'Interdiction', cost: 30, value: 1, tell: 'Less time to think. Any relay you destroy ends it.' },
  over: { name: 'Debris curtains', cost: 30, value: 1.1, tell: 'The straight lane is mined. Go around, or pulse.' },
  strafe: { name: 'Pattern fire', cost: 25, value: .8, tell: 'They lead your turns, but fire slower.' },
  vector: { name: 'Massed flank', cost: 20, value: 1, tell: 'Your usual side is full. The others are open.' },
  nets: { name: 'Catch nets', cost: 25, value: 1, power: 'slip', mark: 'nets', tell: 'Slipping through a linked formation holds you. With nets out they cannot close a shell.' },
  brace: { name: 'Shock bracing', cost: 30, value: 1, power: 'mass', mark: 'braced', tell: 'Stations pass half of a Mass hit to the relay that feeds them. The relay pays.' },
  spread: { name: 'Open order', cost: 25, value: 1, power: 'well', mark: 'spread', tell: 'Linked ships resist a well. Their shield walls have gaps: go straight through.' },
  codes: { name: 'Challenge codes', cost: 25, value: 1, power: 'turn', mark: 'codes', tell: 'Linked ships you turn are found out sooner. Everyone checks before firing, so they fire less.' }
};
export const ANSWER = Object.fromEntries(Object.keys(COUNTERS).filter(k => COUNTERS[k].power).map(k => [COUNTERS[k].power, k])); // power -> its counter
export const OBS = { impact: 'Kinetic impacts', chain: 'How you plan', over: 'Long straight runs', strafe: 'Evasion pattern', vector: 'Approach direction', nets: 'Passing through them', brace: 'Heavy hits', spread: 'Gravity wells', codes: 'Turned ships' };

// ---------- Intercepted traffic ----------
export const LINES = {
  far: ['Hespera Orbital', 'Unscheduled object, two tonnes. Log it as debris.'],
  near: ['Survey lead', 'Coming up on the debris. Hold formation, let it drift through.'],
  mirror: ['Survey lead', 'No seams. No engine. I can see my own ship in it.'],
  odd: ['Survey lead', 'Orbital, debris tumbles. This does not tumble.'],
  lost: ['Hespera Orbital', 'Survey flight, say again? Survey flight, respond.'],
  again: ['Hespera Orbital', 'Same signature as before. That is not debris. Wake everyone.'],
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
  salvo: ['Destroyer lead', 'All ships, on my mark. Fire together or not at all.'],
  fallback: ['Destroyer lead', 'We cannot hold here. Next line. Somebody cover us.'],
  interval: ['Compact Fleet', 'It goes down the line. Open the interval. Never stand in a row again.'],
  deck: ['Carrier bridge', 'Flight deck is open to space. We cannot launch. We cannot land anyone.'],
  crippled: ['Destroyer lead', 'Engines gone. We are drifting. Stay clear of us.'],
  dd: ['Compact Fleet', 'It went in at the bow and came out at the stern.'],
  hull: ['Corvette crew', 'There is a hole in us. I can see stars through it.'],
  cdown: ['Compact Fleet', 'There were four thousand people on that carrier.'],
  lance: ['Citadel', 'Lance charging. Keep it in the light.'],
  shell: ['Lattice Control', 'Close the shell. Close it now.'],
  breach: ['Ring Authority', 'It is under the shield. It is under the shield.'],
  open: ['Ring Authority', 'Shield is down. All of it.'],
  last: ['Compact Fleet', 'To every ship: put yourself between it and the core.'],
  taps: ['Core Survey', 'The taps go all the way down. Does it know that?'],
  dive: ['Core Survey', 'It is in the shaft. Close the gates. Close all of them.'],
  deep: ['Core Survey', 'Nothing survives down there. It is speeding up.'],
  seeded: ['Core Survey', 'It left something in the core. The core is getting brighter.'],
  crew: ['Compact Fleet', 'Cutting crews, collapse that shaft. Bury it.'],
  grow1: ['Core Survey', 'Mantle temperature is off the scale. All stations.'],
  grow2: ['Ring Authority', 'We can see it from the ring. The seas are glowing.'],
  grow3: ['Compact Fleet', 'All ships, take people. Anyone you can reach.'],
  sealed: ['Core Survey', 'The shaft is closed. It is still warm. Why is it still warm?'],
  noreturn: ['Core Survey', 'It feeds itself now. There is nothing left to close.'],
  families: ['Hespera, open channel', 'Do not wait for us. Go.'],
  linked: ['Lattice Control', 'Relay is feeding the anchor. The plating holds.'],
  aegis: ['Warden Second', 'All wardens, raise the Aegis. This is the last thing we have.'],
  aegis0: ['Warden Second', 'The Aegis is gone. God help Hespera.'],
  sapper: ['Squadron lead', 'Sappers, let it hit you.'],
  streak: ['Gunnery', 'It gets faster when it hits us. Get out of its way.'],
  flinch: ['Squadron lead', 'Hold your places. Hold... why is everyone moving back?'],
  broke: ['Picket lead', 'I am not doing this. I have a daughter. I am not doing this.'],
  vow: ['Squadron lead', 'We have seen how it ends. Turn us around.'],
  return: ['Picket lead', 'This is everyone who ran. We are coming back.'],
  low: ['Lattice Control', 'It is slowing. It can be held. Again.'],
  impact: ['Defense analysis', 'It is the weapon. Plate everything.'],
  chain: ['Defense analysis', 'Before it moves, it plans. Take that second away.'],
  over: ['Defense analysis', 'It always comes straight in. Fill the lane.'],
  strafe: ['Defense analysis', 'It weaves in a pattern. Model it.'],
  vector: ['Defense analysis', 'Same direction every time. Mass there.'],
  siege: ['Ring Authority', 'It is not passing through. It is taking us apart.'],
  regroup: ['Squadron lead', 'No orders on any channel. Find a flag and form on it.'],
  rejoin: ['Squadron lead', 'We hear you again. Tell us where to stand.'],
  evac: ['Compact Fleet', 'Carriers, stop launching. Load everyone you can and go.'],
  nets: ['Defense analysis', 'It goes through us like we are not there. String nets between the ships.'],
  brace: ['Defense analysis', 'Tie the stations to their relays. Let the lattice take the weight.'],
  spread: ['Defense analysis', 'Open the ranks. Nobody flies close enough to fall together.'],
  codes: ['Defense analysis', 'Some of us are not us. Challenge every ship before you fire.'],
  fail: ['Defense analysis', 'That did nothing. Pull it back.'],
  echo: ['Lattice Control', 'Contact is there. No, there. Which one is it?'],
  well: ['Lattice Control', 'We are losing whole wings. They are falling. Into what?'],
  turned: ['Squadron lead', 'Cease fire, we are friendly! Cease fire!'],
  buried: ['Core Survey', 'All three shafts are down. It has no way in.'],
  end3: ['Hespera, open channel', 'Is anyone']
};

// Said instead when whoever would have spoken is gone
Object.assign(LINES, {
  last_: ['Squadron lead', 'Nobody is giving orders. Get between it and the core.'],
  crew_: ['Core Survey', 'Anyone with a cutter: collapse that shaft. Please.'],
  grow3_: ['Hespera, open channel', 'If you can fly, take people. Anyone you can reach.']
});
export const LAST_WORDS = ['relays', 'citadel', 'wdown', 'aegis0', 'cdown']; // about their own loss, so these are still heard

// ---------- Save ----------
const KEY = 'ceraphim-04';
export const fresh = () => ({ v: 4, level: 1, worlds: 0, best: 0, points: T.gain.start, evo: {}, tree: 2, mem: { impact: 0, chain: 0, over: 0, strafe: 0, vector: 0, nets: 0, brace: 0, spread: 0, codes: 0 } });
export function load() {
  const s = fresh();
  try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.v === 4) { Object.assign(s, o); if (!o.tree) { let n = o.points || 0; for (const id in o.evo) n += ['deep', 'skin', 'crush', 'insight', 'echo'].includes(id) ? 2 : 1; s.points = T.gain.start + n * 2; s.evo = {}; } /* before the tree: everything spent comes back, at the new rate */ else if (o.tree < 2) { s.points += Object.keys(s.evo).length; s.evo = {}; } /* the small tree: likewise */ s.tree = 2; s.mem = Object.assign(fresh().mem, o.mem); } } catch (e) {}
  return s;
}
export const store = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} };
export const opt = { assist: true, chase: false, inv: false, snd: true, sens: 1, low: matchMedia('(pointer:coarse)').matches };
try { Object.assign(opt, JSON.parse(localStorage.getItem('ceraphim-opt4') || '{}')); } catch (e) {}
export const storeOpt = () => { try { localStorage.setItem('ceraphim-opt4', JSON.stringify(opt)); } catch (e) {} };
