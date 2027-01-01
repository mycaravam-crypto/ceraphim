// The evolution tree: one connected web around the probe, far larger than one world pays for. You take a node that touches one you own.
// Small nodes are passive and change numbers in rules.js. Large ones change what the probe does; the other modules ask for them by id.
// Keystones sit at the rim, two in each domain. Each has a price, and taking one closes the other.
import { T, POWERS } from './rules.js';

// mod: what a node does to a rule. '+1' adds, '*1.2' multiplies whatever the additions made of it, '~.75' shrinks the distance to 1.
// A dot reaches into a group, a group's own name changes everything in it; POWERS.x.cost is a power's price.
// Large nodes: P and M three steps from the probe, N1 to N3 and Z beyond them, K1 and K2 at the rim, H on the border to the next domain
const DOMAINS = [
  { name: 'Propulsion',
    P: ['slip', 'Slip', 'Pass through a target without touching it. Shield walls, mines and tethers do not exist for you, and you come out behind.'],
    M: ['snap', 'Vector snap', 'Every sharp turn on the line goes into the next target: up to 40% harder, in a path up to a quarter wider.'],
    N1: ['gather', 'Gathering speed', 'You get 4% faster with every target on the line. Put what is hardest to break last.'],
    N2: ['ghost', 'Cold return', 'Whatever comes right after a Slip is hit twice as hard, and formations in a wider path.'],
    N3: ['exit', 'Clean exit', 'Coming out of a strike takes 4 containment off for every target you crossed.'],
    Z: ['deep', 'Deep strike', 'You strike a third faster. Enough for an intact shield.'],
    K1: ['phantom', 'Ghost line', 'Slip lies on every target but the last, free. The last is hit 40% harder for each one you passed. But Slip no longer loosens containment.', { slipFree: '*0' }],
    K2: ['freefall', 'Free fall', 'You fly three times as fast, and flying alone cuts through ships and stations. But you have half the time to think.', { cruise: '*3', focus: '*.5' }],
    H: ['bow', 'Bow wave', 'Above 30,000 m/s your path widens with your speed, up to twice as wide.'],
    minor: {
      a: ['Field lines', 'Fly 20% faster between strikes', { cruise: '*1.2' }], b: ['Loose grip', 'Containment falls off 30% faster', { release: '*1.3' }], c: ['Far sight', 'Strike targets 25% farther away', { strikeReach: '*1.25' }],
      d: ['Thin trace', 'Slip costs 3 less energy and takes 10 more containment off', { 'POWERS.slip.cost': '-3', slipFree: '+10' }], 'L1 k1a': ['Cold wake', 'Slip takes 8 more containment off', { slipFree: '+8' }], 'L2 w1': ['Light step', 'Slip costs 1 less energy', { 'POWERS.slip.cost': '-1' }],
      s1: ['Long dash', 'Dash 40% farther', { dash: '*1.4' }], s2: ['Quick breath', 'The dash without energy is ready 25% sooner', { dashGap: '*.75' }], 'f1 f2 z1 z2': ['Taut field', 'Strike 2% faster', { over: '*1.02' }],
      e: ['Tight corner', 'Sharp turns with Vector snap hit 15% harder', { snapHit: '+.15' }], 'R1 R2 d2': ['Slick', 'Containment falls off 12% faster', { release: '*1.12' }], 'w3 w4 hl': ['Blur', 'Guns lose you 10% sooner', { track: '*.9' }],
      'k2a k2b e2': ['Field lines', 'Fly 10% faster between strikes', { cruise: '*1.1' }], 'k1b w2': ['Far sight', 'Strike targets 10% farther away', { strikeReach: '*1.1' }], hr: ['Broad front', 'A strike hits ships 6% farther to each side', { strikeShock: '*1.06' }] } },
  { name: 'Material',
    P: ['mass', 'Mass', 'Become four times as heavy for one target. It breaks stations and opens a wide path, but takes most of your speed.'],
    M: ['chain', 'Momentum transfer', 'Every ship you ram takes its neighbours with it.'],
    N1: ['heart', 'Through the heart', 'Analyzed structures take only a quarter of the speed they used to. Scan first, then strike several in one line.'],
    N2: ['spall', 'Spall', 'A structure you hit throws its own hull at the fleet: up to 40 ships within 3.5 km die.'],
    N3: ['devour', 'Devour', 'Every structure you go through gives 15 energy.'],
    Z: ['skin', 'Strong-force skin', 'Rounds no longer cost energy. Plating and shield walls no longer stop you.'],
    K1: ['neutron', 'Neutron body', 'Mass lies on every target, free. But you strike a fifth slower and fly at half speed.', { over: '*.8', cruise: '*.5' }],
    K2: ['spear', 'Single point', 'Structures are hit three times as hard, and no relay protects them. But a strike has one target only.'],
    H: ['hunger', 'Hunger', 'Ships you cut give eight times the energy. But it returns by itself a third slower.', { harvest: '*8', strikeHarvest: '*8', regen: '*.67' }],
    minor: {
      a: ['Dense core', 'Structures take a quarter less of your speed', { toll: '~.75' }], b: ['Hard edge', 'Hit structures 15% harder', { mass: '*1.15' }], c: ['Broad front', 'A strike hits ships 15% farther to each side', { strikeShock: '*1.15' }],
      d: ['Quick return', 'Mass costs 4 less energy and leaves you half your speed', { 'POWERS.mass.cost': '-4', massToll: '+.15' }], 'L1 w1 w2': ['Heavier', 'Mass hits structures 10% harder', { massHit: '*1.1', massCap: '*1.05' }], 'L2 d2': ['Wide shoulders', 'Mass opens a 10% wider path', { massShock: '*1.1' }],
      's1 s2 z2': ['Hard edge', 'Hit structures 5% harder', { mass: '*1.05' }], 'f1 f2 z1': ['Dense core', 'Structures take a tenth less of your speed', { toll: '~.9' }], 'k1a k1b': ['Follow through', 'Mass leaves you 5% more of your speed', { massToll: '+.05' }],
      e: ['Smooth surface', 'Rounds take 30% less energy and hold you 30% less', { slugDrain: '*.7', slugHold: '*.7' }], 'R1 R2 hl': ['Running start', 'Each ship in a chain adds 15% more speed', { chainStep: '*1.15', chainMax: '+.02' }], 'w3 w4': ['Long memory', 'A chain lasts 1 second longer', { chainTime: '+1' }],
      'k2a k2b': ['Deep bite', 'One hit can take 10% more from an intact structure', { cap: '*1.1' }], e2: ['Broad front', 'A strike hits ships 6% farther to each side', { strikeShock: '*1.06' }], hr: ['Appetite', 'Ships you cut give 30% more energy', { harvest: '*1.3', strikeHarvest: '*1.3' }] } },
  { name: 'Physics',
    P: ['well', 'Gravity well', 'Leave a singularity in a target. It drags every fleet within nine kilometres together, then collapses.'],
    M: ['wake', 'Gravity wake', 'What you pass tears nearby ships out of formation.'],
    N1: ['tidal', 'Tidal force', 'Gravity wells tear at structures too, 30 tons of TNT each second.'],
    N2: ['after', 'Aftershock', 'A collapsing well opens once more, for half as long.'],
    N3: ['exhale', 'Shock front', 'Every strike ends in a free gravity pulse of half the size.'],
    Z: ['crush', 'Singular pulse', 'The pulse crushes everything close instead of pushing it.'],
    K1: ['wound', 'Open wound', 'A dash without a target leaves a gravity well where you were, for 10 energy. But your strikes reach half as far.', { strikeReach: '*.5' }],
    K2: ['standing', 'Standing field', 'The gravity pulse is free and ready twice as fast, but breaking a ship with it costs as much as ever. And every target of a strike costs double.', { pulseCost: '*0', pulseGap: '*.5', strikeCost: '*2' }],
    H: ['orbit', 'Decaying orbit', 'Formations caught in a gravity well cost no energy to strike.'],
    minor: {
      a: ['Vacuum tap', 'Energy returns 15% faster', { regen: '*1.15' }], b: ['Deep field', 'Gravity pulse reaches 25% farther', { pulseR: '*1.25' }], c: ['Resonance', 'Gravity pulse costs 6 less energy', { pulseCost: '-6', finishCost: '-6' }],
      d: ['Steeper well', 'Gravity well reaches 25% farther', { wellR: '*1.25' }], 'L1 w1 hr': ['Long fall', 'Gravity wells last 1 second longer', { wellLife: '+1' }], 'L2 w2': ['Dense heart', 'Gravity wells crush 15% more space', { wellCore: '*1.15' }], 'k1a k1b': ['Cheap collapse', 'Gravity well costs 2 less energy', { 'POWERS.well.cost': '-2' }], d2: ['Steeper well', 'Gravity well reaches 10% farther', { wellR: '*1.1' }],
      's1 s2 f1 f2': ['Vacuum tap', 'Energy returns 6% faster', { regen: '*1.06' }], 'z1 z2': ['Reservoir', 'Hold 8 more energy', { energy: '+8' }], e: ['Second reservoir', 'Hold 20 more energy', { energy: '+20' }],
      'R1 R2 e2': ['Deep field', 'Gravity pulse reaches 8% farther', { pulseR: '*1.08' }], 'w3 w4': ['Quick field', 'Gravity pulse is ready 15% sooner', { pulseGap: '*.85' }], 'k2a k2b': ['Resonance', 'Gravity pulse costs 2 less energy', { pulseCost: '-2', finishCost: '-2' }], hl: ['Appetite', 'Ships you cut give 30% more energy', { harvest: '*1.3', strikeHarvest: '*1.3' }] } },
  { name: 'Cognition',
    P: ['recur', 'Recursion', 'Cut four formations in one strike and the next strike needs no energy for its targets.'],
    M: ['multi', 'Parallel thought', 'Three more targets in every strike.'],
    N1: ['shared', 'Pattern match', 'Scanning one structure analyzes all of its kind.'],
    N2: ['tempo', 'Tempo', 'Strike again within 2.5 seconds and the targets cost half.'],
    N3: ['still', 'Stillness', 'While you think, the battle all but stops and containment falls.', { crawl: '*.2' }],
    Z: ['insight', 'Structural insight', 'Every target is analyzed on sight. Weak points take half as much again.'],
    K1: ['instinct', 'Instinct', 'Targets cost a third of the energy. But thinking hardly slows the battle.', { strikeCost: '*.33', crawl: '*12' }],
    K2: ['endless', 'Endless thought', 'Think for as long as you have energy. But every second of it costs 4.'],
    H: ['orders', 'False orders', 'Scanning a formation turns it, for half as long as Turn would.'],
    minor: {
      a: ['Slow second', 'One more second to think in every strike', { focus: '+1' }], b: ['Clean line', 'Each target costs 1 less energy', { strikeCost: '-1' }], c: ['Quick read', 'Scans cost half the energy', { scanCost: '*.5' }],
      d: ['Short loop', 'Recursion needs only three formations', { recur: '-1' }], 'L1 L2': ['Clean line', 'Each target costs half an energy less', { strikeCost: '-.5' }], 'w1 w2': ['Held beat', 'Tempo lasts half a second longer', { tempo: '+.5' }], 'k1a k1b': ['Clear channel', 'Interdiction leaves you more time to think', { interdict: '+.08' }],
      e: ['Known flaws', 'Analyzed structures take 20% more damage', { analyzedMul: '*1.2' }], 's1 s2': ['Known flaws', 'Analyzed structures take 6% more damage', { analyzedMul: '*1.06' }], 'f1 f2': ['Weak seams', 'Weak points take 10% more damage', { weakMul: '*1.1' }], 'z1 z2': ['Sharp eye', 'Weak points are 15% larger', { weakR: '*1.15' }],
      'R1 R2 w3 w4': ['Slow second', 'Half a second more to think in every strike', { focus: '+.5' }], e2: ['Wide attention', 'One more target in every strike', { strikeMax: '+1' }], 'k2a k2b hr d2': ['Hard to read', 'They learn your habits 10% slower', { learn: '*.9' }], hl: ['Reservoir', 'Hold 8 more energy', { energy: '+8' }] } },
  { name: 'Influence',
    P: ['turn', 'Turn', 'Pass through a formation and leave a thought in it. It fights its own side for 30 seconds.'],
    M: ['dread', 'Dread', 'Every strike frightens those who see it twice as much. Whole wings break before you reach them.', { 'nerve.seen': '*2' }],
    N1: ['mole', 'Inside voice', 'Turn works on structures. For 20 seconds a relay feeds nobody, an anchor holds no shield, and no gun, tether or lance touches you from there.'],
    N2: ['spread', 'Contagion', 'When a turned formation comes to its senses, the thought jumps to the nearest one, up to three times.'],
    N3: ['feast', 'Feast of fear', 'Every formation that breaks gives 12 energy and takes 10 containment off.'],
    Z: ['echo', 'False echo', 'The pulse leaves an echo. For 9 seconds they fight that instead. Every 18 seconds at most.'],
    K1: ['puppet', 'Puppeteer', 'Every formation on your line is turned instead of cut, free. But you hit structures 40% softer, and the thought fades a third sooner.', { turnTime: '*.67' }],
    K2: ['terror', 'Terror', 'Strikes are seen twice as far and frighten more than twice as much. But those who break turn on you twice as often.', { 'nerve.seen': '*2.5', 'nerve.sight': '*2', 'nerve.vow': '*2', 'nerve.vowLast': '*2' }],
    H: ['spook', 'Ghost story', 'A formation you slip through loses its nerve without losing a ship.'],
    minor: {
      a: ['Hard to hold', 'Tethers hold you 20% less', { tetherHold: '*.8' }], b: ['Lasting thought', 'Turned formations fight for you 10 seconds longer', { turnTime: '+10' }], c: ['Lingering fear', 'Frightened formations recover 40% slower', { 'nerve.mend': '*.6' }],
      d: ['Soft voice', 'Turn costs 4 less energy', { 'POWERS.turn.cost': '-4' }], 'L1 L2 d2': ['Lasting thought', 'Turned formations fight for you 3 seconds longer', { turnTime: '+3' }], 'w1 w2': ['Loud thought', 'Contagion jumps 25% farther', { spreadR: '*1.25' }], 'k1a k1b': ['Soft voice', 'Turn costs 1 less energy', { 'POWERS.turn.cost': '-1' }],
      's1 s2': ['Hard to hold', 'Tethers hold you 10% less', { tetherHold: '*.9' }], 'f1 f2': ['Blind spot', 'Guns lose you 8% sooner', { track: '*.92' }], 'z1 z2': ['Long echo', 'The false echo lasts 1 second longer', { echoTime: '+1' }],
      e: ['Second guess', 'The lance needs 25% longer to charge', { lanceCharge: '*1.25' }], 'R1 R2': ['Reputation', 'Strikes frighten 10% more', { 'nerve.seen': '*1.1' }], 'w3 w4': ['Far cry', 'Strikes are seen 10% farther', { 'nerve.sight': '*1.1' }], 'k2a k2b': ['No way back', 'Those who run stay away 20% longer', { 'nerve.run': '*1.2' }], e2: ['Lingering fear', 'Frightened formations recover 15% slower', { 'nerve.mend': '*.85' }],
      hl: ['Hard to read', 'They learn your habits 10% slower', { learn: '*.9' }], hr: ['Slick', 'Containment falls off 12% faster', { release: '*1.12' }] } }
];
const BORDER = ['Reservoir', 'Hold 8 more energy', { energy: '+8' }]; // the crossing between two domains, close to the probe
// Where each slot sits: degrees from the middle of its domain, distance from the probe, and what it touches. '<' is the domain before this one
const SLOT = {
  a: [0, 78, 'core'], b: [-17, 138, 'a'], c: [17, 138, 'a'], s1: [0, 165, 'a'], P: [-18, 212, 'b'], M: [18, 212, 'c'], s2: [0, 235, 's1'], N1: [0, 306, 's2'],
  d: [-17, 282, 'P'], L1: [-26, 335, 'd'], L2: [-27, 396, 'L1'], N2: [-22, 460, 'L2'], w1: [-28, 520, 'N2'], w2: [-25, 578, 'w1'],
  e: [17, 282, 'M'], R1: [26, 335, 'e'], R2: [27, 396, 'R1'], N3: [22, 460, 'R2'], w3: [28, 520, 'N3'], w4: [25, 578, 'w3'],
  f1: [0, 376, 'N1'], f2: [0, 432, 'f1'], Z: [0, 500, 'f2'], d2: [-11, 408, 'f1 N2'], e2: [11, 408, 'f1 N3'], z1: [-7, 560, 'Z'], z2: [7, 560, 'Z'],
  k1a: [-14, 520, 'N2'], k1b: [-13, 578, 'k1a z1'], K1: [-16, 645, 'k1b w2'], k2a: [14, 520, 'N3'], k2b: [13, 578, 'k2a z2'], K2: [16, 645, 'k2b w4'],
  x: [36, 306, 'R1 >L1'], hr: [32, 452, 'R2'], hl: [-32, 452, 'L2'], H: [36, 516, 'hr >hl']
};

export const NODES = [], AREAS = [];
DOMAINS.forEach((D, i) => {
  const mid = i * 72 - 90, small = { x: BORDER }, next = DOMAINS[(i + 1) % 5], own = (o, s) => o[s] ? o[s][0] : o.name.slice(0, 3).toLowerCase() + '-' + s;
  for (const k in D.minor) for (const s of k.split(' ')) small[s] = D.minor[k]; AREAS.push({ name: D.name, mid });
  for (const s in SLOT) {
    const [deg, r, to] = SLOT[s], big = D[s], w = (mid + deg) * Math.PI / 180, [name, text, mod] = big ? big.slice(1) : small[s], key = s === 'K1' || s === 'K2';
    NODES.push({ id: own(D, s), name, text, mod, domain: 'xH'.includes(s) ? `${D.name} and ${next.name}` : D.name, kind: !big ? 'minor' : key ? 'key' : POWERS[big[0]] ? 'power' : 'major', foe: key ? D[s === 'K1' ? 'K2' : 'K1'][0] : null,
      x: Math.cos(w) * r, y: Math.sin(w) * r, links: to.split(' ').map(t => t === 'core' ? t : t[0] === '>' ? own(next, t.slice(1)) : own(D, t)) });
  }
});
const byId = new Map(NODES.map(n => [n.id, n])); export const node = id => byId.get(id);
for (const n of NODES) for (const l of n.links) if (l !== 'core' && !byId.get(l).links.includes(n.id)) byId.get(l).links.push(n.id); // links go both ways
export const closed = (owned, id) => !!(byId.get(id).foe && owned[byId.get(id).foe]);

// The shortest ways from what is owned to everything else: a function from a node to the ids still to take, in order.
// Empty if the node is owned or closed. No way leads through a keystone: those are never taken by accident
export function ways(owned) {
  const from = new Map(), queue = [], reach = (id, by) => { if (!owned[id] && !from.has(id) && !closed(owned, id)) { from.set(id, by); queue.push(id); } };
  for (const n of NODES) if (n.links.some(l => l === 'core' || owned[l])) reach(n.id, null);
  for (let i = 0; i < queue.length; i++) { const n = byId.get(queue[i]); if (n.kind !== 'key') for (const l of n.links) if (l !== 'core') reach(l, n.id); }
  return id => { const p = []; if (from.has(id)) for (let k = id; k; k = from.get(k)) p.unshift(k); return p; };
}
export const path = (owned, id) => ways(owned)(id);

// Passive effects: the rules always start from their original values, so taking nodes back is exact. Additions come first, so the order of taking does not matter
const base = structuredClone(T), prices = structuredClone(POWERS);
export function apply(owned) {
  const put = (to, was) => { for (const k in was) if (was[k] && typeof was[k] === 'object') put(to[k], was[k]); else to[k] = was[k]; }; put(T, base); put(POWERS, prices);
  for (const adding of [true, false]) for (const n of NODES) if (owned[n.id] && n.mod) for (const key in n.mod) {
    const op = n.mod[key], by = +op.slice(1), times = op[0] === '*', near = op[0] === '~'; if (adding === (times || near)) continue;
    const keys = key.split('.'), last = keys.pop(); let o = T; if (keys[0] === 'POWERS') { keys.shift(); o = POWERS; } for (const k of keys) o = o[k];
    const go = (o, k) => { if (typeof o[k] === 'object') for (const j in o[k]) go(o[k], j); else o[k] = near ? 1 - (1 - o[k]) * by : times ? o[k] * by : o[k] + +op; }; go(o, last);
  }
}
